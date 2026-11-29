import { addAccount, balance, balanceSheet, createLedger, credit, debit, postTransaction, type AccountClass, type Ledger, type LedgerPosting } from './accounting'
import { assertAmount, currencyCodes, minorUnit, type CurrencyCode } from './money'

export interface Household { readonly id: string; readonly name: string; readonly kind: 'household'; readonly monthlyIncome: bigint; readonly incomeCurrency: CurrencyCode }
export interface Business { readonly id: string; readonly name: string; readonly kind: 'business'; readonly monthlyIncome: bigint; readonly incomeCurrency: CurrencyCode }
export type Customer = Household | Business
export interface DepositAccount { readonly id: string; readonly owner: string; readonly bank: string; readonly kind: 'current' | 'savings' }
export interface SavingsAccount extends DepositAccount { readonly kind: 'savings' }
export interface CommercialBank { readonly id: string; readonly name: string; readonly currency: CurrencyCode; readonly hub: string }
export interface CentralBank { readonly id: string; readonly name: string; readonly currency: CurrencyCode }
export interface GovernmentTreasury { readonly id: string; readonly currency: CurrencyCode; readonly name: string }
export type LoanProduct = 'personal' | 'vehicle' | 'home' | 'business'
export interface Loan {
  readonly id: string; readonly account: string; readonly product: LoanProduct; readonly annualRate: number
  readonly variable: boolean; readonly payment: bigint; readonly principal: bigint; readonly remaining: number; readonly due: number; readonly status: 'active' | 'paid' | 'defaulted'
}
export interface FinancialPolicy { readonly effective: number; readonly announced: number; readonly anchor: number; readonly due: number; readonly sensitivity: number }
export interface FinancialEvent { readonly id: string; readonly tick: number; readonly text: string }
export interface FinancialWorld {
  readonly books: ReadonlyMap<string, Ledger>
  readonly banks: readonly CommercialBank[]
  readonly centralBanks: readonly CentralBank[]
  readonly treasury: GovernmentTreasury
  readonly customers: readonly Customer[]
  readonly accounts: readonly DepositAccount[]
  readonly cash: ReadonlyMap<string, bigint>
  readonly holds: ReadonlyMap<string, bigint>
  readonly loans: readonly Loan[]
  readonly policies: ReadonlyMap<CurrencyCode, FinancialPolicy>
  readonly tick: number
  readonly sequence: number
  readonly events: readonly FinancialEvent[]
}

export type JournalLeg = readonly [book: string, postings: readonly LedgerPosting[]]
export const dayPerMonth = 30
export const centralId = (currency: CurrencyCode) => `central-${currency}`
export const depositId = (id: string) => `deposit-${id}`
export const reserveId = (id: string) => `reserve-${id}`
export const facilityId = (id: string) => `facility-${id}`
export const major = (units: bigint, currency: CurrencyCode) => units * minorUnit(currency)
const treasury = { id: 'treasury', name: 'Sunrise Public Treasury', currency: 'ZAR' } as const
const definition = (id: string, kind: AccountClass, bounded = false) => ({ id, label: id.replaceAll('-', ' '), kind, bounded })

const banks: readonly CommercialBank[] = [
  { id: 'aster', name: 'Aster Bank', currency: 'ZAR', hub: 'jnb' },
  { id: 'meridian', name: 'Cape Meridian', currency: 'ZAR', hub: 'jnb' },
  { id: 'kumo', name: 'Kumo Bank', currency: 'JPY', hub: 'tyo' },
  { id: 'harbor', name: 'Harbor Bank', currency: 'USD', hub: 'nyc' },
  { id: 'lumen', name: 'Lumen Bank', currency: 'EUR', hub: 'lon' },
  { id: 'crown', name: 'Crownbank', currency: 'GBP', hub: 'lon' },
  { id: 'jade', name: 'Jade Bank', currency: 'CNY', hub: 'sin' },
  { id: 'indigo', name: 'Indigo Bank', currency: 'INR', hub: 'sin' },
  { id: 'verda', name: 'Verda Bank', currency: 'BRL', hub: 'nyc' },
  { id: 'polaris', name: 'Polaris Bank', currency: 'RUB', hub: 'lon' },
  { id: 'dune', name: 'Dune Bank', currency: 'SAR', hub: 'dxb' },
  { id: 'lagoon', name: 'Lagoon Bank', currency: 'NGN', hub: 'jnb' },
  { id: 'coral', name: 'Coral Bank', currency: 'AUD', hub: 'sin' },
]
const customerSeeds = [
  { id: 'naledi', name: 'Naledi', kind: 'household', monthlyIncome: 3_500_000n, incomeCurrency: 'ZAR' },
  { id: 'horizon', name: 'Horizon Workshop', kind: 'business', monthlyIncome: 9_000_000n, incomeCurrency: 'ZAR' },
  { id: 'aki', name: 'Aki', kind: 'household', monthlyIncome: 520_000n, incomeCurrency: 'JPY' },
  { id: 'market', name: 'Compass Exchange', kind: 'business', monthlyIncome: 0n, incomeCurrency: 'ZAR' },
  { id: 'reserve', name: 'Anchor Token Reserve', kind: 'business', monthlyIncome: 0n, incomeCurrency: 'ZAR' },
  { id: 'guarantor', name: 'Harbour Insurance Fund', kind: 'business', monthlyIncome: 0n, incomeCurrency: 'ZAR' },
] as const satisfies readonly Customer[]

