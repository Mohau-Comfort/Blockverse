import { balance, trialBalance } from '../engine/finance/accounting'
import { book, depositBalance, openAccount } from '../engine/finance/banking'
import { issueLoan } from '../engine/finance/credit'
import { inflationIndex, realValue } from '../engine/finance/inflation'
import { formatMoney, minorUnit } from '../engine/finance/money'
import { submitPayment } from '../engine/finance/payments'
import { projectWealth } from '../engine/finance/savings'
import { advanceSimulation, createSimulation } from '../engine/finance/simulation'
import { dijkstra } from '../engine/graph/dijkstra'
import { WeightedGraph } from '../engine/graph/graph'
import { dispatchTrade, quoteTrade } from '../engine/economics/trade'
import { addShock, advanceEconomy, createEconomy, setMonetary, setTariff } from '../engine/economics/world'
import type { ExerciseResult } from './exerciseResult'

const zar = (amount: bigint) => formatMoney(amount, 'ZAR')
const pct = (bps: number) => (bps / 100).toFixed(2) + '%'
const value = (rand: number) => {
  if (!Number.isSafeInteger(rand) || rand < 1 || rand > 100_000) throw new Error('Enter a whole rand amount between 1 and 100,000.')
  return BigInt(rand) * minorUnit('ZAR')
}

export function remit(rand: number): ExerciseResult {
  const initial = createSimulation()
  const balanceBefore = depositBalance(initial.world, 'aki')
  const instruction = { id: 'academy-remittance', from: 'naledi', to: 'aki', amount: value(rand), metric: 'latency' as const, blocked: false }
  const issued = submitPayment(initial.world, initial.rail, instruction)
  const settled = issued.payment.status === 'pending'
    ? advanceSimulation({ ...initial, world: issued.world, rail: issued.rail }, issued.payment.quote.days)
    : { ...initial, world: issued.world, rail: issued.rail }
  const payment = settled.rail.payments[0]!
  const credited = depositBalance(settled.world, 'aki') - balanceBefore
  return {
    completed: payment.status === 'settled' && credited === payment.quote.received.minor && credited > 0n,
    readings: [['Principal', zar(instruction.amount)], ['Route fee', zar(payment.quote.fee.minor)],
      ['Quoted delivery', formatMoney(payment.quote.received.minor, 'JPY')], ['Credited', formatMoney(credited, 'JPY')],
      ['Virtual days', String(settled.world.tick)], ['Status', payment.status]],
    events: settled.world.events.map(({ text }) => text),
    explanation: payment.status === 'settled' ? 'The correspondent rail applied the quoted exchange rate and spread, then posted matching settlement journals. The recipient credit is measured from the account balance.' : payment.reason ?? 'The ledger did not confirm the payment.',
    metrics: { credited: Number(credited), days: settled.world.tick },
  }
}

export function createLoan(rand: number): ExerciseResult {
  const { world } = createSimulation()
  const account = 'academy-naledi'
  const empty = openAccount(world, { id: account, owner: 'naledi', bank: 'aster', kind: 'current' })
  const amount = value(rand)
  const funded = issueLoan(empty, account, 'personal', amount, 12, false)
  const initialDeposit = depositBalance(empty, account)
  const newDeposit = depositBalance(funded, account)
  const loans = balance(book(funded, 'aster'), 'loans') - balance(book(empty, 'aster'), 'loans')
  const check = trialBalance(book(funded, 'aster'))
  const posting = book(funded, 'aster').entries.at(-1)
  return {
    completed: loans === amount && newDeposit - initialDeposit === amount && check.debits === check.credits,
    readings: [['New account', account], ['Opening deposit', zar(initialDeposit)], ['New deposit', zar(newDeposit)],
      ['Increase in loan assets', zar(loans)], ['Journal check', check.debits === check.credits ? 'Balanced' : 'Out of balance']],
    events: posting?.postings.map(({ account, amount, side }) => side + ' ' + account + ' ' + zar(amount)) ?? [],
    explanation: 'The asset and the bank’s obligation to Naledi increased together. The loan passed the engine’s affordability, liquidity and capital checks.',
    metrics: { deposits: Number(newDeposit), loans: Number(loans) },
  }
}

