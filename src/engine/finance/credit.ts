import { balance, balanceSheet, credit, debit } from './accounting'
import { accountAt, accountCurrency, book, dayPerMonth, depositBalance, depositId, post, record, spendable, type FinancialWorld, type Loan, type LoanProduct } from './banking'
import { transmission } from './centralBank'
import { assertAmount, basisPoints, divideUp } from './money'

const denominator = 120_000n
export const loanProducts: Record<LoanProduct, { label: string; spread: number; maxMonths: number }> = {
  personal: { label: 'Personal loan', spread: 700, maxMonths: 120 },
  vehicle: { label: 'Vehicle finance', spread: 450, maxMonths: 96 },
  home: { label: 'Home loan', spread: 275, maxMonths: 360 },
  business: { label: 'Business loan', spread: 550, maxMonths: 180 },
}

export interface RepaymentSchedule { readonly month: number; readonly payment: bigint; readonly principal: bigint; readonly interest: bigint; readonly remaining: bigint }

function terms(principal: bigint, annualRate: number, months: number) {
  assertAmount(principal)
  if (!Number.isInteger(months) || months < 1 || months > 360 || !Number.isInteger(annualRate) || annualRate < 0 || annualRate > 6000) throw new Error('Use 1–360 months and an annual rate of 0–60%.')
}

export function monthlyPayment(principal: bigint, annualRate: number, months: number): bigint {
  terms(principal, annualRate, months)
  if (!annualRate) return divideUp(principal, BigInt(months))
  const rate = BigInt(annualRate)
  const growth = (denominator + rate) ** BigInt(months)
  return divideUp(principal * rate * growth, denominator * (growth - denominator ** BigInt(months)))
}

function installment(principal: bigint, rate: number, payment: bigint, remaining: number) {
  const interest = basisPoints(principal, rate, 12)
  const principalPaid = remaining === 1 || payment >= principal + interest ? principal : payment > interest ? payment - interest : 0n
  return { interest, principal: principalPaid, payment: principalPaid + interest, remaining: principal - principalPaid }
}

export function amortise(principal: bigint, annualRate: number, months: number, fixedPayment?: bigint): RepaymentSchedule[] {
  const payment = fixedPayment ?? monthlyPayment(principal, annualRate, months)
  const schedule: RepaymentSchedule[] = []
  let remaining = principal
  for (let month = 1; month <= months && remaining; month++) {
    const row = installment(remaining, annualRate, payment, months - month + 1)
    schedule.push({ month, ...row })
    remaining = row.remaining
  }
  return schedule
}

export function bankIndicators(world: FinancialWorld, bank: string) {
  const ledger = book(world, bank)
  const sheet = balanceSheet(ledger)
  const reserves = balance(ledger, 'reserve')
  const vault = balance(ledger, 'vault')
  const deposits = world.accounts.filter((account) => account.bank === bank).reduce((sum, account) => sum + depositBalance(world, account.id), 0n)
  return { ...sheet, reserves, vault, deposits, loans: balance(ledger, 'loans'), facility: balance(ledger, 'facility'), liquid: reserves + vault }
}

export function loanRate(world: FinancialWorld, id: string, product: LoanProduct) {
  return transmission(world, accountCurrency(world, id)).effective + loanProducts[product].spread
}

