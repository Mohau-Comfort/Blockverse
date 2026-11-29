import { createScenario } from '../../data/graphScenarios'
import { dijkstra } from '../graph/dijkstra'
import { WeightedGraph } from '../graph/graph'
import { postTransaction, reversal } from './accounting'
import { accountAt, availableBalance, bankAt, book, post, record, spendable, transferLegs, type FinancialWorld } from './banking'
import { convert, createFx, fxQuote, rateFor, type FxMarket } from './foreignExchange'
import { assertAmount, type Money } from './money'

export interface PaymentInstruction {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly amount: bigint
  readonly metric: 'latency' | 'cost'
  readonly blocked: boolean
}

export interface PaymentQuote {
  readonly sent: Money; readonly received: Money; readonly fee: Money; readonly spreadCost: bigint
  readonly hops: readonly string[]; readonly edges: readonly string[]; readonly latencyMs: number; readonly days: number
  readonly routeFeesZar: bigint
}

export interface Settlement {
  readonly instruction: PaymentInstruction; readonly quote: PaymentQuote
  readonly status: 'pending' | 'settled' | 'rejected' | 'reversed'; readonly started: number; readonly due: number
  readonly communicated: number; readonly reference?: string; readonly reason?: string
}

export interface PaymentRail {
  readonly topology: WeightedGraph
  readonly market: FxMarket
  readonly payments: readonly Settlement[]
}

export function createPaymentRail(): PaymentRail {
  const source = createScenario('geographic')
  return { topology: new WeightedGraph({ directed: false, vertices: source.vertices, edges: source.edges }), market: createFx(), payments: [] }
}

export function withCorrespondent(rail: PaymentRail, id: string, enabled: boolean): PaymentRail {
  const topology = new WeightedGraph(rail.topology)
  topology.updateEdge(id, { enabled })
  return { ...rail, topology }
}

export function setCorrespondentTerms(rail: PaymentRail, id: string, latency: number, cost: number): PaymentRail {
  if (!Number.isSafeInteger(latency) || latency < 0 || latency > 5000 || !Number.isSafeInteger(cost) || cost < 0 || cost > 100_000) {
    throw new Error('Use 0–5,000 messaging milliseconds and 0–100,000 ZAR cents per link.')
  }
  const topology = new WeightedGraph(rail.topology)
  const edge = topology.edge(id)
  topology.updateEdge(id, { weights: { ...edge.weights, latency, cost } })
  return { ...rail, topology }
}

export function quotePayment(world: FinancialWorld, rail: PaymentRail, instruction: Omit<PaymentInstruction, 'id' | 'blocked'>): PaymentQuote {
  assertAmount(instruction.amount)
  const from = bankAt(world, accountAt(world, instruction.from).bank)
  const to = bankAt(world, accountAt(world, instruction.to).bank)
  if (instruction.from === instruction.to) throw new Error('Choose different sender and recipient accounts.')
  const route = dijkstra(rail.topology, from.hub, to.hub, instruction.metric)
  if (route.total === null) throw new Error('No available correspondent route.')
  const edges = route.pathEdges.map((id) => rail.topology.edge(id))
  const routeFeesZar = edges.reduce((sum, edge) => sum + BigInt(edge.weights.cost), from.id === to.id ? 0n : 150n)
  const latencyMs = edges.reduce((sum, edge) => sum + edge.weights.latency, 0)
  const sent = { currency: from.currency, minor: instruction.amount }
  const fee = convert({ currency: 'ZAR', minor: routeFeesZar }, rateFor(rail.market, 'ZAR', from.currency))
  const converted = fxQuote(rail.market, sent, to.currency)
  if (converted.receive.minor <= 0n) throw new Error('The payment rounds to zero in the recipient currency.')
  return { sent, received: converted.receive, fee, spreadCost: converted.spreadCost, hops: route.path, edges: route.pathEdges,
    latencyMs, days: 1 + Math.ceil(latencyMs / 100), routeFeesZar }
}

function adjustHold(world: FinancialWorld, account: string, amount: bigint): FinancialWorld {
  const next = (world.holds.get(account) ?? 0n) + amount
  if (next < 0n) throw new Error('Payment reservation is missing.')
  return { ...world, holds: new Map(world.holds).set(account, next) }
}

function replace(rail: PaymentRail, payment: Settlement): PaymentRail {
  return { ...rail, payments: rail.payments.map((entry) => entry.instruction.id === payment.instruction.id ? payment : entry) }
}

