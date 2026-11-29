import { balance, credit, debit, incomeStatement } from './accounting'
import { accountAt, accountCurrency, bankAt, book, centralId, depositId, post, reserveId, spendable, type FinancialWorld, type JournalLeg } from './banking'
import { assertAmount } from './money'

export const spendingCategories = ['infrastructure', 'healthcare', 'education', 'salaries'] as const
export type SpendingCategory = (typeof spendingCategories)[number]

export function treasuryBudget(world: FinancialWorld) {
  const ledger = book(world, world.treasury.id)
  return { ...incomeStatement(ledger), cash: balance(ledger, 'central-deposit'), debt: balance(ledger, 'debt'),
    categories: spendingCategories.map((category) => ({ category, amount: balance(ledger, category) })),
    bondInterest: balance(ledger, 'bond-interest') }
}

export function collectTax(world: FinancialWorld, account: string, amount: bigint) {
  spendable(world, account, amount)
  if (accountCurrency(world, account) !== world.treasury.currency) throw new Error('Treasury collection uses simulated ZAR.')
  const { bank } = accountAt(world, account)
  return post(world, `Collected fictional tax from ${account}.`, [
    [bank, [debit(depositId(account), amount), credit('reserve', amount)]],
    [centralId('ZAR'), [debit(reserveId(bank), amount), credit('treasury-deposit', amount)]],
    [world.treasury.id, [debit('central-deposit', amount), credit('tax', amount)]],
  ])
}

export function spendTreasury(world: FinancialWorld, account: string, category: SpendingCategory, amount: bigint) {
  assertAmount(amount)
  if (!spendingCategories.includes(category) || accountCurrency(world, account) !== world.treasury.currency) throw new Error('Select a fictional ZAR spending category and payee.')
  const { bank } = accountAt(world, account)
  return post(world, `Paid public ${category} expenditure to ${account}.`, [
    [world.treasury.id, [debit(category, amount), credit('central-deposit', amount)]],
    [centralId('ZAR'), [debit('treasury-deposit', amount), credit(reserveId(bank), amount)]],
    [bank, [debit('reserve', amount), credit(depositId(account), amount)]],
  ])
}

export function issueBond(world: FinancialWorld, bankId: string, amount: bigint) {
  assertAmount(amount)
  if (bankAt(world, bankId).currency !== 'ZAR') throw new Error('The fictional treasury only issues ZAR bonds.')
  return post(world, 'Issued a government bond at par to a commercial bank.', [
    [world.treasury.id, [debit('central-deposit', amount), credit('debt', amount)]],
    [centralId('ZAR'), [debit(reserveId(bankId), amount), credit('treasury-deposit', amount)]],
    [bankId, [debit('bonds', amount), credit('reserve', amount)]],
  ])
}

export function payBond(world: FinancialWorld, holder: string, amount: bigint, operation: 'coupon' | 'principal') {
  assertAmount(amount)
  const central = centralId('ZAR')
  if (holder !== central && bankAt(world, holder).currency !== 'ZAR') throw new Error('Choose a ZAR bond holder.')
  const bonds = balance(book(world, holder), 'bonds')
  if (!bonds || (operation === 'principal' && amount > bonds)) throw new Error('The selected holder has insufficient bond principal.')
  const treasury: JournalLeg = [world.treasury.id, [debit(operation === 'coupon' ? 'bond-interest' : 'debt', amount), credit('central-deposit', amount)]]
  const holdings = operation === 'coupon' ? 'interest-income' : 'bonds'
  const legs: JournalLeg[] = holder === central
    ? [[central, [debit('treasury-deposit', amount), credit(operation === 'coupon' ? 'bond-interest' : 'bonds', amount)]]]
    : [[central, [debit('treasury-deposit', amount), credit(reserveId(holder), amount)]],
      [holder, [debit('reserve', amount), credit(holdings, amount)]]]
  return post(world, `Paid government bond ${operation}.`, [treasury, ...legs])
}
