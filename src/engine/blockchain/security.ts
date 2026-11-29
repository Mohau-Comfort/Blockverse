import { WeightedGraph } from '../graph/graph'
import { createGenesis, meetsWorkTarget, prepareBlock, tip, validateChain } from './chain'
import { createWallet, randomIdentifier, transactionId } from './crypto'
import { authoriseTransfer, startLedger, validateTransfer } from './ledger'
import { emptyMempool, submitPending } from './mempool'
import type { MiningResult } from './mining'
import type { Block, BlockHeader, ConsensusConfiguration, ValidationResult, Wallet } from './model'
import { BlockchainNetwork } from './network'

export const securityCases = {
  history: 'Change a historical amount',
  hash: 'Change a stored block hash',
  link: 'Break a previous-block link',
  remine: 'Re-mine an altered transfer',
  forged: 'Submit a forged signature',
  funds: 'Spend beyond available funds',
  duplicate: 'Submit a duplicate transfer',
  double: 'Sign conflicting spends with the same nonce',
  partition: 'Resolve competing chains after a partition',
  majority: 'Compare a majority of simulated mining opportunities',
} as const

export type SecurityCase = keyof typeof securityCases
export type ExperimentMiner = (header: BlockHeader) => Promise<MiningResult>
export interface ExperimentStep { readonly label: string; readonly result: string }

function verdict(label: string, result: ValidationResult<unknown>): ExperimentStep {
  return { label, result: result.ok ? 'Accepted under the simulation rules.' : `${result.code} · ${result.message}` }
}

function flipped(hash: string) { return (hash.startsWith('0') ? '1' : '0') + hash.slice(1) }

async function seal(candidate: Block, mine: ExperimentMiner): Promise<Block> {
  const proof = await mine(candidate.header)
  if (proof.status !== 'found') throw new Error(proof.status === 'cancelled' ? 'Experiment cancelled.' : 'Experiment exhausted its mining budget.')
  return { ...candidate, hash: proof.hash, header: { ...candidate.header, nonce: proof.nonce } }
}

async function compareBranches(kind: 'partition' | 'majority', config: ConsensusConfiguration, alice: Wallet, bob: Wallet, mine: ExperimentMiner, reconnect = true) {
  const topology = new WeightedGraph({
    directed: false,
    vertices: [{ id: 'west', label: 'West', online: true }, { id: 'east', label: 'East', online: true }],
    edges: [{ id: 'relay', from: 'west', to: 'east', enabled: true, weights: { latency: 12, distance: 1, cost: 0 } }],
  })
  const network = await BlockchainNetwork.create(config, topology)
  network.setPartition(['west'])
  async function publish(id: string, wallet: Wallet, difficulty: number) {
    const parent = tip(network.node(id).chain)
    if (!parent) throw new Error('The experiment is missing genesis.')
    const block = await seal(await prepareBlock(config, parent, wallet.address, [], difficulty), mine)
    const events = await network.publishBlock(id, block)
    if (!events.some(({ type }) => type === 'adopted')) throw new Error('The experiment candidate was rejected.')
  }
  await publish('west', alice, 1)
  await publish('east', bob, kind === 'partition' ? 2 : 1)
  await publish(kind === 'partition' ? 'west' : 'east', kind === 'partition' ? alice : bob, 1)
  const west = network.node('west')
  const east = network.node('east')
  if (reconnect) network.setPartition(null)
  const sync = reconnect ? await network.synchronise() : []
  const final = network.node('west')
  const sameTip = tip(final.chain)?.hash === tip(network.node('east').chain)?.hash
  return { sameTip, valid: (await validateChain(final.chain, config)).ok, greaterWork: final.work === (west.work > east.work ? west.work : east.work),
    steps: [
    { label: 'West while isolated', result: `Height ${west.chain.length - 1} · verified work ${west.work}` },
    { label: 'East while isolated', result: `Height ${east.chain.length - 1} · verified work ${east.work}` },
    { label: kind === 'majority' ? 'Assigned mining opportunities' : 'Fork resolution', result: kind === 'majority'
      ? 'East was assigned two of three successful opportunities in this toy scenario. The exercise fixes the schedule to demonstrate the effect of a work advantage.'
      : 'West produced more blocks. East produced the greater cumulative work.' },
    { label: reconnect ? 'Reconnected replicas' : 'Replicas remain partitioned', result: `Height ${final.chain.length - 1} · work ${final.work} · ${sync.filter((event) => event.type === 'adopted' && event.reorganised).length} reorganisations` },
  ] }
}

export async function runForkExercise(mine: ExperimentMiner, reconnect: boolean) {
  const [alice, bob] = await Promise.all([createWallet(), createWallet()])
  return compareBranches('partition', { chainId: `academy-fork-${randomIdentifier()}`, genesis: [{ address: alice.address, amount: 2000n }],
    subsidy: 100n, capacity: 3 }, alice, bob, mine, reconnect)
}

export async function runSecurityExperiment(kind: SecurityCase, mine: ExperimentMiner): Promise<ExperimentStep[]> {
  const [alice, bob] = await Promise.all([createWallet(), createWallet()])
  const config: ConsensusConfiguration = { chainId: `security-${randomIdentifier()}`, genesis: [{ address: alice.address, amount: 2000n }],
    subsidy: 100n, capacity: 3 }
  if (kind === 'partition' || kind === 'majority') return (await compareBranches(kind, config, alice, bob, mine)).steps

  const ledger = startLedger(config.genesis)
  const payment = (amount: bigint) => authoriseTransfer(alice, config.chainId, { recipient: bob.address, amount, fee: 10n, nonce: 0n })
  const original = await payment(250n)
  if (kind === 'funds') return [verdict('Signed spend', await validateTransfer(ledger, await payment(2500n), config.chainId))]
  if (kind === 'duplicate' || kind === 'double') {
    const first = await submitPending(emptyMempool(), ledger, original, config.chainId)
    const next = await submitPending(first.pool, ledger, kind === 'double' ? await payment(300n) : original, config.chainId)
    return [verdict('First transfer', first.result), verdict(kind === 'double' ? 'Conflicting nonce' : 'Repeated identifier', next.result)]
  }
  if (kind === 'forged') {
    const forgery = { ...original, signature: '00'.repeat(64) }
    return [verdict('Forged signature with a new matching identifier', await validateTransfer(ledger, { ...forgery, id: await transactionId(forgery) }, config.chainId))]
  }
  const genesis = await createGenesis(config)
  if (kind === 'remine') {
    const edited = { ...original, amount: original.amount + 1n }
    const block = await seal(await prepareBlock(config, genesis, bob.address, [{ ...edited, id: await transactionId(edited) }], 1), mine)
    return [
      { label: 'New proof of work', result: meetsWorkTarget(block.hash, block.header.difficulty) ? `Target met · ${block.hash}` : 'Target missed.' },
      verdict('Independent full-chain validation', await validateChain([genesis, block], config)),
    ]
  }
  const block = await seal(await prepareBlock(config, genesis, bob.address, [original], 1), mine)
  const changed = kind === 'history' ? { ...block, transactions: [{ ...original, amount: original.amount + 1n }] }
    : kind === 'hash' ? { ...block, hash: flipped(block.hash) }
      : { ...block, header: { ...block.header, previous: flipped(block.header.previous) } }
  return [verdict('Original chain', await validateChain([genesis, block], config)), verdict('Altered chain', await validateChain([genesis, changed], config))]
}
