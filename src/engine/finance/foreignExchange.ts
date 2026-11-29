import { assertAmount, BPS, divideRounded, minorUnit, type CurrencyCode, type Money } from './money'

export interface ExchangeRate { readonly base: CurrencyCode; readonly quote: CurrencyCode; readonly numerator: bigint; readonly denominator: bigint }
export interface FxMarket {
  readonly mode: 'fixed' | 'floating'
  readonly quotes: Readonly<Record<CurrencyCode, bigint>>
  readonly spread: number
  readonly history: readonly { tick: number; currency: CurrencyCode; quote: bigint }[]
}

export function createFx(): FxMarket {
  return { mode: 'floating', spread: 90, history: [], quotes: {
    ZAR: 1_000_000n, USD: 50_000n, EUR: 45_000n, GBP: 40_000n, JPY: 8_000_000n, CNY: 360_000n,
    INR: 4_000_000n, BRL: 240_000n, RUB: 4_800_000n, SAR: 190_000n, NGN: 65_000_000n, AUD: 75_000n,
  } }
}

export function rateFor(market: FxMarket, base: CurrencyCode, quote: CurrencyCode): ExchangeRate {
  return { base, quote, numerator: market.quotes[quote], denominator: market.quotes[base] }
}

export function convert(source: Money, rate: ExchangeRate, spread = 0): Money {
  assertAmount(source.minor, true)
  if (rate.base !== source.currency || rate.numerator <= 0n || rate.denominator <= 0n || !Number.isSafeInteger(spread) || spread < 0 || spread >= 10_000) {
    throw new Error('Invalid rate, spread, or base currency.')
  }
  const target = divideRounded(source.minor * rate.numerator * minorUnit(rate.quote) * (BPS - BigInt(spread)),
    rate.denominator * minorUnit(rate.base) * BPS)
  assertAmount(target, true)
  return { currency: rate.quote, minor: target }
}

export function fxQuote(market: FxMarket, source: Money, target: CurrencyCode, fee = 0n) {
  const rate = rateFor(market, source.currency, target)
  assertAmount(fee, true)
  if (fee > source.minor) throw new Error('Conversion fee exceeds the amount.')
  const spread = source.currency === target ? 0 : market.spread
  const net = { ...source, minor: source.minor - fee }
  const mid = convert(net, rate)
  const receive = convert(net, rate, spread)
  const scale = 1_000_000n
  const factor = BPS - BigInt(spread)
  return {
    rate, receive, mid, fee: { ...source, minor: fee },
    spreadCost: mid.minor - receive.minor,
    bidMillionths: divideRounded(rate.numerator * factor * scale, rate.denominator * BPS),
    askMillionths: divideRounded(rate.numerator * BPS * scale, rate.denominator * factor),
  }
}

export function shockFx(market: FxMarket, currency: CurrencyCode, change: number, tick: number): FxMarket {
  if (market.mode === 'fixed' || currency === 'ZAR') throw new Error('This quote is fixed to the reference basket.')
  if (!Number.isInteger(change) || change < -9000 || change > 20_000) throw new Error('Enter a shock between −90% and 200%.')
  const quote = divideRounded(market.quotes[currency] * (BPS + BigInt(change)), BPS)
  if (quote <= 0n || quote > 10n ** 15n) throw new Error('The fictional quote moved outside its range.')
  return { ...market, quotes: { ...market.quotes, [currency]: quote }, history: [...market.history.slice(-119), { tick, currency, quote }] }
}

export function triangleExperiment(market: FxMarket, base: Money, second: CurrencyCode, third: CurrencyCode, overrideBps: number) {
  const leg = rateFor(market, second, third)
  if (!Number.isInteger(overrideBps) || overrideBps < -9000 || overrideBps > 20_000) throw new Error('Pair adjustment is outside the experiment bounds.')
  const first = convert(base, rateFor(market, base.currency, second))
  const middle = convert(first, { ...leg, numerator: leg.numerator * (BPS + BigInt(overrideBps)), denominator: leg.denominator * BPS })
  return convert(middle, rateFor(market, third, base.currency))
}
