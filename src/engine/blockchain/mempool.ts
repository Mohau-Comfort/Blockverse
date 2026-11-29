import { accountAt, applyAuthenticated, authenticateTransaction } from './ledger'
import {
  MAX_PENDING, reject, type Blockchain, type Hash, type LedgerState, type Rejection,
  type SignedTransaction, type TransactionReceipt, type WalletAddress,
} from './model'

export interface Mempool {
  readonly pending: readonly SignedTransaction[]
  readonly rejected: readonly { readonly id: Hash; readonly reason: Rejection }[]
}

export const emptyMempool = (): Mempool => ({ pending: [], rejected: [] })

export function availableLedger(ledger: LedgerState, pool: Mempool): LedgerState {
  let available = ledger
  for (const transaction of pool.pending) {
    const reserved = applyAuthenticated(available, transaction, true)
    if (!reserved.ok) throw new Error('Pending transfers require revalidation against this ledger.')
    available = reserved.value
  }
  return available
}

function rejectPending(pool: Mempool, id: Hash, reason: Rejection) {
  return { pool: { ...pool, rejected: [...pool.rejected.slice(-23), { id, reason }] }, result: reason }
}

export async function submitPending(pool: Mempool, ledger: LedgerState, input: unknown, chainId: string) {
  const transaction = await authenticateTransaction(input, chainId)
  if (!transaction.ok) {
    const id = typeof input === 'object' && input !== null && 'id' in input && typeof input.id === 'string' ? input.id.slice(0, 64) : 'unknown'
    return rejectPending(pool, id, transaction)
  }
  const { id } = transaction.value
  if (ledger.confirmed.has(id) || pool.pending.some((entry) => entry.id === id)) {
    return rejectPending(pool, id, reject('DUPLICATE', 'This transaction is already recorded or waiting.'))
  }
  if (pool.pending.length >= MAX_PENDING) return rejectPending(pool, id, reject('LIMIT', 'The simulated mempool is full.'))
  const reserved = applyAuthenticated(availableLedger(ledger, pool), transaction.value, true)
  if (!reserved.ok) return rejectPending(pool, id, reserved)
  return { pool: { ...pool, pending: [...pool.pending, transaction.value] }, result: transaction }
}

export function chooseTransactions(pool: Mempool, ledger: LedgerState, capacity: number): SignedTransaction[] {
  const available = [...pool.pending].sort((a, b) => a.fee > b.fee ? -1 : a.fee < b.fee ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  const selected: SignedTransaction[] = []
  let state = ledger
  while (selected.length < capacity && available.length) {
    let advanced = false
    for (const [index, transaction] of available.entries()) {
      const applied = applyAuthenticated(state, transaction)
      if (!applied.ok) continue
      state = applied.value
      selected.push(transaction)
      available.splice(index, 1)
      advanced = true
      break
    }
    if (!advanced) break
  }
  return selected
}

export async function revalidateMempool(pool: Mempool, ledger: LedgerState, chainId: string, orphaned: readonly SignedTransaction[] = []): Promise<Mempool> {
  const distinct = new Map([...orphaned, ...pool.pending].map((transaction) => [transaction.id, transaction]))
  const candidates = [...distinct.values()].filter(({ id }) => !ledger.confirmed.has(id))
    .sort((a, b) => a.nonce < b.nonce ? -1 : a.nonce > b.nonce ? 1 : 0)
  let next: Mempool = { pending: [], rejected: pool.rejected }
  for (const transaction of candidates) next = (await submitPending(next, ledger, transaction, chainId)).pool
  return next
}

export function walletBalances(ledger: LedgerState, pool: Mempool, address: WalletAddress) {
  const confirmed = accountAt(ledger, address).balance
  const reserved = accountAt(availableLedger(ledger, pool), address)
  const incoming = pool.pending.filter((transaction) => transaction.recipient === address)
    .reduce((total, transaction) => total + transaction.amount, 0n)
  return { confirmed, available: reserved.balance, incoming, reserved: confirmed - reserved.balance, nonce: reserved.nextNonce }
}

export function receipt(chain: Blockchain, pool: Mempool, id: Hash): TransactionReceipt {
  const block = chain.find((candidate) => candidate.transactions.some((transaction) => transaction.id === id))
  if (block) return { id, status: 'confirmed', confirmations: chain.length - block.header.height, block: block.hash }
  if (pool.pending.some((transaction) => transaction.id === id)) return { id, status: 'pending', confirmations: 0 }
  const rejected = [...pool.rejected].reverse().find((entry) => entry.id === id)
  return rejected ? { id, status: 'rejected', confirmations: 0, rejection: rejected.reason } : { id, status: 'unknown', confirmations: 0 }
}

export function findBlocks(chain: Blockchain, query: string): Blockchain {
  const value = query.trim().toLowerCase()
  if (!value) return chain
  return chain.filter(({ hash, header, transactions, allocations }) => String(header.height) === value || hash === value
    || header.miner === value || allocations.some(({ address }) => address === value)
    || transactions.some(({ id, sender, recipient }) => [id, sender, recipient].includes(value)))
}
