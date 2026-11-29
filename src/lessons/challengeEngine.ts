import { dijkstra } from '../engine/graph/dijkstra'
import { WeightedGraph } from '../engine/graph/graph'
import { runForkExercise, type ExperimentMiner } from '../engine/blockchain/security'
import { crisisDefault, crisisHealth, bankRun, createCrisis, crisisInterbankPayment, emergencyAdvance, insurancePayout, recapitalise } from '../engine/finance/crisis'
import { formatMoney } from '../engine/finance/money'
import { trialBalance } from '../engine/finance/accounting'
import { monthlyPayment } from '../engine/finance/credit'
import { inflationIndex, realValue } from '../engine/finance/inflation'
import { projectWealth } from '../engine/finance/savings'
import { inspectHospital } from '../engine/finance/procurement'
import { advanceEconomy, createEconomy, setFiscal } from '../engine/economics/world'
import type { WorldSimulationState } from '../engine/economics/types'
import { compareEnergy, compareTariff } from './exercises'
import { challengeById, challengePoints, validDecisions } from './challengeRegistry'
import type { ChallengeResult } from './types'

type Reading = readonly [string, string]
type SimulationReport = { readonly criteria: readonly boolean[]; readonly readings: readonly Reading[] }
const rand = (minor: bigint) => formatMoney(minor, 'ZAR')
const minor = (major: number) => BigInt(major) * 100n
const million = (major: number) => minor(major) * 1_000_000n

async function governor(rate: number): Promise<SimulationReport> {
  const { readings, metrics: m } = await compareEnergy(rate)
  return { readings, criteria: [m.inflation! <= m.baselineInflation!, m.unemployment! <= m.baselineUnemployment!, m.realOutput! >= m.baselineOutput! * .9] }
}

async function minister(tax: number, purchases: number, investment: number): Promise<SimulationReport> {
  let world: WorldSimulationState = setFiscal(createEconomy(), 'za', { taxBps: tax * 100, purchases, investment, transfers: 30 })
  for (let month = 0; month < 3; month++) world = await advanceEconomy(world)
  const za = world.countries.za
  const { debits, credits } = trialBalance(za.treasury)
  const snapshot = za.history.at(-1)!
  return {
    criteria: [debits === credits, snapshot.current.publicConsumption >= 100_000n && snapshot.current.publicInvestment >= 30_000n,
      snapshot.budgetBalance >= -1_000_000n],
    readings: [['Treasury journal', debits === credits ? 'Balanced' : 'Unbalanced'], ['Public services', rand(snapshot.current.publicConsumption)],
      ['Infrastructure', rand(snapshot.current.publicInvestment)], ['Budget balance', rand(snapshot.budgetBalance)], ['Outstanding debt', rand(snapshot.debt)]],
  }
}

function bankManager(insurance: number, equity: number, reserves: number): SimulationReport {
  let scenario = crisisDefault(bankRun(createCrisis()))
  const baseline = crisisHealth(scenario)
  if (insurance) scenario = insurancePayout(scenario, minor(insurance))
  if (equity) scenario = recapitalise(scenario, minor(equity))
  if (reserves) scenario = emergencyAdvance(scenario, minor(reserves))
  const after = crisisHealth(scenario)
  const settled = after.canSettleTest && crisisInterbankPayment(scenario).world.sequence > scenario.world.sequence
  return {
    criteria: [after.solvent, settled, scenario.paid === 1_000_000n],
    readings: [['Equity after default', rand(baseline.equity)], ['Final equity', rand(after.equity)], ['Reserve balance before test', rand(after.reserves)],
      ['Test payment', settled ? 'Settled' : 'Insufficient liquidity'], ['Insured claim paid', rand(scenario.paid)]],
  }
}

async function auditor(remainder: number, gap: number, finding: number): Promise<SimulationReport> {
  const audit = await inspectHospital()
  return { criteria: [audit.reconciled && million(remainder) === audit.unspent, million(gap) === audit.discrepancy,
    finding === 1 && audit.discrepancy > 0n && audit.originalsMatch && !audit.alteredMatches],
  readings: [['Unspent cash', rand(audit.unspent)], ['Delivery gap', rand(audit.discrepancy)], ['Original records', audit.originalsMatch ? 'Commitment verified' : 'Mismatch'],
    ['Altered invoice', audit.alteredMatches ? 'Accepted' : 'Commitment mismatch']] }
}