export function issueLoan(world: FinancialWorld, id: string, product: LoanProduct, amount: bigint, months: number, variable: boolean, annualRate = loanRate(world, id, product)): FinancialWorld {
  const definition = loanProducts[product]
  if (months > definition.maxMonths) throw new Error(`The ${definition.label} limit is ${definition.maxMonths} months.`)
  const payment = monthlyPayment(amount, annualRate, months)
  const account = accountAt(world, id)
  const currency = accountCurrency(world, id)
  const customer = world.customers.find(({ id }) => id === account.owner)
  const existing = world.loans.filter((loan) => loan.status === 'active' && accountAt(world, loan.account).owner === account.owner
    && accountCurrency(world, loan.account) === currency).reduce((sum, loan) => sum + loan.payment, 0n)
  if (!customer || customer.incomeCurrency !== currency || payment + existing > basisPoints(customer.monthlyIncome, 3500)) throw new Error('Repayments exceed the toy affordability limit of 35% of matching-currency income.')
  if (annualRate < transmission(world, currency).savings + 100) throw new Error('The quoted loan rate does not meet the model funding and risk margin.')
  const bank = bankIndicators(world, account.bank)
  if (bank.equity * 100n < (bank.loans + amount) * 12n) throw new Error('The bank would fail its toy 12% equity-to-loans threshold.')
  if (bank.liquid * 100n < (bank.deposits + amount) * 8n) throw new Error('The bank would fail its toy 8% liquid-assets-to-deposits threshold.')
  const loan: Loan = { id: `L-${world.sequence + 1}`, account: id, product, annualRate, variable, payment, principal: amount,
    remaining: months, due: world.tick + dayPerMonth, status: 'active' }
  return post({ ...world, loans: [...world.loans, loan] }, `Issued ${loan.id}. The bank added equal loan assets and deposits.`, [
    [account.bank, [debit('loans', amount), credit(depositId(id), amount)]],
  ])
}

function activeLoan(world: FinancialWorld, id: string) {
  const loan = world.loans.find((loan) => loan.id === id && loan.status === 'active')
  if (!loan) throw new Error('Choose an active loan.')
  return loan
}

export function loanSchedule(world: FinancialWorld, loan: Loan): RepaymentSchedule[] {
  if (loan.status !== 'active') return []
  const rate = loan.variable ? loanRate(world, loan.account, loan.product) : loan.annualRate
  return amortise(loan.principal, rate, loan.remaining, loan.variable ? undefined : loan.payment)
}

export function repayLoan(world: FinancialWorld, id: string, extra: bigint, scheduled = false): FinancialWorld {
  const loan = activeLoan(world, id)
  assertAmount(extra, scheduled)
  if (scheduled && world.tick < loan.due) throw new Error('The instalment is not due yet.')
  const row = scheduled ? loanSchedule(world, loan)[0] : undefined
  const requested = (row?.principal ?? 0n) + extra
  const principal = requested > loan.principal ? loan.principal : requested
  const interest = row?.interest ?? 0n
  if (principal + interest > 0n) spendable(world, loan.account, principal + interest)
  const remaining = loan.principal - principal
  const updated: Loan = { ...loan, principal: remaining, status: remaining === 0n ? 'paid' : 'active',
    remaining: scheduled ? loan.remaining - 1 : loan.remaining, due: scheduled ? loan.due + dayPerMonth : loan.due }
  return post({ ...world, loans: world.loans.map((item) => item.id === id ? updated : item) }, `Posted principal and interest for ${id}.`, [
    [accountAt(world, loan.account).bank, [debit(depositId(loan.account), principal + interest), credit('loans', principal), credit('interest-income', interest)]],
  ])
}

export function defaultLoan(world: FinancialWorld, id: string): FinancialWorld {
  const loan = activeLoan(world, id)
  return post({ ...world, loans: world.loans.map((item) => item.id === id ? { ...item, status: 'defaulted', principal: 0n } : item) },
    `Wrote off ${id}. The loss reduced bank equity.`, [
      [accountAt(world, loan.account).bank, [debit('credit-loss', loan.principal), credit('loans', loan.principal)]],
    ])
}

export function settleDueLoans(world: FinancialWorld): FinancialWorld {
  let next = world
  for (const loan of world.loans) {
    if (loan.status !== 'active' || loan.due !== world.tick) continue
    if ((loanSchedule(next, loan)[0]?.payment ?? 0n) > depositBalance(next, loan.account) - (next.holds.get(loan.account) ?? 0n)) {
      next = record({ ...next, loans: next.loans.map((item) => item.id === loan.id ? { ...item, due: item.due + dayPerMonth } : item) },
        `Missed ${loan.id} instalment. The toy model reschedules it without additional arrears interest.`)
    } else next = repayLoan(next, loan.id, 0n, true)
  }
  return next
}
