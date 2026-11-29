import { assertAmount, basisPoints, divideRounded } from './money'

export interface TaxBracket { readonly upTo: bigint | null; readonly rate: number }
export interface TaxPolicy {
  readonly brackets: readonly TaxBracket[]; readonly rebate: bigint; readonly corporateRate: number;
  readonly vatRate: number; readonly interestRate: number; readonly gainInclusion: number; readonly gainRate: number
}
export interface TaxAssessment {
  readonly gross: bigint; readonly deductions: bigint; readonly taxable: bigint; readonly grossTax: bigint;
  readonly rebate: bigint; readonly due: bigint; readonly net: bigint; readonly marginal: number; readonly effectiveBps: bigint;
  readonly rows: readonly { base: bigint; rate: number; tax: bigint }[]
}

export const toyTax: TaxPolicy = {
  brackets: [{ upTo: 10_000_000n, rate: 1000 }, { upTo: 25_000_000n, rate: 2000 }, { upTo: null, rate: 3000 }],
  rebate: 200_000n, corporateRate: 2500, vatRate: 1200, interestRate: 1500, gainInclusion: 4000, gainRate: 2000,
}

function validRate(rate: number) {
  if (!Number.isInteger(rate) || rate < 0 || rate > 10_000) throw new Error('Tax rates must be whole basis points from 0% to 100%.')
}

export function assessIncome(policy: TaxPolicy, gross: bigint, deductions: bigint): TaxAssessment {
  assertAmount(gross, true)
  assertAmount(deductions, true)
  assertAmount(policy.rebate, true)
  if (policy.brackets.at(-1)?.upTo !== null) throw new Error('The final tax bracket must be open-ended.')
  const taxable = gross > deductions ? gross - deductions : 0n
  let lower = 0n
  let grossTax = 0n
  let marginal = 0
  const rows = policy.brackets.map(({ upTo, rate }, index) => {
    validRate(rate)
    if (upTo === null && index !== policy.brackets.length - 1 || upTo !== null && upTo <= lower) throw new Error('Tax brackets must be ordered and non-overlapping.')
    const ceiling = upTo === null || taxable <= upTo ? taxable : upTo
    const base = ceiling > lower ? ceiling - lower : 0n
    const tax = basisPoints(base, rate)
    if (base) marginal = rate
    grossTax += tax
    if (upTo !== null) lower = upTo
    return { base, rate, tax }
  })
  const rebate = policy.rebate > grossTax ? grossTax : policy.rebate
  const due = grossTax - rebate
  return { gross, deductions, taxable, grossTax, rebate, due, net: gross - due,
    marginal, effectiveBps: gross ? divideRounded(due * 10_000n, gross) : 0n, rows }
}

export function assessVat(policy: TaxPolicy, sales: bigint, eligiblePurchases: bigint) {
  assertAmount(sales, true)
  assertAmount(eligiblePurchases, true)
  validRate(policy.vatRate)
  const output = basisPoints(sales, policy.vatRate)
  const input = basisPoints(eligiblePurchases, policy.vatRate)
  return { output, input, net: output - input }
}

export function assessFlat(policy: TaxPolicy, base: bigint, kind: 'corporate' | 'interest' | 'gain' | 'crypto-acquisition' | 'crypto-disposal' | 'crypto-reward', basis = 0n) {
  assertAmount(base, true)
  assertAmount(basis, true)
  const realised = base > basis ? base - basis : 0n
  const rate = kind === 'corporate' ? policy.corporateRate : kind === 'interest' || kind === 'crypto-reward' ? policy.interestRate : policy.gainRate
  validRate(rate)
  validRate(policy.gainInclusion)
  const taxable = kind === 'crypto-acquisition' ? 0n
    : kind === 'gain' || kind === 'crypto-disposal' ? basisPoints(realised, policy.gainInclusion) : base
  return { realised: kind === 'gain' || kind === 'crypto-disposal' ? realised : 0n, taxable, rate, due: basisPoints(taxable, rate) }
}