export function book(world: FinancialWorld, id: string): Ledger {
  const ledger = world.books.get(id)
  if (!ledger) throw new Error('Unknown institution.')
  return ledger
}
export function bankAt(world: FinancialWorld, id: string): CommercialBank {
  const bank = world.banks.find((bank) => bank.id === id)
  if (!bank) throw new Error('Unknown commercial bank.')
  return bank
}
export function accountAt(world: FinancialWorld, id: string): DepositAccount {
  const account = world.accounts.find((account) => account.id === id)
  if (!account) throw new Error('Unknown bank account.')
  return account
}
export const accountCurrency = (world: FinancialWorld, id: string) => bankAt(world, accountAt(world, id).bank).currency
export const depositBalance = (world: FinancialWorld, id: string) => balance(book(world, accountAt(world, id).bank), depositId(id))
export const availableBalance = (world: FinancialWorld, id: string) => depositBalance(world, id) - (world.holds.get(id) ?? 0n)

export function record(world: FinancialWorld, text: string): FinancialWorld {
  const sequence = world.sequence + 1
  return { ...world, sequence, events: [...world.events.slice(-159), { id: `F-${sequence}`, tick: world.tick, text }] }
}

export function post(world: FinancialWorld, text: string, legs: readonly JournalLeg[]): FinancialWorld {
  const grouped = new Map<string, LedgerPosting[]>()
  for (const [id, postings] of legs) grouped.set(id, [...grouped.get(id) ?? [], ...postings.filter(({ amount }) => amount !== 0n)])
  const reference = `F-${world.sequence + 1}`
  const journals = [...grouped].filter(([, postings]) => postings.length).map(([ledger, postings]) => ({
    ledger, entry: { id: reference, tick: world.tick, description: text, postings },
  }))
  if (!journals.length) return record(world, text)
  return record({ ...world, books: postTransaction(world.books, { reference, journals }) }, text)
}

export function openAccount(world: FinancialWorld, account: DepositAccount): FinancialWorld {
  if (!account.id.trim() || world.accounts.some(({ id }) => id === account.id)
    || !world.customers.some(({ id }) => id === account.owner)) throw new Error('Choose a known customer and a unique account ID.')
  const bank = bankAt(world, account.bank)
  return { ...world, accounts: [...world.accounts, { ...account }], books: new Map(world.books).set(bank.id,
    addAccount(book(world, bank.id), definition(depositId(account.id), 'liability', true))) }
}

export function spendable(world: FinancialWorld, account: string, amount: bigint) {
  assertAmount(amount)
  if (availableBalance(world, account) < amount) throw new Error('Insufficient available deposits, including reserved payments.')
}

export function issueNotes(world: FinancialWorld, account: string, amount: bigint): FinancialWorld {
  assertAmount(amount)
  const currency = accountCurrency(world, account)
  return post({ ...world, cash: new Map(world.cash).set(account, (world.cash.get(account) ?? 0n) + amount) },
    'Issued notes against opening central-bank domestic assets.', [
      [centralId(currency), [debit('opening-assets', amount), credit('notes', amount)]],
    ])
}

