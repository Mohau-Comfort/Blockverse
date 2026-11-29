import { expect, it } from 'vitest'
import { createWorld, depositBalance, moneySupply, reconciles } from './banking'
import { bondTrade } from './centralBank'
import { assessFlat, assessIncome, assessVat, toyTax } from './tax'
import { collectTax, issueBond, payBond, spendTreasury, treasuryBudget } from './treasury'

it('applies progressive rates only to slices, with separate rebates, VAT, corporate and disposal examples', () => {
  const before = assessIncome(toyTax, 10_000_000n, 0n)
  const after = assessIncome(toyTax, 10_000_100n, 0n)
  expect(before.due).toBe(800_000n)
  expect(after.due - before.due).toBe(20n)
  expect(after.marginal).toBe(2000)
  expect(after.effectiveBps).toBe(800n)
  expect(assessVat(toyTax, 100_000n, 40_000n)).toEqual({ output: 12_000n, input: 4800n, net: 7200n })
  expect(assessFlat(toyTax, 1000n, 'corporate').due).toBe(250n)
  expect(assessFlat(toyTax, 1000n, 'interest').due).toBe(150n)
  expect(assessFlat(toyTax, 5000n, 'crypto-acquisition').due).toBe(0n)
  expect(assessFlat(toyTax, 5000n, 'crypto-disposal', 1000n)).toMatchObject({ realised: 4000n, taxable: 1600n, due: 320n })
})

it('posts public spending, receipts, bond issuance, QE/QT, coupon and debt repayment across mirrored books', () => {
  const world = createWorld()
  const collected = collectTax(world, 'naledi', 1000n)
  const spent = spendTreasury(collected, 'horizon', 'healthcare', 400n)
  expect(depositBalance(spent, 'horizon') - depositBalance(world, 'horizon')).toBe(400n)
  expect(treasuryBudget(spent)).toMatchObject({ cash: 600n, profit: 600n, debt: 0n })
  const issued = issueBond(spent, 'aster', 2000n)
  const qe = bondTrade(issued, 'aster', 1000n, 'purchase')
  expect(moneySupply(qe, 'ZAR').base - moneySupply(issued, 'ZAR').base).toBe(1000n)
  expect(treasuryBudget(qe).debt).toBe(2000n)
  const qt = bondTrade(qe, 'aster', 500n, 'sale')
  const coupon = payBond(qt, 'central-ZAR', 100n, 'coupon')
  const repaid = payBond(coupon, 'aster', 1500n, 'principal')
  expect(treasuryBudget(repaid)).toMatchObject({ debt: 500n, cash: 1000n, bondInterest: 100n })
  expect(reconciles(repaid)).toBe(true)
  expect(() => spendTreasury(repaid, 'naledi', 'education', 1001n)).toThrow(/Insufficient/)
})
