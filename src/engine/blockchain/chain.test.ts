import { beforeAll, describe, expect, it } from 'vitest'
import { blockId, createWallet } from './crypto'
import { createGenesis, meetsWorkTarget, prepareBlock, validateChain } from './chain'
import { accountAt, authoriseTransfer, startLedger } from './ledger'
import { chooseTransactions, emptyMempool, findBlocks, receipt, revalidateMempool, submitPending, walletBalances } from './mempool'
import { merkleProof, merkleTree, verifyMerkleProof } from './merkle'
import type { Block, ConsensusConfiguration, Wallet } from './model'

let alice: Wallet
let bob: Wallet
let miner: Wallet
let config: ConsensusConfiguration
beforeAll(async () => {
  [alice, bob, miner] = await Promise.all([createWallet(), createWallet(), createWallet()])
  config = { chainId: 'test-chain', genesis: [{ address: alice.address, amount: 5000n }, { address: bob.address, amount: 4000n }], subsidy: 2500n, capacity: 4 }
})

async function seal(candidate: Block): Promise<Block> {
  for (let nonce = 0; nonce < 4096; nonce++) {
    const header = { ...candidate.header, nonce }
    const hash = await blockId(header)
    if (meetsWorkTarget(hash, header.difficulty)) return { ...candidate, header, hash }
  }
  throw new Error('Test fixture ran out of nonces.')
}

describe('Merkle commitments', () => {
  it('commits order and count, verifies each odd-length branch and rejects altered leaves and proofs', async () => {
    const ids = ['1', '2', '3'].map((digit) => digit.repeat(64))
    const { root, levels } = await merkleTree(ids)
    expect(levels.map((level) => level.length)).toEqual([3, 2, 1])
    expect((await merkleTree([...ids].reverse())).root).not.toBe(root)
    expect((await merkleTree([...ids, '3'.repeat(64)])).root).not.toBe(root)
    for (const [index, id] of ids.entries()) {
      const proof = await merkleProof(ids, index)
      expect(await verifyMerkleProof(id, proof, root)).toBe(true)
      expect(await verifyMerkleProof('0'.repeat(64), proof, root)).toBe(false)
      expect(await verifyMerkleProof(id, { ...proof, count: 4 }, root)).toBe(false)
    }
    expect((await merkleTree([])).root).not.toBe(root)
  })
})

describe('genesis, mempool and chain reconstruction', () => {
  it('reproduces genesis and detects malformed or foreign genesis records', async () => {
    const genesis = await createGenesis(config)
    expect(await createGenesis(config)).toEqual(genesis)
    expect(await validateChain([], config)).toMatchObject({ code: 'GENESIS' })
    expect(await validateChain([genesis], { ...config, capacity: 1 })).toMatchObject({ code: 'GENESIS' })
    expect(await validateChain([{ ...genesis, allocations: [null, null] }], config)).toMatchObject({ code: 'GENESIS' })
  })

  it('reserves outgoing funds and selects fees while preserving account nonce order', async () => {
    const ledger = startLedger(config.genesis)
    const send = (wallet: Wallet, target: Wallet, amount: bigint, fee: bigint, nonce: bigint) =>
      authoriseTransfer(wallet, config.chainId, { recipient: target.address, amount, fee, nonce })
    const a = await send(alice, bob, 3000n, 1n, 0n)
    const b = await send(alice, bob, 100n, 90n, 1n)
    const c = await send(bob, alice, 500n, 50n, 0n)
    let pool = emptyMempool()
    for (const transaction of [a, b, c]) pool = (await submitPending(pool, ledger, transaction, config.chainId)).pool
    expect(chooseTransactions(pool, ledger, 3).map(({ id }) => id)).toEqual([c.id, a.id, b.id])
    expect(walletBalances(ledger, pool, alice.address)).toEqual({ confirmed: 5000n, available: 1809n, incoming: 500n, reserved: 3191n, nonce: 2n })
    expect((await submitPending(pool, ledger, a, config.chainId)).result).toMatchObject({ code: 'DUPLICATE' })
    const overdraw = await send(alice, bob, 1810n, 0n, 2n)
    expect((await submitPending(pool, ledger, overdraw, config.chainId)).result).toMatchObject({ code: 'FUNDS' })
  })

  it('rebuilds balances, fees and supply and reports confirmations and search results', async () => {
    const genesis = await createGenesis(config)
    const transaction = await authoriseTransfer(alice, config.chainId, { recipient: bob.address, amount: 100n, fee: 7n, nonce: 0n })
    const block = await seal(await prepareBlock(config, genesis, miner.address, [transaction], 1))
    const chain = [genesis, block]
    const result = await validateChain(chain, config)
    if (!result.ok) throw new Error(result.message)
    const { ledger, work } = result.value
    expect(work).toBe(16n)
    expect(accountAt(ledger, alice.address).balance).toBe(4893n)
    expect(accountAt(ledger, bob.address).balance).toBe(4100n)
    expect(accountAt(ledger, miner.address).balance).toBe(2507n)
    expect(ledger.supply).toBe(11500n)
    expect([...ledger.accounts.values()].reduce((total, account) => total + account.balance, 0n)).toBe(ledger.supply)
    expect(receipt(chain, emptyMempool(), transaction.id)).toMatchObject({ status: 'confirmed', confirmations: 1 })
    expect(findBlocks(chain, transaction.id)).toEqual([block])
    expect(findBlocks(chain, bob.address)).toEqual(chain)
    expect((await revalidateMempool({ pending: [transaction], rejected: [] }, ledger, config.chainId)).pending).toEqual([])
  })

  it('rejects tampering, false issuance, broken links and hashes missing the target', async () => {
    const genesis = await createGenesis(config)
    const transaction = await authoriseTransfer(alice, config.chainId, { recipient: bob.address, amount: 100n, fee: 7n, nonce: 0n })
    const candidate = await prepareBlock(config, genesis, miner.address, [transaction], 1)
    const block = await seal(candidate)
    expect(await validateChain([genesis, null], config)).toMatchObject({ code: 'STRUCTURE' })
    expect(await validateChain([genesis, { ...block, hash: 'f'.repeat(64) }], config)).toMatchObject({ code: 'HASH' })
    expect(await validateChain([genesis, { ...block, transactions: [{ ...transaction, amount: 900n }] }], config)).toMatchObject({ code: 'IDENTIFIER' })
    expect(await validateChain([genesis, { ...block, transactions: [] }], config)).toMatchObject({ code: 'COMMITMENT' })
    expect(await validateChain([genesis, { ...block, header: { ...block.header, previous: 'f'.repeat(64) } }], config)).toMatchObject({ code: 'LINK' })
    expect(await validateChain([genesis, { ...block, header: { ...block.header, reward: { subsidy: 9000n, fees: 7n } } }], config)).toMatchObject({ code: 'ISSUANCE' })
    let unsealed = candidate
    for (let nonce = 0; meetsWorkTarget(unsealed.hash, 1); nonce++) {
      const header = { ...candidate.header, nonce }
      unsealed = { ...candidate, header, hash: await blockId(header) }
    }
    expect(await validateChain([genesis, unsealed], config)).toMatchObject({ code: 'WORK' })
  })
})