export function cashMovement(world: FinancialWorld, id: string, amount: bigint, direction: 'deposit' | 'withdraw'): FinancialWorld {
  assertAmount(amount)
  const { bank } = accountAt(world, id)
  const cash = world.cash.get(id) ?? 0n
  if (direction === 'deposit' && cash < amount) throw new Error('Insufficient notes in the customer cash balance.')
  if (direction === 'withdraw') spendable(world, id, amount)
  const vault = balance(book(world, bank), 'vault')
  const shortfall = direction === 'withdraw' && amount > vault ? amount - vault : 0n
  const currency = accountCurrency(world, id)
  const legs: JournalLeg[] = direction === 'deposit'
    ? [[bank, [debit('vault', amount), credit(depositId(id), amount)]]]
    : [[bank, [debit(depositId(id), amount), credit('vault', amount)]],
      [bank, [debit('vault', shortfall), credit('reserve', shortfall)]],
      [centralId(currency), [debit(reserveId(bank), shortfall), credit('notes', shortfall)]]]
  return post({ ...world, cash: new Map(world.cash).set(id, cash + (direction === 'deposit' ? -amount : amount)) },
    `${direction === 'deposit' ? 'Deposited' : 'Withdrew'} cash for ${id}.`, legs)
}

export function redeemVaultNotes(world: FinancialWorld, id: string, amount: bigint): FinancialWorld {
  assertAmount(amount)
  const bank = bankAt(world, id)
  return post(world, `Redeemed ${bank.name} vault notes for reserves.`, [
    [id, [debit('reserve', amount), credit('vault', amount)]],
    [centralId(bank.currency), [debit('notes', amount), credit(reserveId(id), amount)]],
  ])
}

export function transferLegs(world: FinancialWorld, from: string, to: string, amount: bigint, fee = 0n): JournalLeg[] {
  assertAmount(amount)
  assertAmount(fee, true)
  if (from === to) throw new Error('Choose two distinct bank accounts.')
  const sender = accountAt(world, from)
  const receiver = accountAt(world, to)
  const currency = accountCurrency(world, from)
  if (currency !== accountCurrency(world, to)) throw new Error('Explicit foreign exchange is required between currencies.')
  spendable(world, from, amount + fee)
  const charge = [debit(depositId(from), amount + fee), credit('fees', fee)]
  if (sender.bank === receiver.bank) return [[sender.bank, [...charge, credit(depositId(to), amount)]]]
  return [
    [sender.bank, [...charge, credit('reserve', amount)]],
    [receiver.bank, [debit('reserve', amount), credit(depositId(to), amount)]],
    [centralId(currency), [debit(reserveId(sender.bank), amount), credit(reserveId(receiver.bank), amount)]],
  ]
}

export function transfer(world: FinancialWorld, from: string, to: string, amount: bigint, fee = 0n): FinancialWorld {
  return post(world, `Settled ${from} → ${to}.`, transferLegs(world, from, to, amount, fee))
}

export function moneySupply(world: FinancialWorld, currency: CurrencyCode) {
  const banks = world.banks.filter((bank) => bank.currency === currency)
  const central = book(world, centralId(currency))
  const reserves = banks.reduce((sum, bank) => sum + balance(central, reserveId(bank.id)), 0n)
  const vault = banks.reduce((sum, bank) => sum + balance(book(world, bank.id), 'vault'), 0n)
  const notes = balance(central, 'notes')
  const deposits = world.accounts.filter((account) => accountCurrency(world, account.id) === currency).reduce((sum, account) => sum + depositBalance(world, account.id), 0n)
  return { reserves, notes, vault, outsideNotes: notes - vault, deposits, base: notes + reserves, broad: notes - vault + deposits }
}

export function reconciles(world: FinancialWorld): boolean {
  if ([...world.books.values()].some((ledger) => !balanceSheet(ledger).balanced)) return false
  if (world.banks.some((bank) => {
    const central = book(world, centralId(bank.currency))
    return balance(central, reserveId(bank.id)) !== balance(book(world, bank.id), 'reserve')
      || balance(central, facilityId(bank.id)) !== balance(book(world, bank.id), 'facility')
  })) return false
  const central = book(world, centralId('ZAR'))
  const government = book(world, world.treasury.id)
  if (balance(central, 'treasury-deposit') !== balance(government, 'central-deposit')
    || balance(government, 'debt') !== balance(central, 'bonds') + world.banks.filter(({ currency }) => currency === 'ZAR')
      .reduce((sum, bank) => sum + balance(book(world, bank.id), 'bonds'), 0n)) return false
  return currencyCodes.every((currency) => moneySupply(world, currency).outsideNotes === world.accounts
    .filter((account) => accountCurrency(world, account.id) === currency).reduce((sum, account) => sum + (world.cash.get(account.id) ?? 0n), 0n))
}

