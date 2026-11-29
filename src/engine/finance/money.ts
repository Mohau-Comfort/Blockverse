export interface Currency { readonly code: string; readonly decimals: number; readonly name: string }
export const currencies = {
  ZAR: { code: 'ZAR', decimals: 2, name: 'Rand' },
  USD: { code: 'USD', decimals: 2, name: 'US dollar' },
  EUR: { code: 'EUR', decimals: 2, name: 'Euro' },
  GBP: { code: 'GBP', decimals: 2, name: 'Pound sterling' },
  JPY: { code: 'JPY', decimals: 0, name: 'Yen' },
  CNY: { code: 'CNY', decimals: 2, name: 'Yuan' },
  INR: { code: 'INR', decimals: 2, name: 'Indian rupee' },
  BRL: { code: 'BRL', decimals: 2, name: 'Brazilian real' },
  RUB: { code: 'RUB', decimals: 2, name: 'Russian ruble' },
  SAR: { code: 'SAR', decimals: 2, name: 'Saudi riyal' },
  NGN: { code: 'NGN', decimals: 2, name: 'Nigerian naira' },
  AUD: { code: 'AUD', decimals: 2, name: 'Australian dollar' },
} as const satisfies Record<string, Currency>
export type CurrencyCode = keyof typeof currencies
export const currencyCodes = Object.keys(currencies) as CurrencyCode[]
export interface Money { readonly currency: CurrencyCode; readonly minor: bigint }
export const MONEY_LIMIT = 10n ** 18n
export const BPS = 10_000n

export function assertAmount(amount: bigint, allowZero = false): void {
  if (typeof amount !== 'bigint' || amount < (allowZero ? 0n : 1n) || amount > MONEY_LIMIT) throw new Error('Enter a positive amount within the simulated range.')
}

export function minorUnit(currency: CurrencyCode): bigint {
  return 10n ** BigInt(currencies[currency].decimals)
}

export function parseMoney(input: string, currency: CurrencyCode): Money {
  const decimals = currencies[currency].decimals
  const text = input.trim()
  if (!/^\d{1,19}(?:\.\d+)?$/.test(text)) throw new Error('Use an unsigned decimal amount.')
  const [whole = '', fraction = ''] = text.split('.')
  if (fraction.length > decimals) throw new Error(`${currency} supports ${decimals} decimal places.`)
  const minor = BigInt(whole) * minorUnit(currency) + BigInt(fraction.padEnd(decimals, '0') || '0')
  assertAmount(minor, true)
  return { currency, minor }
}

export function formatMoney(minor: bigint, currency: CurrencyCode): string {
  const scale = minorUnit(currency)
  const abs = minor < 0n ? -minor : minor
  const decimals = currencies[currency].decimals
  return `${currency} ${minor < 0n ? '−' : ''}${abs / scale}${decimals ? '.' + String(abs % scale).padStart(decimals, '0') : ''}`
}

// Half up for positive amounts, with ties away from zero for signed adjustments.
export function divideRounded(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('A ratio needs a positive denominator.')
  return numerator < 0n ? -divideRounded(-numerator, denominator) : (numerator * 2n + denominator) / (denominator * 2n)
}

export function divideUp(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n || denominator <= 0n) throw new Error('Expected a non-negative fraction.')
  return (numerator + denominator - 1n) / denominator
}

export function basisPoints(amount: bigint, rate: number, periods = 1): bigint {
  if (!Number.isSafeInteger(rate) || !Number.isSafeInteger(periods) || periods < 1) throw new Error('Invalid rate or period.')
  return divideRounded(amount * BigInt(rate), BPS * BigInt(periods))
}