function supplyChain(supplier: number, ordered: number): SimulationReport {
  const vertexIds = ['local', 'regional', 'warehouse', 'rail', 'port', 'retailer']
  const legs = [
    ['local', 'warehouse', 6, 2], ['regional', 'port', 3, 3], ['warehouse', 'rail', 2, 1],
    ['rail', 'retailer', 2, 1], ['warehouse', 'port', 5, 2], ['port', 'retailer', 4, 2],
  ] as const
  const graph = new WeightedGraph({ directed: true, vertices: vertexIds.map((id) => ({ id, label: id, online: id !== 'rail' })),
    edges: legs.map(([from, to, cost, latency]) => ({
      id: from + '-' + to, from, to, enabled: true, weights: { latency, distance: 1, cost },
    })) })
  const route = dijkstra(graph, supplier === 1 ? 'local' : 'regional', 'retailer', 'cost')
  const days = route.pathEdges.reduce((sum, id) => sum + graph.edge(id).weights.latency, 0)
  const stock = supplier === 1 ? 28 : 40
  const fulfilled = route.total === null ? 0 : Math.min(ordered, stock)
  const total = (route.total ?? 0) * fulfilled
  return { criteria: [fulfilled >= 25, fulfilled > 0 && days <= 6, fulfilled > 0 && total <= 400],
    readings: [['Rail hub', 'Offline'], ['Supplier inventory before / after', stock + ' / ' + (stock - fulfilled)],
      ['Units delivered', String(fulfilled)], ['Route', route.path.join(' → ')], ['Ship time (days)', String(days)], ['Cost', String(total)]] }
}

async function engineer(reconnect: number, choosesWork: number, mine: ExperimentMiner): Promise<SimulationReport> {
  const verification = await runForkExercise(mine, reconnect === 1)
  return { criteria: [verification.sameTip, verification.valid && verification.greaterWork, choosesWork === 1],
    readings: verification.steps.map(({ label, result }) => [label, result]) }
}

function household(saving: number, term: number, rate: number): SimulationReport {
  const payment = monthlyPayment(1_200_000n, 1000, term)
  const remainder = minor(4000 - saving) - payment
  const contributions = remainder >= 0n ? minor(saving) : (payment < 400_000n ? 400_000n - payment : 0n)
  const beforeBill = projectWealth({ initial: 0n, contribution: contributions, annualRate: rate * 100, fee: 0, volatility: 0,
    seed: 42, years: 1, periods: 12, method: 'compound' }).at(-1)!.balance
  const afterBill = beforeBill >= 500_000n ? beforeBill - 500_000n : 0n
  const real = realValue(afterBill, inflationIndex(800, 12))
  return { criteria: [remainder >= 0n, beforeBill >= 500_000n, real >= 1_000_000n],
    readings: [['Monthly debt payment', rand(payment)], ['Budget remainder at requested savings', rand(remainder)], ['Feasible savings each month', rand(contributions)],
      ['Savings before emergency', rand(beforeBill)], ['Real savings after emergency', rand(real)]] }
}

async function negotiator(tariff: number): Promise<SimulationReport> {
  const result = await compareTariff(tariff, false)
  const m = result.metrics
  return { readings: result.readings, criteria: [m.delivered === 1 && m.quantity! >= 25, m.delivered === 1 && m.unitCost! < 4400, m.duty! >= 10_000] }
}

export async function runChallenge(id: string, decisions: readonly number[], mine: ExperimentMiner): Promise<{ result: ChallengeResult; readings: readonly Reading[] }> {
  const challenge = challengeById.get(id)
  if (!challenge || !validDecisions(challenge, decisions)) throw new Error('Enter a whole number within each decision’s limits.')
  const [a = 0, b = 0, c = 0] = decisions
  const reports: Record<string, () => SimulationReport | Promise<SimulationReport>> = {
    governor: () => governor(a), minister: () => minister(a, b, c), 'bank-manager': () => bankManager(a, b, c),
    auditor: () => auditor(a, b, c), 'supply-director': () => supplyChain(a, b), 'chain-engineer': () => engineer(a, b, mine),
    household: () => household(a, b, c), negotiator: () => negotiator(a),
  }
  const report = await reports[id]!()
  const met = challenge.objectives.filter((_, index) => report.criteria[index]).map(({ id }) => id)
  return { readings: report.readings, result: { challenge: id, score: challengePoints(challenge, met), met, decisions: [...decisions] } }
}