export function compareSavings(inflation: number): ExerciseResult {
  if (!Number.isInteger(inflation) || inflation < 0 || inflation > 30) throw new Error('Use a whole annual inflation rate between 0% and 30%.')
  const inputs = { initial: 100_000n, contribution: 0n, annualRate: 1000, fee: 0, volatility: 0, seed: 42, years: 2, periods: 1 as const }
  const simple = projectWealth({ ...inputs, method: 'simple' }).at(-1)!.balance
  const nominal = projectWealth({ ...inputs, method: 'compound' }).at(-1)!.balance
  const baseline = realValue(nominal, inflationIndex(0, 24))
  const higher = realValue(nominal, inflationIndex(inflation * 100, 24))
  return {
    completed: nominal > simple && higher < baseline,
    readings: [['Simple-interest balance', zar(simple)], ['Compound-interest balance', zar(nominal)],
      ['Real value without inflation', zar(baseline)], ['Real value at ' + inflation + '% annual inflation', zar(higher)]],
    events: ['Both projections use the same opening balance, return and two-year term.'],
    explanation: higher < baseline ? 'Compounding grows the balance, while higher prices reduce what it can buy. Only the inflation index varies between the real-value estimates.' : 'Both price indices are identical. Try positive inflation to compare purchasing power.',
    metrics: { nominal: Number(nominal), real: Number(higher) },
  }
}

export function compareRoutes(outage: string): ExerciseResult {
  const graph = new WeightedGraph({ directed: true,
    vertices: ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id, online: true })),
    edges: [['A', 'B', 2], ['B', 'D', 2], ['A', 'C', 3], ['C', 'D', 3]].map(([from, to, cost]) => ({
      id: String(from) + String(to), from: String(from), to: String(to), enabled: true, weights: { latency: Number(cost), distance: 1, cost: Number(cost) },
    })),
  })
  const before = dijkstra(graph, 'A', 'D', 'cost')
  graph.updateVertex(outage, { online: false })
  const after = dijkstra(graph, 'A', 'D', 'cost')
  return {
    completed: before.path.includes(outage) && !after.path.includes(outage) && after.total !== null && before.total !== after.total,
    readings: [['Original route', before.path.join(' → ')], ['Original cost', String(before.total)],
      ['Route with ' + outage + ' offline', after.path.join(' → ') || 'Unreachable'], ['New cost', String(after.total ?? 'Unreachable')]],
    events: after.steps.map((event) => event.kind + ('vertex' in event ? ' · ' + event.vertex : '')),
    explanation: after.total !== before.total ? 'The algorithm excluded offline vertices and found the cheapest remaining route.' : 'The disabled node was not part of the cheapest route. Try disabling B to force a reroute.',
    metrics: { before: before.total ?? -1, after: after.total ?? -1 },
  }
}

