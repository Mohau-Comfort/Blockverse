import { expect, it } from 'vitest'
import { balance } from './accounting'
import { book, createWorld, depositBalance, moneySupply, reconciles } from './banking'
import { amortise, bankIndicators, defaultLoan, issueLoan, repayLoan, settleDueLoans } from './credit'
import { accrueSavings, projectWealth } from './savings'

it('amortises zero interest and reconciles rounded, interest-bearing final instalments', () => {
  expect(amortise(100n, 0, 3).map(({ payment }) => payment)).toEqual([34n, 34n, 32n])
  const schedule = amortise(100_000n, 1200, 12)
  expect(schedule[0]?.interest).toBe(1_000n)
  expect(schedule.at(-1)?.remaining).toBe(0n)
  expect(schedule.reduce((sum, item) => sum + item.principal, 0n)).toBe(100_000n)
  const long = amortise(100_000n, 1200, 24)
  expect(long[0]!.payment).toBeLessThan(schedule[0]!.payment)
  expect(long.reduce((sum, row) => sum + row.interest, 0n)).toBeGreaterThan(schedule.reduce((sum, row) => sum + row.interest, 0n))
})

it('creates an equal loan asset and deposit and records scheduled interest, extra principal and losses', () => {
  const start = createWorld()
  const issued = issueLoan(start, 'naledi', 'personal', 1_000_000n, 12, false, 1200)
  const id = issued.loans[0]!.id
  expect(depositBalance(issued, 'naledi') - depositBalance(start, 'naledi')).toBe(1_000_000n)
  expect(moneySupply(issued, 'ZAR').broad - moneySupply(start, 'ZAR').broad).toBe(1_000_000n)
  const extra = repayLoan(issued, id, 100_000n)
  expect(balance(book(extra, 'aster'), 'loans')).toBe(900_000n)
  const scheduled = settleDueLoans({ ...extra, tick: 30 })
  expect(balance(book(scheduled, 'aster'), 'interest-income')).toBe(9_000n)
  expect(settleDueLoans(scheduled)).toBe(scheduled)
  const equ = bankIndicators(scheduled, 'aster').equity
  const loss = defaultLoan(scheduled, id)
  expect(bankIndicators(loss, 'aster').equity).toBe(equ - scheduled.loans[0]!.principal)
  expect(reconciles(loss)).toBe(true)
  expect(() => issueLoan(start, 'naledi', 'personal', 50_000_000n, 1, false)).toThrow(/affordability/)
})

it('credits savings interest and separates steady compounding from reproducible investment losses', () => {
  expect(depositBalance(accrueSavings(createWorld()), 'naledi-save')).toBe(1_003_167n)
  const scenario = { initial: 10_000n, contribution: 0n, annualRate: 1000, fee: 0, volatility: 0, seed: 42, years: 2, periods: 1 } as const
  expect(projectWealth({ ...scenario, method: 'compound' }).at(-1)?.balance).toBe(12_100n)
  expect(projectWealth({ ...scenario, method: 'simple' }).at(-1)?.balance).toBe(12_000n)
  const volatile = { ...scenario, method: 'investment', annualRate: -1000, volatility: 200 } as const
  expect(projectWealth(volatile)).toEqual(projectWealth(volatile))
  expect(projectWealth(volatile).at(-1)!.balance).toBeLessThan(10_000n)
})
