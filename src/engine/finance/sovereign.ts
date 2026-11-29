import { balance, createLedger, credit, debit, postJournal, type FinancialAccount, type Ledger, type LedgerPosting } from './accounting'
import { basisPoints, type CurrencyCode } from './money'

const accounts: readonly FinancialAccount[] = [
  { id: 'cash', label: 'Treasury deposits', kind: 'asset', bounded: true },
  { id: 'debt', label: 'Outstanding bonds', kind: 'liability', bounded: true },
  { id: 'tax', label: 'Tax receipts', kind: 'revenue' },
  { id: 'duties', label: 'Customs revenue', kind: 'revenue' },
  { id: 'purchases', label: 'Public consumption and investment', kind: 'expense' },
  { id: 'transfers', label: 'Transfer payments', kind: 'expense' },
  { id: 'interest', label: 'Debt servicing', kind: 'expense' },
]

export function sovereignOpening(id: string, currency: CurrencyCode, debt: bigint) {
  return postJournal(createLedger(id, currency, accounts), {
    id: 'opening', tick: 0, description: 'Model opening bonds issued at par',
    postings: [debit('cash', debt), credit('debt', debt)],
  })
}

export function closeSovereignPeriod(ledger: Ledger, month: number, flows: {
  tax: bigint; duties: bigint; purchases: bigint; transfers: bigint; borrowingBps: number
}) {
  const debt = balance(ledger, 'debt')
  const interest = basisPoints(debt, flows.borrowingBps, 12)
  const budgetBalance = flows.tax + flows.duties - flows.purchases - flows.transfers - interest
  const postings: LedgerPosting[] = []
  const cash = balance(ledger, 'cash')
  const funding = cash + budgetBalance < 0n ? -(cash + budgetBalance) : 0n
  const principal = budgetBalance > 0n ? (budgetBalance < debt ? budgetBalance : debt) : 0n
  function add(amount: bigint, dr: string, cr: string) {
    if (amount > 0n) postings.push(debit(dr, amount), credit(cr, amount))
  }
  add(flows.tax, 'cash', 'tax')
  add(flows.duties, 'cash', 'duties')
  add(funding, 'cash', 'debt')
  add(flows.purchases, 'purchases', 'cash')
  add(flows.transfers, 'transfers', 'cash')
  add(interest, 'interest', 'cash')
  add(principal, 'debt', 'cash')
  const treasury = postings.length ? postJournal(ledger, { id: 'month-' + month, tick: month, description: 'Close simulated fiscal period', postings }) : ledger
  return { treasury, budgetBalance, interest, funding, principal }
}
