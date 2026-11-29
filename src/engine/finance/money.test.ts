import { expect, it } from 'vitest'
import { basisPoints, divideRounded, formatMoney, parseMoney } from './money'

it('parses six currencies exactly and respects yen precision', () => {
  for (const currency of ['ZAR', 'USD', 'EUR', 'GBP', 'CNY'] as const) {
    expect(parseMoney('12.34', currency)).toEqual({ currency, minor: 1234n })
  }
  expect(parseMoney('1800', 'JPY').minor).toBe(1800n)
  expect(formatMoney(-23n, 'ZAR')).toBe('ZAR −0.23')
  expect(() => parseMoney('1.2', 'JPY')).toThrow(/decimal/)
  expect(() => parseMoney('0.001', 'USD')).toThrow()
  expect(() => parseMoney('1e4', 'EUR')).toThrow()
})

it('rounds interest, FX and tax ratios without floats', () => {
  expect(divideRounded(15n, 10n)).toBe(2n)
  expect(divideRounded(-15n, 10n)).toBe(-2n)
  expect(divideRounded(14n, 10n)).toBe(1n)
  expect(basisPoints(100000n, 600, 12)).toBe(500n)
  expect(() => divideRounded(1n, 0n)).toThrow()
})
