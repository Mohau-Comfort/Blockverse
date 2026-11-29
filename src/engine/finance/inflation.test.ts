import { expect, it } from 'vitest'
import { basketIndex, INDEX, inflationIndex, monthlyEquivalent, realReturnBps, realValue } from './inflation'

it('uses compound inflation, equivalent monthly rates, deflation and exact real returns', () => {
  expect(inflationIndex(1000, 24)).toBe(1_210_000_000n)
  expect(inflationIndex(-1000, 12)).toBe(900_000_000n)
  expect(monthlyEquivalent(0)).toBe(0n)
  expect(Number(monthlyEquivalent(1200)) / Number(INDEX)).toBeCloseTo(1.12 ** (1 / 12) - 1, 8)
  expect(realReturnBps(1000, 500)).toBe(476n)
  expect(realValue(110_000n, 1_100_000_000n)).toBe(100_000n)
  expect(() => inflationIndex(-10_000, 12)).toThrow()
  expect(() => realValue(100n, 0n)).toThrow()
})

it('weights household price components and preserves different exposure to electricity costs', () => {
  expect(basketIndex([{ name: 'food', weight: 50, annualRate: 1000 }, { name: 'power', weight: 50, annualRate: 2000 }], 12)).toBe(1_150_000_000n)
  expect(basketIndex([{ name: 'food', weight: 25, annualRate: 1000 }, { name: 'power', weight: 75, annualRate: 2000 }], 12)).toBe(1_175_000_000n)
  expect(() => basketIndex([{ name: 'power', weight: 0, annualRate: 0 }], 12)).toThrow()
})
