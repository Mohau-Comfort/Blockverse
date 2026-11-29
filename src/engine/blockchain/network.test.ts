import { beforeAll, expect, it } from 'vitest'
import { WeightedGraph } from '../graph/graph'
import { prepareBlock, tip } from './chain'
import { createWallet } from './crypto'
import { accountAt, authoriseTransfer } from './ledger'
import { chooseTransactions } from './mempool'
import { mineHeader } from './mining'
import { BlockchainNetwork } from './network'
import type { ConsensusConfiguration, Wallet } from './model'

let alice: Wallet
let bob: Wallet
let config: ConsensusConfiguration
beforeAll(async () => {
  [alice, bob] = await Promise.all([createWallet(), createWallet()])
  config = { chainId: 'network-test', genesis: [{ address: alice.address, amount: 2000n }], subsidy: 300n, capacity: 4 }
})
const graph = () => new WeightedGraph({
  directed: false,
  vertices: ['a', 'b'].map((id) => ({ id, label: id.toUpperCase(), online: true })),
  edges: [{ id: 'a-b', from: 'a', to: 'b', enabled: true, weights: { latency: 5, distance: 1, cost: 0 } }],
})
const transfer = () => authoriseTransfer(alice, config.chainId, { recipient: bob.address, amount: 400n, fee: 10n, nonce: 0n })

async function candidate(network: BlockchainNetwork, id: string, difficulty: number) {
  const node = network.node(id)
  const parent = tip(node.chain)
  if (!parent) throw new Error('Missing fixture parent.')
  const block = await prepareBlock(config, parent, id === 'a' ? alice.address : bob.address,
    chooseTransactions(node.mempool, node.ledger, config.capacity), difficulty)
  const proof = await mineHeader(block.header)
  if (proof.status !== 'found') throw new Error('Failed bounded fixture mining.')
  return { ...block, hash: proof.hash, header: { ...block.header, nonce: proof.nonce } }
}

it('validates independently and carries events along available links with virtual delay', async () => {
  const network = await BlockchainNetwork.create(config, graph())
  expect(network.node('a').chain).not.toBe(network.node('b').chain)
  expect(network.node('a').ledger.accounts).not.toBe(network.node('b').ledger.accounts)
  const pending = await transfer()
  const events = await network.broadcastTransaction('a', pending)
  expect(events).toContainEqual(expect.objectContaining({ type: 'transfer', from: 'a', to: 'b', time: 1, arrival: 6 }))
  expect(events).toContainEqual(expect.objectContaining({ type: 'accepted', node: 'b', time: 6 }))
  expect(network.node('a').mempool.pending[0]).not.toBe(network.node('b').mempool.pending[0])
  const mined = await candidate(network, 'a', 1)
  await network.publishBlock('a', mined)
  expect(network.node('b').ledger.supply).toBe(2300n)
  expect(network.node('b').mempool.pending).toEqual([])
  expect(network.node('a').chain[1]).not.toBe(network.node('b').chain[1])
  expect(await network.broadcastTransaction('b', pending)).toMatchObject([{ type: 'duplicate' }])
})

it('keeps forks separate and switches from a longer branch to greater verified cumulative work', async () => {
  const network = await BlockchainNetwork.create(config, graph())
  network.setPartition(['a'])
  const orphan = await transfer()
  await network.broadcastTransaction('a', orphan)
  expect(network.node('b').mempool.pending).toEqual([])
  await network.publishBlock('a', await candidate(network, 'a', 1))
  await network.publishBlock('a', await candidate(network, 'a', 1))
  const heavy = await candidate(network, 'b', 2)
  await network.publishBlock('b', heavy)
  expect(network.node('a').chain).toHaveLength(3)
  expect(network.node('b').chain).toHaveLength(2)
  network.setPartition(null)
  const events = await network.synchronise()
  expect(events).toContainEqual(expect.objectContaining({ type: 'adopted', node: 'a', work: 256n, reorganised: true }))
  expect(tip(network.node('a').chain)?.hash).toBe(heavy.hash)
  expect(accountAt(network.node('a').ledger, alice.address).balance).toBe(2000n)
  expect(network.node('a').mempool.pending).toEqual([orphan])
  expect(network.node('b').mempool.pending).toEqual([orphan])
}, 15_000)

it('rejects an offline origin and catches up a recovered replica', async () => {
  const network = await BlockchainNetwork.create(config, graph())
  network.setOnline('b', false)
  expect(await network.broadcastTransaction('b', await transfer())).toMatchObject([{ type: 'rejected', error: { code: 'OFFLINE' } }])
  const mined = await candidate(network, 'a', 1)
  await network.publishBlock('a', mined)
  expect(network.node('b').chain).toHaveLength(1)
  network.setOnline('b', true)
  await network.synchronise()
  expect(tip(network.node('b').chain)?.hash).toBe(mined.hash)
})

it('uses the smaller valid tip hash for equal work and serialises competing submissions', async () => {
  const network = await BlockchainNetwork.create(config, graph())
  const original = await transfer()
  const conflict = await authoriseTransfer(alice, config.chainId, { recipient: bob.address, amount: 410n, fee: 10n, nonce: 0n })
  const [first, second] = await Promise.all([network.broadcastTransaction('a', original), network.broadcastTransaction('b', conflict)])
  expect(first[0]?.type).toBe('accepted')
  expect(second[0]).toMatchObject({ type: 'rejected', error: { code: 'NONCE' } })
  network.setPartition(['a'])
  const [west, east] = await Promise.all([candidate(network, 'a', 1), candidate(network, 'b', 1)])
  await Promise.all([network.publishBlock('a', west), network.publishBlock('b', east)])
  network.setPartition(null)
  await network.synchronise()
  const least = [west.hash, east.hash].sort()[0]
  expect(tip(network.node('a').chain)?.hash).toBe(least)
  expect(tip(network.node('b').chain)?.hash).toBe(least)
})
