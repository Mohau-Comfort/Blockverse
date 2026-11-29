import { prepareBlock, validateChain } from '../engine/blockchain/chain'
import { createWallet, randomIdentifier, verifySignature } from '../engine/blockchain/crypto'
import { authoriseTransfer } from '../engine/blockchain/ledger'
import type { BlockHeader, ConsensusConfiguration, SignedTransaction, Wallet } from '../engine/blockchain/model'
import type { MiningResult } from '../engine/blockchain/mining'
import { BlockchainNetwork } from '../engine/blockchain/network'
import { WeightedGraph } from '../engine/graph/graph'
import type { ExerciseResult } from './exerciseResult'

export interface ChainExercise {
  readonly stage: 'wallets' | 'signed' | 'relayed' | 'mined' | 'inspected' | 'checked'
  readonly alice: Wallet
  readonly bob: Wallet
  readonly config: ConsensusConfiguration
  readonly network: BlockchainNetwork
  readonly transaction?: SignedTransaction
  readonly result: ExerciseResult
}
const empty: ExerciseResult = { completed: false, readings: [], events: [], explanation: '', metrics: {} }

export async function initialiseChain(): Promise<ChainExercise> {
  const [alice, bob] = await Promise.all([createWallet(), createWallet()])
  const config = { chainId: 'academy-' + randomIdentifier(), genesis: [{ address: alice.address, amount: 2000n }], subsidy: 0n, capacity: 3 }
  const graph = new WeightedGraph({
    directed: false, vertices: [{ id: 'jnb', label: 'Johannesburg', online: true }, { id: 'tyo', label: 'Tokyo', online: true }],
    edges: [{ id: 'jnb-tyo', from: 'jnb', to: 'tyo', enabled: true, weights: { cost: 0, latency: 25, distance: 1 } }],
  })
  const network = await BlockchainNetwork.create(config, graph)
  return { stage: 'wallets', alice, bob, config, network,
    result: { ...empty, readings: [['Alice’s public address', alice.address], ['Bob’s public address', bob.address]],
      explanation: 'The exercise generated two disposable wallets. The keys stay in memory for this exercise.' } }
}

export async function stepChain(state: ChainExercise, mine: (header: BlockHeader) => Promise<MiningResult>, signal?: AbortSignal): Promise<ChainExercise> {
  signal?.throwIfAborted()
  const { alice, bob, config, network, result } = state
  if (state.stage === 'wallets') {
    const transaction = await authoriseTransfer(alice, config.chainId, { recipient: bob.address, amount: 100n, fee: 1n, nonce: 0n })
    if (!await verifySignature(transaction)) throw new Error('The signed transaction did not pass signature verification.')
    return { ...state, transaction, stage: 'signed', result: { ...result, readings: [...result.readings, ['Signed transfer ID', transaction.id]],
      explanation: 'Alice signed the canonical transaction for 1 fictional BLOCK. The signature verifies against her public key.' } }
  }
  const transaction = state.transaction
  if (!transaction) throw new Error('Sign the transfer first.')
  if (state.stage === 'signed') {
    const events = await network.broadcastTransaction('jnb', transaction, signal)
    if (!network.node('tyo').mempool.pending.some(({ id }) => id === transaction.id)) throw new Error('Tokyo did not accept the transfer.')
    return { ...state, stage: 'relayed', result: { ...result, events: events.map((event) => event.type + ' · day-independent tick ' + event.time),
      explanation: 'Tokyo accepted the transaction into its pending pool. Confirmation comes after a valid block is adopted.' } }
  }
  if (state.stage === 'relayed') {
    const candidate = await prepareBlock(config, network.node('jnb').chain.at(-1)!, alice.address, [transaction], 1)
    const proof = await mine(candidate.header)
    if (proof.status !== 'found') throw new Error(proof.status === 'cancelled' ? 'Mining cancelled.' : 'No proof found in this mining attempt.')
    const events = await network.publishBlock('jnb', { ...candidate, hash: proof.hash, header: { ...candidate.header, nonce: proof.nonce } }, undefined, signal)
    if (!network.node('tyo').ledger.confirmed.has(transaction.id)) throw new Error('Tokyo did not confirm the transfer.')
    return { ...state, stage: 'mined', result: { ...result, events: [...result.events, ...events.map((event) => event.type + ' · tick ' + event.time)],
      explanation: 'Tokyo accepted the mined block and updated its confirmed ledger.' } }
  }
  const chain = network.node('tyo').chain
  const last = chain.at(-1)!
  if (state.stage === 'mined') {
    return { ...state, stage: 'inspected', result: { ...result, readings: [...result.readings,
      ['Block height', String(last.header.height)], ['Block hash', last.hash], ['Merkle root', last.header.root], ['Nonce', String(last.header.nonce)],
      ['Bob’s confirmed balance', String(network.node('tyo').ledger.accounts.get(bob.address)?.balance ?? 0n) + ' BLOCK base units']],
      explanation: 'The block explorer reads the accepted Tokyo replica. One BLOCK is 100 base units.' } }
  }
  if (state.stage === 'checked') return state
  const original = await validateChain(chain, config)
  const edited = { ...last, transactions: [{ ...transaction, amount: transaction.amount + 1n }] }
  const altered = await validateChain([...chain.slice(0, -1), edited], config)
  return { ...state, stage: 'checked', result: {
    completed: original.ok && !altered.ok && network.node('tyo').ledger.confirmed.has(transaction.id),
    readings: [...result.readings, ['Original chain', original.ok ? 'Valid' : original.code], ['Altered chain', altered.ok ? 'Accepted' : altered.code]],
    events: [...result.events, altered.ok ? 'Altered chain accepted.' : altered.message],
    explanation: 'The altered history was checked against the same canonical transaction and block rules. The original confirmed ledger remains available for comparison.',
    metrics: { confirmed: network.node('tyo').ledger.confirmed.has(transaction.id) ? 1 : 0, rejected: altered.ok ? 0 : 1 },
  } }
}
