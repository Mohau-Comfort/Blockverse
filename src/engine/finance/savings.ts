import { credit, debit } from './accounting'
import { accountCurrency, depositBalance, depositId, post, type FinancialWorld, type JournalLeg } from './banking'
import { transmission } from './centralBank'
import { assertAmount, basisPoints } from './money'

export interface Investment {
  readonly initial: bigint; readonly contribution: bigint; readonly annualRate: number; readonly fee: number;
  readonly volatility: number; readonly seed: number; readonly years: number; readonly periods: 1 | 4 | 12; readonly method: 'simple' | 'compound' | 'investment'
}

export function projectWealth(options: Investment) {
  const { initial, contribution, annualRate, fee, volatility, seed, years, periods, method } = options
  assertAmount(initial, true)
  assertAmount(contribution, true)
  if (![annualRate, fee, volatility, seed, years].every(Number.isSafeInteger) || annualRate < -8000 || annualRate > 12000
    || fee < 0 || fee > 2500 || volatility < 0 || volatility > 2000 || years < 1 || years > 50 || ![1, 4, 12].includes(periods)
    || (method !== 'investment' && annualRate < 0)) throw new Error('The projection parameters are outside the model bounds.')
  let random = seed >>> 0
  let balance = initial
  let invested = initial
  let feesPaid = 0n
  return Array.from({ length: years * periods }, (_, index) => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const shock = method === 'investment' ? random % (volatility * 2 + 1) - volatility : 0
    balance += contribution
    invested += contribution
    const interest = basisPoints(method === 'simple' ? invested : balance, annualRate + shock, periods)
    balance += interest
    const charge = method === 'investment' ? basisPoints(balance, fee, periods) : 0n
    feesPaid += charge
    balance -= charge
    assertAmount(balance, true)
    return { period: index + 1, balance, invested, interest, feesPaid, rate: annualRate + shock }
  })
}

export function accrueSavings(world: FinancialWorld): FinancialWorld {
  const legs: JournalLeg[] = []
  for (const account of world.accounts) {
    if (account.kind !== 'savings') continue
    const interest = basisPoints(depositBalance(world, account.id), transmission(world, accountCurrency(world, account.id)).savings, 12)
    if (interest) legs.push([account.bank, [debit('interest-expense', interest), credit(depositId(account.id), interest)]])
  }
  return legs.length ? post(world, 'Accrued monthly contractual savings interest.', legs) : world
}
