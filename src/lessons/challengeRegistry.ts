import type { Achievement, Challenge, ChallengeObjective } from './types'

export interface RoleField { readonly id: string; readonly label: string; readonly minimum: number; readonly maximum: number; readonly initial: number }
export interface RoleChallenge extends Challenge { readonly fields: readonly RoleField[]; readonly introduction: string }

const field = (id: string, label: string, minimum: number, maximum: number, initial: number): RoleField => ({ id, label, minimum, maximum, initial })
const objectives = (...pairs: readonly (readonly [string, number])[]): ChallengeObjective[] =>
  pairs.map(([description, points], index) => ({ id: 'goal-' + (index + 1), description, points }))

export const challenges: readonly RoleChallenge[] = [
  {
    id: 'governor', title: 'Central Bank Governor', scenario: 'energy-and-output',
    introduction: 'Choose a policy response after a South African electricity supply disruption. Compare the result with the same shock at the opening policy rate.',
    constraints: [{ description: 'Three months. Rates take effect after two months. Electricity capacity is held to the same shock in both policy cases.' }],
    fields: [field('rate', 'Annual policy rate (%)', 0, 30, 8)],
    objectives: objectives(['Keep the monthly CPI increase at or below the shock-only case', 30],
      ['Keep unemployment at or below the shock-only case', 35], ['Preserve at least 90% of the shock-only real output', 35]),
  },
  {
    id: 'minister', title: 'Minister of Finance', scenario: 'energy-and-output',
    introduction: 'Choose taxes, public services and infrastructure investment for an isolated South African treasury.',
    constraints: [{ description: 'Three months. Spending can only buy available services and components. The treasury sells bonds at par when cash is short.' }],
    fields: [field('tax', 'Tax proxy (%)', 0, 60, 20), field('services', 'Monthly service orders (units)', 0, 150, 70),
      field('investment', 'Monthly infrastructure orders (units)', 0, 100, 30)],
    objectives: objectives(['Reconcile the treasury journal', 30], ['Purchase at least ZAR 1,000 of services and ZAR 300 of infrastructure in month three', 40],
      ['Keep month-three budget deficit under ZAR 10,000 or achieve a surplus', 30]),
  },
  {
    id: 'bank-manager', title: 'Commercial Bank Manager', scenario: 'loan-created-deposits',
    introduction: 'Respond after withdrawals drain liquidity and a loan defaults. Insurance is paid before any recapitalisation.',
    constraints: [{ description: 'The fictional insurer covers up to the eligible outstanding deposit and a maximum of ZAR 50,000. Rescue capital and reserve loans are bounded below.' }],
    fields: [field('insurance', 'Insurance paid (whole ZAR)', 0, 10_000, 10_000),
      field('equity', 'New equity (whole ZAR)', 0, 700_000, 600_000), field('reserves', 'Emergency reserve advance (whole ZAR)', 0, 200_000, 100_000)],
    objectives: objectives(['Restore nonnegative bank equity', 40], ['Hold enough reserves to settle the test payment', 35],
      ['Pay the outstanding eligible insured claim in this scenario', 25]),
  },
  {
    id: 'auditor', title: 'Independent Auditor', scenario: 'audit-evidence',
    introduction: 'Reconcile the hospital’s remaining cash and independently verified deliveries. A second audit checks a saved record commitment.',
    constraints: [{ description: 'Record a finding about the equipment discrepancy. Use the hospital records in the lesson as evidence.' }],
    fields: [field('remainder', 'Unspent budget (million ZAR)', 0, 100, 20), field('gap', 'Unverified equipment (million ZAR)', 0, 100, 5),
      field('finding', 'Recommend an investigation (1 = yes, 0 = no)', 0, 1, 1)],
    objectives: objectives(['Reconcile the project cash exactly', 30], ['Identify the independent delivery shortfall exactly', 35],
      ['Recommend inquiry when the books and record commitments support that finding', 35]),
  },
  {
    id: 'supply-director', title: 'Supply Chain Director', scenario: 'landed-cost',
    introduction: 'A rail hub is disrupted. Choose a supplier contract and how much inventory to deliver to a retailer.',
    constraints: [{ description: 'Up to 40 units. The local supplier has 28 units, and the regional supplier has 40. The retailer needs 25 units.' }],
    fields: [field('supplier', 'Supplier (1 = local, 2 = regional)', 1, 2, 1), field('units', 'Order quantity', 1, 40, 25)],
    objectives: objectives(['Deliver at least 25 units', 40], ['Arrive within six model days', 30], ['Spend at most 400 model cost units', 30]),
  },
  {
    id: 'chain-engineer', title: 'Blockchain Engineer', scenario: 'signed-and-verified',
    introduction: 'Independent replicas mine while partitioned. Decide whether they reconnect and which branch the consensus rules should accept.',
    constraints: [{ description: 'Both replicas independently validate the candidate histories. Difficulty is capped at 2 for the scenario.' }],
    fields: [field('reconnect', 'Reconnect replicas (1 = yes, 0 = no)', 0, 1, 1),
      field('work', 'Prefer greater verified work (1 = yes, 0 = no)', 0, 1, 1)],
    objectives: objectives(['Reach the same tip on both replicas', 40], ['Produce a valid winning chain', 30],
      ['Explain fork choice using cumulative verified work', 30]),
  },
  {
    id: 'household', title: 'Financially Independent Citizen', scenario: 'real-wealth',
    introduction: 'Save over a fictional year with monthly income and expenses, an outstanding loan and a surprise bill.',
    constraints: [{ description: 'R12,000 monthly income after tax, R8,000 essential monthly expenses, R12,000 loan at 10%, 8% annual inflation and a R5,000 emergency bill.' }],
    fields: [field('saving', 'Monthly saving (whole ZAR)', 0, 5_000, 2_000),
      field('term', 'Loan term (months)', 6, 36, 12), field('rate', 'Savings return (%)', 0, 15, 8)],
    objectives: objectives(['Keep the monthly budget nonnegative', 35], ['Fund the emergency without new borrowing', 35],
      ['Finish with at least ZAR 10,000 in real savings after the emergency', 30]),
  },
  {
    id: 'negotiator', title: 'International Trade Negotiator', scenario: 'landed-cost',
    introduction: 'Choose a tariff for a fictional South Africa–Japan platinum shipment. Compare coverage, price and public revenue.',
    constraints: [{ description: 'Request 30 units under fixed freight, insurance and pass-through assumptions. A shipment must settle before it counts.' }],
    fields: [field('tariff', 'Importer tariff (%)', 0, 100, 12)],
    objectives: objectives(['Receive at least 25 units', 35], ['Keep the landed cost per unit below ZAR 44', 35],
      ['Collect at least ZAR 100 in booked customs revenue', 30]),
  },
]

