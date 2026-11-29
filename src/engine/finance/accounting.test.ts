import { expect, it } from 'vitest'
import { balance, balanceSheet, createLedger, credit, debit, incomeStatement, periodSnapshot, postJournal, postTransaction, reversal, trialBalance } from './accounting'

const book = () => createLedger('bank', 'ZAR', [
  { id: 'cash', label: 'Cash', kind: 'asset', bounded: true },
  { id: 'capital', label: 'Capital', kind: 'equity' },
  { id: 'fees', label: 'Fees', kind: 'revenue' },
])
const opened = { id: 'opening', tick: 0, description: 'Opening', postings: [debit('cash', 1000n), credit('capital', 1000n)] }
const fees = { id: 'fees', tick: 1, description: 'Fees', postings: [debit('cash', 50n), credit('fees', 50n)] }

it('produces balanced statements, audit-preserving reversals and period snapshots', () => {
  const original = postJournal(postJournal(book(), opened), fees)
  expect(balanceSheet(original)).toEqual({ assets: 1050n, equity: 1050n, liabilities: 0n, balanced: true })
  expect(incomeStatement(original).profit).toBe(50n)
  expect(trialBalance(original).debits).toBe(trialBalance(original).credits)
  const reversed = postJournal(original, reversal(fees, 'corrected', 2))
  expect(reversed.entries.map(({ id }) => id)).toEqual(['opening', 'fees', 'corrected'])
  expect(periodSnapshot(reversed, 1).balanceSheet.assets).toBe(1050n)
  expect(balance(reversed, 'cash')).toBe(1000n)
  expect(() => postJournal(reversed, reversal(fees, 'again', 3))).toThrow(/reversed/)
})

it('rejects unbalanced and incomplete postings and leaves all institutions unchanged on failure', () => {
  const a = book()
  const b = { ...book(), id: 'other' }
  const books = new Map([[a.id, a], [b.id, b]])
  expect(() => postTransaction(books, { reference: 'sample', journals: [
    { ledger: a.id, entry: opened }, { ledger: b.id, entry: { ...fees, postings: [credit('cash', 50n), debit('capital', 49n)] } },
  ] })).toThrow(/balance/)
  expect(a.entries).toHaveLength(0)
  expect(b.entries).toHaveLength(0)
  expect(() => postJournal(a, { ...opened, postings: [opened.postings[0]!] })).toThrow()
  expect(() => postJournal(a, { ...opened, postings: [credit('cash', 100n), debit('fees', 100n)] })).toThrow(/Insufficient/)
})
