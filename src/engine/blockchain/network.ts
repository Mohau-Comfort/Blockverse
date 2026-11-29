import { WeightedGraph } from '../graph/graph'
import { createMessage, propagate } from '../graph/propagation'
import { createGenesis, tip, validateChain } from './chain'
import { startLedger } from './ledger'
import { emptyMempool, revalidateMempool, submitPending, type Mempool } from './mempool'
import {
  reject, type Block, type Blockchain, type BlockchainEvent, type ConsensusConfiguration,
  type Hash, type LedgerState, type SignedTransaction,
} from './model'

export interface NetworkNode {
  readonly id: string
  readonly chain: Blockchain
  readonly ledger: LedgerState
  readonly work: bigint
  readonly mempool: Mempool
  readonly knownTransactions: ReadonlySet<Hash>
  readonly knownBlocks: ReadonlySet<Hash>
}

export class BlockchainNetwork {
  private readonly peers = new Map<string, NetworkNode>()
  private readonly enabled: Map<string, boolean>
  private readonly graph: WeightedGraph
  private tick = 0
  private partitioned = false
  private actions = Promise.resolve()

  private constructor(readonly configuration: ConsensusConfiguration, topology: WeightedGraph, genesis: Block) {
    this.graph = new WeightedGraph(topology)
    this.enabled = new Map(topology.edges.map((edge) => [edge.id, edge.enabled]))
    for (const { id } of topology.vertices) {
      this.peers.set(id, {
        id, chain: [structuredClone(genesis)], ledger: startLedger(genesis.allocations), work: 0n,
        mempool: emptyMempool(), knownTransactions: new Set(), knownBlocks: new Set([genesis.hash]),
      })
    }
  }

  static async create(config: ConsensusConfiguration, graph: WeightedGraph): Promise<BlockchainNetwork> {
    const configuration = structuredClone(config)
    return new BlockchainNetwork(configuration, graph, await createGenesis(configuration))
  }

  get topology() { return new WeightedGraph(this.graph) }
  get time() { return this.tick }
  get partition() { return this.partitioned }

  node(id: string): NetworkNode {
    const node = this.peers.get(id)
    if (!node) throw new Error('Unknown blockchain node.')
    return node
  }

  setOnline(id: string, online: boolean) {
    this.graph.updateVertex(id, { online })
  }

  setPartition(firstGroup: readonly string[] | null) {
    if (firstGroup) for (const id of firstGroup) this.graph.vertex(id)
    const group = new Set(firstGroup)
    for (const edge of this.graph.edges) {
      this.graph.updateEdge(edge.id, {
        enabled: this.enabled.get(edge.id) === true && (!firstGroup || group.has(edge.from) === group.has(edge.to)),
      })
    }
    this.partitioned = firstGroup !== null
  }

  private serial<T>(action: () => Promise<T>): Promise<T> {
    const result = this.actions.then(action)
    this.actions = result.then(() => undefined, () => undefined)
    return result
  }

  broadcastTransaction(origin: string, transaction: SignedTransaction, signal?: AbortSignal): Promise<BlockchainEvent[]> {
    const copy = { ...transaction }
    return this.serial(() => this.sendTransaction(origin, copy, signal))
  }

  private async sendTransaction(origin: string, transaction: SignedTransaction, signal?: AbortSignal): Promise<BlockchainEvent[]> {
    signal?.throwIfAborted()
    const events: BlockchainEvent[] = []
    const time = ++this.tick
    if (!this.online(origin, 'transaction', transaction.id, time, events)) return events
    if (!await this.receiveTransaction(origin, transaction, time, events)) return events
    await this.relay(origin, 'transaction', transaction.id, time, events,
      (id, arrival) => this.receiveTransaction(id, transaction, arrival, events), signal)
    return events
  }

  publishBlock(origin: string, block: Block, parent?: Blockchain, signal?: AbortSignal): Promise<BlockchainEvent[]> {
    const candidate = structuredClone(block)
    const history = parent && structuredClone(parent)
    return this.serial(() => this.sendBlock(origin, candidate, history, signal))
  }

  private async sendBlock(origin: string, block: Block, parent?: Blockchain, signal?: AbortSignal): Promise<BlockchainEvent[]> {
    signal?.throwIfAborted()
    const events: BlockchainEvent[] = []
    const time = ++this.tick
    if (!this.online(origin, 'block', block.hash, time, events)) return events
    const chain = structuredClone([...(parent ?? this.node(origin).chain), block])
    if (!await this.receiveChain(origin, chain, time, events, true)) return events
    await this.relay(origin, 'block', block.hash, time, events, (id, arrival) => this.receiveChain(id, chain, arrival, events), signal)
    return events
  }

  synchronise(signal?: AbortSignal): Promise<BlockchainEvent[]> {
    return this.serial(() => this.exchangeInventories(signal))
  }

