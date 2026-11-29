import { assertAmount, type CurrencyCode } from './money'

export type AccountClass = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense'
export interface FinancialAccount {
  readonly id: string
  readonly label: string
  readonly kind: AccountClass
  readonly bounded?: boolean
}
export interface LedgerPosting { readonly account: string; readonly side: 'debit' | 'credit'; readonly amount: bigint }
export interface JournalEntry {
  readonly id: string
  readonly tick: number
  readonly description: string
  readonly postings: readonly LedgerPosting[]
  readonly reverses?: string
}
export interface Ledger<C extends string = CurrencyCode> {
  readonly id: string
  readonly currency: C
  readonly accounts: ReadonlyMap<string, FinancialAccount>
  readonly balances: ReadonlyMap<string, bigint>
  readonly entries: readonly JournalEntry[]
  readonly journalIds: ReadonlySet<string>
  readonly reversedIds: ReadonlySet<string>
}
export interface FinancialTransaction {
  readonly reference: string
  readonly journals: readonly { readonly ledger: string; readonly entry: JournalEntry }[]
}
export interface BankBalanceSheet { readonly assets: bigint; readonly liabilities: bigint; readonly equity: bigint; readonly balanced: boolean }

export const debit = (account: string, amount: bigint): LedgerPosting => ({ account, amount, side: 'debit' })
export const credit = (account: string, amount: bigint): LedgerPosting => ({ account, amount, side: 'credit' })
const isDebit = (kind: AccountClass) => kind === 'asset' || kind === 'expense'
const kinds = new Set<AccountClass>(['asset', 'liability', 'equity', 'revenue', 'expense'])

export function createLedger<C extends string>(id: string, currency: C, accounts: readonly FinancialAccount[] = []): Ledger<C> {
  let ledger: Ledger<C> = { id, currency, accounts: new Map(), balances: new Map(), entries: [], journalIds: new Set(), reversedIds: new Set() }
  for (const account of accounts) ledger = addAccount(ledger, account)
  return ledger
}

export function addAccount<C extends string>(ledger: Ledger<C>, account: FinancialAccount): Ledger<C> {
  if (!account.id.trim() || !account.label.trim() || !kinds.has(account.kind) || ledger.accounts.has(account.id)) throw new Error('Invalid or duplicate ledger account.')
  return { ...ledger, accounts: new Map(ledger.accounts).set(account.id, Object.freeze({ ...account })) }
}

export function balance(ledger: Ledger<string>, account: string): bigint {
  const entry = ledger.accounts.get(account)
  if (!entry) throw new Error(`Unknown account ${account} in ${ledger.id}.`)
  return (ledger.balances.get(account) ?? 0n) * (isDebit(entry.kind) ? 1n : -1n)
}

export function postJournal<C extends string>(ledger: Ledger<C>, entry: JournalEntry): Ledger<C> {
  if (!entry.id.trim() || ledger.journalIds.has(entry.id) || !Number.isSafeInteger(entry.tick) || entry.tick < 0
    || !entry.description.trim() || entry.postings.length < 2) throw new Error('Invalid or duplicate journal entry.')
  if (entry.reverses) {
    const original = ledger.entries.find(({ id }) => id === entry.reverses)
    if (!original || original.reverses || ledger.reversedIds.has(original.id)
      || original.postings.length !== entry.postings.length || !entry.postings.every((posting, index) => {
        const prior = original.postings[index]
        return prior && posting.account === prior.account && posting.amount === prior.amount && posting.side !== prior.side
      })) throw new Error('The reversal must match a journal that has not been reversed.')
  }
  const balances = new Map(ledger.balances)
  const affected = new Set<string>()
  let signedTotal = 0n
  for (const { account, amount, side } of entry.postings) {
    if (!ledger.accounts.has(account) || (side !== 'debit' && side !== 'credit')) throw new Error('Invalid journal posting.')
    assertAmount(amount)
    const signed = side === 'debit' ? amount : -amount
    balances.set(account, (balances.get(account) ?? 0n) + signed)
    affected.add(account)
    signedTotal += signed
  }
  if (signedTotal !== 0n) throw new Error('Journal debits and credits must balance.')
  const posted = { ...entry, postings: entry.postings.map((posting) => Object.freeze({ ...posting })) }
  const next = {
    ...ledger, balances, entries: [...ledger.entries, Object.freeze(posted)],
    journalIds: new Set(ledger.journalIds).add(entry.id),
    reversedIds: entry.reverses ? new Set(ledger.reversedIds).add(entry.reverses) : ledger.reversedIds,
  }
  for (const account of affected) {
    if (ledger.accounts.get(account)?.bounded && balance(next, account) < 0n) throw new Error(`Insufficient balance in ${ledger.accounts.get(account)?.label}.`)
  }
  return next
}

export function postTransaction(books: ReadonlyMap<string, Ledger>, transaction: FinancialTransaction): ReadonlyMap<string, Ledger> {
  if (!transaction.reference.trim() || !transaction.journals.length) throw new Error('A financial transaction needs a reference and journals.')
  const updated = new Map(books)
  for (const { ledger, entry } of transaction.journals) {
    const book = updated.get(ledger)
    if (!book) throw new Error(`Unknown institution ledger ${ledger}.`)
    updated.set(ledger, postJournal(book, entry))
  }
  return updated
}

export function reversal(entry: JournalEntry, id: string, tick: number): JournalEntry {
  return { id, tick, reverses: entry.id, description: `Reversal of ${entry.description}`,
    postings: entry.postings.map(({ account, amount, side }) => ({ account, amount, side: side === 'debit' ? 'credit' : 'debit' })) }
}

export function trialBalance(ledger: Ledger<string>) {
  const rows = [...ledger.accounts.values()].map((account) => {
    const net = ledger.balances.get(account.id) ?? 0n
    return { account, debit: net > 0n ? net : 0n, credit: net < 0n ? -net : 0n }
  })
  const debits = rows.reduce((total, item) => total + item.debit, 0n)
  const credits = rows.reduce((total, item) => total + item.credit, 0n)
  return { rows, debits, credits }
}

export function accountTotals(ledger: Ledger<string>) {
  const totals: Record<AccountClass, bigint> = { asset: 0n, liability: 0n, equity: 0n, revenue: 0n, expense: 0n }
  for (const account of ledger.accounts.values()) totals[account.kind] += balance(ledger, account.id)
  return totals
}

export function incomeStatement(ledger: Ledger<string>) {
  const { revenue, expense } = accountTotals(ledger)
  return { revenue, expenses: expense, profit: revenue - expense }
}

export function balanceSheet(ledger: Ledger<string>): BankBalanceSheet {
  const { asset, liability, equity, revenue, expense } = accountTotals(ledger)
  const netEquity = equity + revenue - expense
  return { assets: asset, liabilities: liability, equity: netEquity, balanced: asset === liability + netEquity }
}

export function periodSnapshot(ledger: Ledger, tick: number) {
  const snapshot = ledger.entries.filter((entry) => entry.tick <= tick)
    .reduce(postJournal, createLedger(ledger.id, ledger.currency, [...ledger.accounts.values()]))
  return { tick, currency: ledger.currency, balanceSheet: balanceSheet(snapshot), income: incomeStatement(snapshot), trial: trialBalance(snapshot), journals: snapshot.entries }
}