export function createWorld(): FinancialWorld {
  const centralBanks = currencyCodes.map((currency) => ({ id: centralId(currency), name: `Central Reserve · ${currency}`, currency }))
  const books = new Map<string, Ledger>(centralBanks.map(({ id, currency }) => [id, createLedger(id, currency, [
    definition('opening-assets', 'asset', true), definition('notes', 'liability', true),
    definition('treasury-deposit', 'liability', true), definition('bonds', 'asset', true), definition('reserve-interest', 'expense'), definition('bond-interest', 'revenue'),
    ...banks.filter((bank) => bank.currency === currency).flatMap((bank) => [
      definition(reserveId(bank.id), 'liability', true), definition(facilityId(bank.id), 'asset', true),
    ]),
  ])]))
  for (const bank of banks) books.set(bank.id, createLedger(bank.id, bank.currency, [
    definition('reserve', 'asset', true), definition('vault', 'asset', true), definition('loans', 'asset', true),
    definition('bonds', 'asset', true), definition('facility', 'liability', true), definition('capital', 'equity'),
    definition('fees', 'revenue'), definition('interest-income', 'revenue'), definition('interest-expense', 'expense'),
    definition('credit-loss', 'expense'), definition('operating-cost', 'expense'),
  ]))
  books.set(treasury.id, createLedger(treasury.id, treasury.currency, [
    definition('central-deposit', 'asset', true), definition('debt', 'liability', true), definition('tax', 'revenue'),
    ...['infrastructure', 'healthcare', 'education', 'salaries', 'bond-interest'].map((id) => definition(id, 'expense')),
  ]))
  let world: FinancialWorld = {
    books, centralBanks, banks, treasury, customers: customerSeeds, accounts: [], cash: new Map(),
    holds: new Map(), loans: [], policies: new Map(currencyCodes.map((code) => [code, { effective: 600, announced: 600, anchor: 600, due: -1, sensitivity: 1 }])),
    tick: 0, sequence: 0, events: [],
  }
  for (const bank of banks) {
    const initial = major(300_000n, bank.currency)
    world = post(world, `Funded opening reserves for ${bank.name}.`, [
      [bank.id, [debit('reserve', initial), credit('capital', initial)]],
      [centralId(bank.currency), [debit('opening-assets', initial), credit(reserveId(bank.id), initial)]],
    ])
  }
  const accounts: [DepositAccount, bigint][] = [
    [{ id: 'naledi', owner: 'naledi', bank: 'aster', kind: 'current' }, 50_000n],
    [{ id: 'naledi-save', owner: 'naledi', bank: 'aster', kind: 'savings' }, 10_000n],
    [{ id: 'horizon', owner: 'horizon', bank: 'meridian', kind: 'current' }, 28_000n],
    [{ id: 'aki', owner: 'aki', bank: 'kumo', kind: 'current' }, 52_000n],
    [{ id: 'anchor', owner: 'reserve', bank: 'aster', kind: 'current' }, 0n],
    [{ id: 'insurance', owner: 'guarantor', bank: 'meridian', kind: 'current' }, 70_000n],
    ...currencyCodes.map((code): [DepositAccount, bigint] => {
      const bank = banks.find((bank) => bank.currency === code)!
      return [{ id: `fx-${code}`, owner: 'market', bank: bank.id, kind: 'current' }, 500_000n]
    }),
    ...banks.slice(3).map((bank): [DepositAccount, bigint] => [
      { id: `customer-${bank.currency}`, owner: 'horizon', bank: bank.id, kind: 'current' }, 12_000n,
    ]),
  ]
  for (const [account, funding] of accounts) {
    world = openAccount(world, account)
    if (!funding) continue
    const initial = major(funding, accountCurrency(world, account.id))
    world = issueNotes(world, account.id, initial)
    world = cashMovement(world, account.id, initial, 'deposit')
  }
  return { ...world, events: [] }
}
