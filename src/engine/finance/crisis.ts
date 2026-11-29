import { balance, credit, debit } from './accounting'
import {
  accountAt, accountCurrency, bankAt, book, cashMovement, centralId, createWorld, depositId, issueNotes, major,
  openAccount, post, redeemVaultNotes, reserveId, spendable, transferLegs, type FinancialWorld,
} from './banking'
import { reserveFacility } from './centralBank'
import { bankIndicators, defaultLoan, issueLoan } from './credit'
import { assertAmount } from './money'

export interface Crisis { readonly world: FinancialWorld; readonly loan: string; readonly paid: bigint }
export const coverageLimit = 5_000_000n

export function createCrisis(): Crisis {
  let world = issueLoan(createWorld(), 'naledi', 'home', 80_000_000n, 240, false, 875)
  const loan = world.loans[0]
  if (!loan) throw new Error('Crisis scenario could not open its housing loan.')
  world = openAccount(world, { id: 'naledi-insured', owner: 'naledi', bank: 'meridian', kind: 'current' })
  world = openAccount(world, { id: 'rescue-investor', owner: 'market', bank: 'meridian', kind: 'current' })
  world = openAccount(world, { id: 'insurance-claim', owner: 'guarantor', bank: 'aster', kind: 'current' })
  const funding = major(700_000n, 'ZAR')
  world = cashMovement(issueNotes(world, 'rescue-investor', funding), 'rescue-investor', funding, 'deposit')
  world = redeemVaultNotes(world, 'meridian', funding)
  return { world: { ...world, events: [] }, loan: loan.id, paid: 0n }
}

export function crisisHealth(crisis: Crisis) {
  const bank = bankIndicators(crisis.world, 'aster')
  return { ...bank, solvent: bank.equity >= 0n, canSettleTest: bank.reserves >= 10_000_000n }
}

export function bankRun(crisis: Crisis): Crisis {
  return { ...crisis, world: cashMovement(crisis.world, 'naledi', 84_000_000n, 'withdraw') }
}
export function crisisDefault(crisis: Crisis): Crisis {
  return { ...crisis, world: defaultLoan(crisis.world, crisis.loan) }
}
export function emergencyAdvance(crisis: Crisis, amount: bigint): Crisis {
  return { ...crisis, world: reserveFacility(crisis.world, 'aster', amount, 'advance', true) }
}

export function insurancePayout(crisis: Crisis, amount: bigint): Crisis {
  assertAmount(amount)
  if (crisisHealth(crisis).solvent) throw new Error('The fictional fund pays only after the bank becomes insolvent.')
  if (crisis.paid + amount > coverageLimit) throw new Error('This would exceed the fictional coverage limit for Naledi.')
  spendable(crisis.world, 'naledi', amount)
  const payout = post(crisis.world, 'The pre-funded insurer paid Naledi and took over the equivalent failed-bank claim.', [
    ...transferLegs(crisis.world, 'insurance', 'naledi-insured', amount),
    ['aster', [debit(depositId('naledi'), amount), credit(depositId('insurance-claim'), amount)]],
  ])
  return { ...crisis, world: payout, paid: crisis.paid + amount }
}

export function recapitalise(crisis: Crisis, amount: bigint): Crisis {
  spendable(crisis.world, 'rescue-investor', amount)
  return { ...crisis, world: post(crisis.world, 'The fictional investor subscribed new bank equity using a funded deposit.', [
    ['meridian', [debit(depositId('rescue-investor'), amount), credit('reserve', amount)]],
    [centralId('ZAR'), [debit(reserveId('meridian'), amount), credit(reserveId('aster'), amount)]],
    ['aster', [debit('reserve', amount), credit('capital', amount)]],
  ]) }
}

export function bankExpense(world: FinancialWorld, bankId: string, recipient: string, amount: bigint): FinancialWorld {
  assertAmount(amount)
  const bank = bankAt(world, bankId)
  const payee = accountAt(world, recipient)
  if (bank.currency !== accountCurrency(world, recipient)) throw new Error('Bank costs require a matching-currency payee.')
  return post(world, `Paid operating expenses from ${bank.name}.`, bank.id === payee.bank
    ? [[bank.id, [debit('operating-cost', amount), credit(depositId(recipient), amount)]]]
    : [[bank.id, [debit('operating-cost', amount), credit('reserve', amount)]],
      [payee.bank, [debit('reserve', amount), credit(depositId(recipient), amount)]],
      [centralId(bank.currency), [debit(reserveId(bank.id), amount), credit(reserveId(payee.bank), amount)]]])
}

export function crisisInterbankPayment(crisis: Crisis) {
  const world = crisis.world
  if (balance(book(world, 'aster'), 'reserve') < 10_000_000n) throw new Error('Interbank payment failed: insufficient reserves despite other bank assets.')
  return { ...crisis, world: post(world, 'The crisis test payment settled after reserve funds were available.',
    transferLegs(world, 'fx-ZAR', 'horizon', 10_000_000n)) }
}
