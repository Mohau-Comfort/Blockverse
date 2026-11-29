import { balance, createLedger, credit, debit, postJournal, trialBalance } from './accounting'
import { sha256 } from '../blockchain/crypto'
import { merkleTree } from '../blockchain/merkle'

export interface ProcurementRecord {
  readonly id: string
  readonly contract: string
  readonly invoice: bigint
  readonly payment: bigint
  readonly received: bigint
}

export const hospitalBudget = 10_000_000_000n
export const hospitalRecords: readonly ProcurementRecord[] = [
  { id: 'INV-001', contract: 'Building work', invoice: 6_000_000_000n, payment: 6_000_000_000n, received: 6_000_000_000n },
  { id: 'INV-002', contract: 'Equipment', invoice: 2_000_000_000n, payment: 2_000_000_000n, received: 1_500_000_000n },
]

function ledgerFor(records: readonly ProcurementRecord[]) {
  const book = createLedger('academy-hospital', 'ZAR', [
    { id: 'cash', label: 'Project cash', kind: 'asset', bounded: true },
    { id: 'funding', label: 'Opening appropriation', kind: 'equity' },
    { id: 'spending', label: 'Project expenditure', kind: 'expense' },
  ])
  const funded = postJournal(book, { id: 'funding-entry', tick: 0, description: 'Fictional hospital appropriation',
    postings: [debit('cash', hospitalBudget), credit('funding', hospitalBudget)] })
  return records.reduce((current, record, index) => postJournal(current, { id: record.id, tick: index + 1, description: record.contract,
    postings: [debit('spending', record.payment), credit('cash', record.payment)] }), funded)
}

async function commitment(records: readonly ProcurementRecord[]) {
  const leaves = await Promise.all(records.map(({ id, contract, invoice, payment }) =>
    sha256(JSON.stringify(['blockverse/procurement/v1', id, contract, invoice.toString(), payment.toString()]))))
  return (await merkleTree(leaves)).root
}

export async function inspectHospital() {
  const records = hospitalRecords
  const book = ledgerFor(records)
  const paid = balance(book, 'spending')
  const unspent = balance(book, 'cash')
  const { debits, credits } = trialBalance(book)
  const root = await commitment(records)
  const altered = records.map((record) => record.id === 'INV-002' ? { ...record, invoice: record.invoice + 100n } : record)
  const alteredRoot = await commitment(altered)
  return {
    records, root, alteredRoot, paid, unspent,
    reconciled: debits === credits && paid + unspent === hospitalBudget && records.every((record) => record.invoice === record.payment),
    originalsMatch: await commitment(records) === root,
    alteredMatches: alteredRoot === root,
    discrepancy: records.reduce((sum, record) => sum + (record.payment - record.received), 0n),
    invoiceMismatch: altered.some((record) => record.invoice !== record.payment),
  }
}