  private async exchangeInventories(signal?: AbortSignal): Promise<BlockchainEvent[]> {
    signal?.throwIfAborted()
    const events: BlockchainEvent[] = []
    const snapshots = this.graph.vertices.filter(({ online }) => online).map(({ id }) => this.node(id))
    for (const { id, chain } of snapshots) {
      const block = tip(chain)
      if (block) await this.relay(id, 'block', block.hash, ++this.tick, events, (peer, arrival) => this.receiveChain(peer, chain, arrival, events), signal)
    }
    const transfers = snapshots.flatMap(({ id }) => this.node(id).mempool.pending.map((transaction) => ({ id, transaction })))
    for (const { id, transaction } of transfers) {
      await this.relay(id, 'transaction', transaction.id, ++this.tick, events,
        (peer, arrival) => this.receiveTransaction(peer, transaction, arrival, events), signal)
    }
    return events
  }

  private online(id: string, item: 'transaction' | 'block', hash: Hash, time: number, events: BlockchainEvent[]): boolean {
    if (this.graph.vertex(id).online) return true
    events.push({ type: 'rejected', item, id: hash, node: id, time, error: reject('OFFLINE', 'The selected node is offline.') })
    return false
  }

  private async relay(origin: string, item: 'transaction' | 'block', id: Hash, time: number,
    events: BlockchainEvent[], deliver: (node: string, arrival: number) => Promise<boolean>, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const traffic = propagate(this.graph, [createMessage(id, origin, item, time)])
    for (const step of traffic.steps) {
      signal?.throwIfAborted()
      if ('time' in step) this.tick = Math.max(this.tick, step.time)
      if (step.kind === 'transmit') {
        events.push({ type: 'transfer', item, id, edge: step.edge, from: step.from,
          to: step.entry.vertex, time: step.time, arrival: step.entry.priority })
      } else if (step.kind === 'deliver' && step.vertex !== origin) {
        await deliver(step.vertex, step.time)
      } else if (step.kind === 'duplicate') {
        events.push({ type: 'duplicate', item, id, node: step.vertex, time: step.time })
      }
    }
    this.tick = Math.max(this.tick, traffic.time)
  }

  private async receiveTransaction(id: string, transaction: SignedTransaction, time: number, events: BlockchainEvent[]) {
    const node = this.node(id)
    if (node.ledger.confirmed.has(transaction.id) || node.mempool.pending.some((entry) => entry.id === transaction.id)) {
      events.push({ type: 'duplicate', item: 'transaction', id: transaction.id, node: id, time })
      return false
    }
    const { pool, result } = await submitPending(node.mempool, node.ledger, transaction, this.configuration.chainId)
    this.peers.set(id, { ...node, mempool: pool,
      knownTransactions: result.ok ? new Set(node.knownTransactions).add(result.value.id) : node.knownTransactions })
    events.push(result.ok ? { type: 'accepted', item: 'transaction', id: transaction.id, node: id, time }
      : { type: 'rejected', item: 'transaction', id: transaction.id, node: id, time, error: result })
    return result.ok
  }

  private async receiveChain(id: string, chain: Blockchain, time: number, events: BlockchainEvent[], mined = false) {
    const node = this.node(id)
    const candidate = tip(chain)
    const current = tip(node.chain)
    if (!candidate || !current) throw new Error('A replica is missing its genesis.')
    const hash = candidate.hash
    if (node.knownBlocks.has(hash)) {
      events.push({ type: 'duplicate', item: 'block', id: hash, node: id, time })
      return false
    }
    const copy = structuredClone(chain)
    const validated = await validateChain(copy, this.configuration)
    if (!validated.ok) {
      events.push({ type: 'rejected', item: 'block', id: hash, node: id, time, error: validated })
      return false
    }
    const knownBlocks = new Set([...node.knownBlocks, ...copy.map((block) => block.hash)])
    const transactions = copy.flatMap((block) => block.transactions)
    const knownTransactions = new Set([...node.knownTransactions, ...transactions.map((transaction) => transaction.id)])
    const { ledger, work } = validated.value
    events.push({ type: mined ? 'mined' : 'accepted', item: 'block', id: hash, node: id, time })
    if (work > node.work || (work === node.work && hash < current.hash)) {
      const reorganised = !copy.some((block) => block.hash === current.hash)
      const orphaned = node.chain.flatMap((block) => block.transactions).filter((transaction) => !ledger.confirmed.has(transaction.id))
      const mempool = await revalidateMempool(node.mempool, ledger, this.configuration.chainId, orphaned)
      this.peers.set(id, { id, chain: copy, ledger, work, mempool, knownBlocks, knownTransactions })
      events.push({ type: 'adopted', hash, node: id, time, work, reorganised })
    } else {
      this.peers.set(id, { ...node, knownBlocks, knownTransactions })
    }
    return true
  }
}
