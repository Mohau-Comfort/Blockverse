import { announcePolicy } from '../engine/finance/centralBank'
import { issueLoan, loanSchedule } from '../engine/finance/credit'
import { blockBalance, createBlockExchange, settleBlockInstruction } from '../engine/finance/digitalRails'
import { formatMoney } from '../engine/finance/money'
import { inspectHospital } from '../engine/finance/procurement'
import { projectWealth } from '../engine/finance/savings'
import { advanceSimulation, createSimulation } from '../engine/finance/simulation'
import { compareEnergy, compareTariff, remit } from './exercises'
import { runChallenge } from './challengeEngine'
import type { ExperimentMiner } from '../engine/blockchain/security'
import type { ScenarioPreset } from './types'

export interface ComparisonPreset extends ScenarioPreset {
  readonly field: string
  readonly choices: readonly { readonly value: number; readonly label: string }[]
}
const choice = (value: number, label: string) => ({ value, label })
export const comparisons: readonly ComparisonPreset[] = [
  { id: 'rates', title: 'Lower and higher policy rates', exercise: 'economy', seed: 42, field: 'Annual policy rate',
    choices: [choice(4, '4%'), choice(6, '6%'), choice(10, '10%'), choice(15, '15%')],
    assumptions: 'Both cases use the same electricity shock and booked shipment. Only the announced policy rate changes. Pass-through starts after two months.' },
  { id: 'tariffs', title: 'Lower and higher import duties', exercise: 'trade', seed: 42, field: 'Importer tariff',
    choices: [choice(0, '0%'), choice(5, '5%'), choice(15, '15%'), choice(40, '40%')],
    assumptions: 'Request 30 units in both cases. The same pass-through, payment and demand rules apply.' },
  { id: 'spending', title: 'Government spending priorities', exercise: 'economy', seed: 42, field: 'Public spending mix',
    choices: [choice(0, 'More public services'), choice(1, 'More infrastructure')],
    assumptions: 'Hold the tax proxy and social transfers fixed. Shift the mix of service and infrastructure orders. Delivery depends on output available at the close.' },
  { id: 'routes', title: 'Routes after a supply disruption', exercise: 'trade', seed: 42, field: 'Supplier and route',
    choices: [choice(1, 'Local supplier'), choice(2, 'Regional supplier')],
    assumptions: 'The same rail hub is offline and the order is for 25 units. Costs and delivery times come from the available routes.' },
  { id: 'settlement', title: 'Correspondent and BLOCK settlement', exercise: 'money', seed: 42, field: 'Settlement rail',
    choices: [choice(0, 'Correspondent bank'), choice(1, 'Fictional BLOCK')],
    assumptions: 'Use the same opening ZAR books and a R100 principal at the fixed toy BLOCK quote. The recipient receives different units. The BLOCK path uses the funded counter and stops at token confirmation, before off-ramp conversion. Compare timing and fees only under these model conventions.' },
  { id: 'audit', title: 'Conventional and cryptographic audit controls', exercise: 'audit', seed: 42, field: 'Extra record control',
    choices: [choice(0, 'Journal reconciliation'), choice(1, 'Journal and independent commitment')],
    assumptions: 'Both branches examine the same original invoices and edited record. Only the extra integrity check changes. Receipt of equipment needs external evidence.' },
  { id: 'wealth', title: 'Saving and investing', exercise: 'wealth', seed: 42, field: 'Return model',
    choices: [choice(0, 'Contractual savings'), choice(1, 'Variable investment')],
    assumptions: 'The same R10,000 starts both five-year cases. This seed gives the variable return path a reproducible history. Investment adds fees and variability under the stated rates.' },
  { id: 'borrowing', title: 'Fixed and variable loan rates', exercise: 'banking', seed: 42, field: 'Loan structure',
    choices: [choice(0, 'Fixed'), choice(1, 'Variable')],
    assumptions: 'Both loans start with R12,000 principal and twelve months remaining. A single policy increase activates before the first repayment. Later rate changes are outside the scenario.' },
]

const zar = (amount: bigint) => formatMoney(amount, 'ZAR')
type Readings = readonly (readonly [string, string])[]
const select = (readings: Readings, labels: readonly string[]) => readings.filter(([label]) => labels.includes(label))