export const challengeById = new Map(challenges.map((challenge) => [challenge.id, challenge]))
export const achievements: readonly Achievement[] = [
  { id: 'first-transaction', title: 'First Transaction', lessons: ['cash-and-deposits'] },
  { id: 'compound-interest', title: 'Master of Compound Interest', lessons: ['real-wealth'] },
  { id: 'monetary-policy', title: 'Monetary Policy Analyst', lessons: ['loan-created-deposits', 'energy-and-output'] },
  { id: 'blockchain-investigator', title: 'Blockchain Investigator', lessons: ['signed-and-verified'] },
  { id: 'trade-strategist', title: 'Global Trade Strategist', lessons: ['landed-cost'] },
  { id: 'financial-auditor', title: 'Financial Auditor', lessons: ['audit-evidence'] },
  { id: 'algorithm-engineer', title: 'Algorithm Engineer', lessons: ['reroute-a-network'] },
  { id: 'academy-foundations', title: 'Academy Foundations', lessons: ['cash-and-deposits', 'real-wealth', 'loan-created-deposits', 'signed-and-verified',
    'energy-and-output', 'landed-cost', 'audit-evidence', 'reroute-a-network'] },
]

export function challengePoints(challenge: Challenge, met: readonly string[]) {
  return challenge.objectives.reduce((sum, objective) => sum + (met.includes(objective.id) ? objective.points : 0), 0)
}

export function validDecisions(challenge: RoleChallenge, values: readonly unknown[]): values is readonly number[] {
  return values.length === challenge.fields.length && challenge.fields.every(({ minimum, maximum }, index) => {
    const amount = values[index]
    return typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= minimum && amount <= maximum
  })
}

export function earnedAchievements(completed: readonly string[]) {
  return achievements.filter((award) => award.lessons.every((id) => completed.includes(id))).map(({ id }) => id)
}