export async function compareEnergy(annualRate: number, country: 'za' | 'jp' = 'za'): Promise<ExerciseResult> {
  if (!Number.isInteger(annualRate) || annualRate < 0 || annualRate > 30) throw new Error('Use a whole policy rate between 0% and 30%.')
  const opening = dispatchTrade(createEconomy(), 'au', country, 'coal', 30)
  let baseline = opening
  let shock = addShock(opening, country, 'power', 'supplyBps', -8000, 3)
  let policy = setMonetary(shock, country, opening.countries[country].fxMode, annualRate * 100, 60, 0, 0)
  for (let month = 0; month < 3; month++) {
    ;[baseline, shock, policy] = await Promise.all([baseline, shock, policy].map(advanceEconomy)) as [typeof baseline, typeof shock, typeof policy]
  }
  const economies = [baseline, shock, policy].map((state) => state.countries[country])
  const reports = economies.map((economy) => economy.history.at(-1)!)
  const electricity = economies.map(({ markets }) => markets.power.produced)
  const [basePower, shockedPower] = electricity as [number, number, number]
  const report = (values: readonly (string | number)[]) => values.join(' / ')
  return {
    completed: country === 'za' && basePower > shockedPower && annualRate !== 6 && reports.every((snapshot) => snapshot.month === 3),
    readings: [['Country', opening.countries[country].country.name], ['Cases', 'Baseline / Shock / Shock + policy'],
      ['Electricity produced', report(electricity)], ['Real GDP', report(reports.map(({ real }) => zar(real)))],
      ['Monthly CPI change', report(reports.map(({ inflationBps }) => pct(inflationBps)))],
      ['Unemployment', report(reports.map(({ unemploymentBps }) => pct(unemploymentBps)))],
      ['Booked coal shipment', report([baseline, shock, policy].map(({ shipments }) => shipments[0]?.status ?? 'Unavailable'))]],
    events: [...policy.events.map(({ message }) => message),
      ...policy.finance.world.events.filter(({ text }) => text.includes('toy pass-through')).map(({ text }) => text)],
    explanation: 'The scenario changed electricity capacity directly. The rate change affects model demand after two months. Each branch starts from the same accounts and booked coal shipment. An unchanged shipment reflects those booking rules.'
      + (country !== 'za' ? ' Choose South Africa to verify this lesson’s objective.' : ''),
    metrics: { basePower, shockedPower, unemployment: reports[2]!.unemploymentBps, baselineUnemployment: reports[1]!.unemploymentBps,
      inflation: reports[2]!.inflationBps, baselineInflation: reports[1]!.inflationBps, realOutput: Number(reports[2]!.real), baselineOutput: Number(reports[1]!.real) },
  }
}

export async function compareTariff(rate: number, compareHigher = true): Promise<ExerciseResult> {
  if (!Number.isInteger(rate) || rate < (compareHigher ? 6 : 0) || rate > 100) {
    throw new Error(compareHigher ? 'Choose a whole tariff above the 5% baseline and at most 100%.' : 'Choose a whole tariff from 0% to 100%.')
  }
  const opening = createEconomy()
  const low = quoteTrade(opening, 'za', 'jp', 'platinum', 30)
  const changed = setTariff(opening, { exporter: 'za', importer: 'jp', product: 'platinum', rateBps: rate * 100, fixed: 0n, quota: 1000, passThroughBps: 6500 })
  let state = dispatchTrade(changed, 'za', 'jp', 'platinum', 30)
  const arrival = state.shipments[0]!.arrives
  while (state.month < arrival) state = await advanceEconomy(state)
  const { trade, status } = state.shipments[0]!
  const exportValue = state.countries.za.history.at(-1)?.current.exports
  const importValue = state.countries.jp.history.at(-1)?.current.imports
  return {
    completed: status === 'delivered' && exportValue === importValue && exportValue === trade.value && trade.duty > 0n,
    readings: [['Quoted units at 5% / ' + rate + '%', low.quantity + ' / ' + trade.quantity],
      ['Landed cost per unit at 5% / ' + rate + '%', zar(low.landed / BigInt(low.quantity)) + ' / ' + zar(trade.landed / BigInt(trade.quantity))],
      ['Customs duty', zar(trade.duty)], ['Exporter invoice', zar(trade.value)],
      ['Freight and insurance', zar(trade.shipping + trade.insurance)], ['Route', trade.route.countries.join(' → ')],
      ['Shipment', status], ['Matched trade', zar(exportValue ?? 0n) + ' / ' + zar(importValue ?? 0n)]],
    events: state.events.map(({ message }) => message),
    explanation: 'A higher duty can raise per-unit costs and decrease quantity. Shipment settlement and the quantity response follow the model’s pass-through, elasticity and payment assumptions.',
    metrics: { quantity: trade.quantity, costs: Number(trade.landed), unitCost: Number(trade.landed / BigInt(trade.quantity)),
      delivered: status === 'delivered' ? 1 : 0, duty: Number(state.countries.jp.history.at(-1)?.tariffRevenue ?? 0n) },
  }
}
