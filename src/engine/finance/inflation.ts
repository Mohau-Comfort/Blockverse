import { assertAmount, BPS, divideRounded } from './money'

export const INDEX = 1_000_000_000n

function rateFactor(annual: number): bigint {
  if (!Number.isInteger(annual) || annual <= -10_000 || annual > 30_000) throw new Error('A price or return rate must be above −100% and at most 300%.')
  return divideRounded((BPS + BigInt(annual)) * INDEX, BPS)
}

export function monthlyEquivalent(annual: number): bigint {
  const factor = rateFactor(annual)
  const target = factor * INDEX ** 11n
  let low = 0n
  let high = (factor > INDEX ? factor : INDEX) + 1n
  while (high - low > 1n) {
    const middle = (low + high) / 2n
    if (middle ** 12n > target) high = middle
    else low = middle
  }
  // Round the root using its midpoint, rather than comparing the two powers.
  return (target * 4096n >= (low * 2n + 1n) ** 12n ? high : low) - INDEX
}

export function inflationIndex(annual: number, months: number) {
  if (!Number.isInteger(months) || months < 0 || months > 600) throw new Error('Use 0–600 simulated months.')
  const monthly = INDEX + monthlyEquivalent(annual)
  const wholeYears = Math.floor(months / 12)
  const part = months % 12
  const index = divideRounded(rateFactor(annual) ** BigInt(wholeYears) * monthly ** BigInt(part) * INDEX, INDEX ** BigInt(wholeYears + part))
  if (index <= 0n) throw new Error('The price index rounded to zero. Shorten the horizon or reduce the price shock.')
  return index
}

export function realValue(nominal: bigint, priceIndex: bigint): bigint {
  assertAmount(nominal, true)
  if (priceIndex <= 0n) throw new Error('Real value needs a positive price index.')
  return divideRounded(nominal * INDEX, priceIndex)
}

export function realReturnBps(nominalRate: number, inflationRate: number): bigint {
  return divideRounded(rateFactor(nominalRate) * BPS, rateFactor(inflationRate)) - BPS
}

export const basketCategories = ['Food', 'Transport', 'Housing', 'Electricity'] as const
export interface BasketItem { readonly name: string; readonly weight: number; readonly annualRate: number }
export function basketIndex(items: readonly BasketItem[], months: number) {
  if (!items.length || items.some(({ weight }) => !Number.isSafeInteger(weight) || weight < 0 || weight > 10_000)) throw new Error('Set non-negative basket weights.')
  const weight = items.reduce((sum, item) => sum + BigInt(item.weight), 0n)
  if (!weight) throw new Error('At least one basket weight must be positive.')
  return divideRounded(items.reduce((sum, item) => sum + BigInt(item.weight) * inflationIndex(item.annualRate, months), 0n), weight)
}