export function submitPayment(world: FinancialWorld, rail: PaymentRail, instruction: PaymentInstruction, earliestDay = world.tick) {
  if (!instruction.id.trim()) throw new Error('Enter a payment reference.')
  if (!Number.isSafeInteger(earliestDay) || earliestDay < world.tick) throw new Error('Invalid settlement date.')
  const existing = rail.payments.find((payment) => payment.instruction.id === instruction.id)
  if (existing) {
    const original = existing.instruction
    if (original.from !== instruction.from || original.to !== instruction.to || original.amount !== instruction.amount
      || original.metric !== instruction.metric || original.blocked !== instruction.blocked) throw new Error('This idempotency reference belongs to a different instruction.')
    return { world, rail, payment: existing }
  }
  const quote = quotePayment(world, rail, instruction)
  const total = quote.sent.minor + quote.fee.minor
  const reason = instruction.blocked ? 'The fictional compliance check held this instruction.'
    : availableBalance(world, instruction.from) < total ? 'Insufficient available funds.' : undefined
  const payment: Settlement = { instruction: { ...instruction }, quote, reason, status: reason ? 'rejected' : 'pending',
    started: world.tick, due: Math.max(earliestDay, world.tick + quote.days), communicated: 0 }
  return {
    rail: { ...rail, payments: [...rail.payments, payment] }, payment,
    world: record(reason ? world : adjustHold(world, instruction.from, total), `${instruction.id} ${reason ?? 'validated and reserved. Payment messages are pending.'}`),
  }
}

export function cancelPendingPayment(world: FinancialWorld, rail: PaymentRail, id: string, reason: string) {
  const payment = rail.payments.find(({ instruction }) => instruction.id === id)
  if (!payment || payment.status !== 'pending') return { world, rail }
  const total = payment.quote.sent.minor + payment.quote.fee.minor
  return {
    world: record(adjustHold(world, payment.instruction.from, -total), reason),
    rail: replace(rail, { ...payment, status: 'rejected', reason }),
  }
}

export function progressPayments(world: FinancialWorld, rail: PaymentRail) {
  let current = world
  let next = rail
  for (const original of rail.payments) {
    if (original.status !== 'pending') continue
    const { instruction, quote, started, due } = original
    const principal = quote.sent.minor
    const fee = quote.fee.minor
    let payment = original
    const available = quote.edges.every((edge) => rail.topology.isAvailable(rail.topology.edge(edge)))
      && quote.hops.every((vertex) => rail.topology.vertex(vertex).online)
    const progressed = Math.min(quote.edges.length, Math.floor((world.tick - started) * quote.edges.length / quote.days))
    if (available && progressed > payment.communicated) {
      for (const edge of quote.edges.slice(payment.communicated, progressed)) current = record(current, `${instruction.id} instruction relayed across ${edge}.`)
      payment = { ...payment, communicated: progressed }
    }
    if (due > world.tick && available) {
      next = replace(next, payment)
      continue
    }
    current = adjustHold(current, instruction.from, -(principal + fee))
    try {
      if (!available) throw new Error('A correspondent went offline before settlement.')
      const legs = quote.sent.currency === quote.received.currency
        ? transferLegs(current, instruction.from, instruction.to, principal, fee)
        : [
          ...transferLegs(current, instruction.from, `fx-${quote.sent.currency}`, principal, fee),
          ...transferLegs(current, `fx-${quote.received.currency}`, instruction.to, quote.received.minor),
        ]
      current = post(current, `${instruction.id} settled and reconciled in its currency ledgers.`, legs)
      next = replace(next, { ...payment, status: 'settled', reference: `F-${current.sequence}` })
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Settlement failed.'
      current = record(current, `${instruction.id} rejected. ${reason}`)
      next = replace(next, { ...payment, status: 'rejected', reason })
    }
  }
  return { world: current, rail: next }
}

export function reversePayment(world: FinancialWorld, rail: PaymentRail, id: string) {
  const payment = rail.payments.find((entry) => entry.instruction.id === id)
  if (!payment || payment.status !== 'settled') throw new Error('Only a settled payment can be reversed.')
  spendable(world, payment.instruction.to, payment.quote.received.minor)
  const reference = `F-${world.sequence + 1}`
  const journals = [...world.books.keys()].flatMap((ledger) => {
    const entry = book(world, ledger).entries.find(({ id }) => id === payment.reference)
    return entry ? [{ ledger, entry: reversal(entry, reference, world.tick) }] : []
  })
  return { world: record({ ...world, books: postTransaction(world.books, { reference, journals }) }, `Reversed ${id} using the original booked amounts.`),
    rail: replace(rail, { ...payment, status: 'reversed' }) }
}