export async function comparisonCase(preset: ComparisonPreset, value: number, mine: ExperimentMiner): Promise<Readings> {
  if (!preset.choices.some((option) => option.value === value)) throw new Error('Choose a listed scenario variable.')
  switch (preset.id) {
    case 'rates': {
      const { metrics } = await compareEnergy(value)
      return [['Real GDP', zar(BigInt(metrics.realOutput!))], ['Monthly CPI change', (metrics.inflation! / 100).toFixed(2) + '%'],
        ['Unemployment', (metrics.unemployment! / 100).toFixed(2) + '%'], ['Electricity units', String(metrics.shockedPower)]]
    }
    case 'tariffs': {
      const { metrics } = await compareTariff(value, false)
      return [['Units delivered', String(metrics.quantity)], ['Landed cost per unit', zar(BigInt(metrics.unitCost!))],
        ['Customs duties', zar(BigInt(metrics.duty!))], ['Payment', metrics.delivered ? 'Settled' : 'Pending']]
    }
    case 'spending': {
      const { readings } = await runChallenge('minister', value ? [20, 25, 90] : [20, 90, 25], mine)
      return select(readings, ['Public services', 'Infrastructure', 'Budget balance', 'Outstanding debt'])
    }
    case 'routes': {
      const { readings } = await runChallenge('supply-director', [value, 25], mine)
      return select(readings, ['Route', 'Ship time (days)', 'Cost', 'Units delivered'])
    }
    case 'settlement': {
      if (!value) {
        const { readings } = remit(100)
        const values = new Map(readings)
        return [['Receiving unit', 'JPY bank deposit'], ['Credited', values.get('Credited')!], ['Fee', values.get('Route fee')!],
          ['Settlement milestone', values.get('Virtual days') + ' virtual days to bank settlement']]
      }
      const finance = createSimulation(preset.seed)
      const opening = await createBlockExchange()
      const bought = await settleBlockInstruction(finance.world, opening, { kind: 'buy', account: 'naledi', amount: 500n }, mine)
      const transfer = await settleBlockInstruction(bought.world, bought.exchange, { kind: 'direct', from: 'naledi', to: 'aki', amount: 500n }, mine)
      return [['Receiving unit', 'BLOCK base units'], ['Credited', String(blockBalance(transfer.exchange, 'aki') - blockBalance(opening, 'aki')) + ' base units'],
        ['Fee', String((bought.exchange.last?.fee ?? 0n) + (transfer.exchange.last?.fee ?? 0n)) + ' BLOCK base units across two instructions'],
        ['Settlement milestone', 'One model confirmation of the transfer']]
    }
    case 'audit': {
      const report = await inspectHospital()
      return [['Opening ledger reconciles', report.reconciled ? 'Yes' : 'No'], ['Changed invoice caught by reconciliation', report.invoiceMismatch ? 'Yes' : 'No'],
        ['Changed invoice checked against independent commitment', value ? report.alteredMatches ? 'Matched' : 'Mismatch detected' : 'Control absent'],
        ['Unverified delivery', zar(report.discrepancy)]]
    }
    case 'wealth': {
      const projected = projectWealth({ initial: 1_000_000n, contribution: 0n, annualRate: value ? 1000 : 600, fee: value ? 100 : 0,
        volatility: value ? 1200 : 0, seed: preset.seed, years: 5, periods: 12, method: value ? 'investment' : 'compound' })
      const last = projected.at(-1)!
      return [['Final nominal balance', zar(last.balance)], ['Fees paid', zar(last.feesPaid)],
        ['Lowest periodic rate (bps annualised)', String(Math.min(...projected.map(({ rate }) => rate)))]]
    }
    case 'borrowing': {
      const initial = createSimulation(preset.seed)
      const issued = issueLoan(initial.world, 'naledi', 'personal', 1_200_000n, 12, value === 1)
      const shocked = advanceSimulation({ ...initial, world: announcePolicy(issued, 'ZAR', 1000, 2, 1) }, 2)
      const rows = loanSchedule(shocked.world, shocked.world.loans[0]!)
      return [['First payment after policy change', zar(rows[0]!.payment)], ['Remaining interest if rate holds', zar(rows.reduce((total, row) => total + row.interest, 0n))]]
    }
    default: throw new Error('Unknown comparison scenario.')
  }
}
