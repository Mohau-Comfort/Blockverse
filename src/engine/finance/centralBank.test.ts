import { expect, it } from 'vitest'
import { balanceSheet } from './accounting'
import { book, createWorld, moneySupply, reconciles } from './banking'
import { activatePolicies, announcePolicy, remunerateReserves, reserveFacility, transmission } from './centralBank'

it('delays a policy rate and applies an explicit conditional transmission scenario', () => {
  const announced = announcePolicy(createWorld(), 'ZAR', 750, 6, -1)
  expect(transmission(activatePolicies({ ...announced, tick: 5 }), 'ZAR').effective).toBe(600)
  const applied = activatePolicies({ ...announced, tick: 6 })
  expect(transmission(applied, 'ZAR')).toMatchObject({ effective: 750, referenceLoan: 1150, savings: 530, inflationPressure: 150 })
  expect(activatePolicies(applied)).toBe(applied)
})

it('advances and extinguishes reserves with mirrored journals and preserves bank equity', () => {
  const world = createWorld()
  const advanced = reserveFacility(world, 'aster', 1000n, 'advance', true)
  expect(moneySupply(advanced, 'ZAR').base - moneySupply(world, 'ZAR').base).toBe(1000n)
  expect(balanceSheet(book(advanced, 'aster')).equity).toBe(balanceSheet(book(world, 'aster')).equity)
  const repaid = reserveFacility(advanced, 'aster', 1000n, 'repay')
  expect(moneySupply(repaid, 'ZAR')).toEqual(moneySupply(world, 'ZAR'))
  expect(reconciles(remunerateReserves(repaid))).toBe(true)
  expect(() => reserveFacility(repaid, 'aster', 1n, 'repay')).toThrow(/Insufficient/)
})
