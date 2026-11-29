import { isAddress, isHex, transactionId, verifySignature, signTransaction } from './crypto'
import {
  accept, reject, MAX_AMOUNT, type Account, type Allocation, type LedgerState, type SignedTransaction,
  type Transaction, type ValidationResult, type Wallet, type WalletAddress,
} from './model'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function hasKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
}

export function isBaseAmount(value: unknown): value is bigint {
  return typeof value === 'bigint' && value >= 0n && value <= MAX_AMOUNT
}

export function parseBlockAmount(text: string): bigint {
  if (!/^\d{1,17}(?:\.\d{1,2})?$/.test(text.trim())) throw new Error('Enter BLOCK as a non-negative decimal with at most two decimal places.')
  const [whole = '0', fraction = ''] = text.trim().split('.')
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  if (!isBaseAmount(amount)) throw new Error('The amount exceeds the simulation limit.')
  return amount
}

export function formatBlockAmount(amount: bigint): string {
  const value = amount < 0n ? -amount : amount
  return `${amount < 0n ? '-' : ''}${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}

export function accountAt(ledger: LedgerState, address: WalletAddress): Account {
  return ledger.accounts.get(address) ?? { balance: 0n, nextNonce: 0n }
}

export function startLedger(allocations: readonly Allocation[]): LedgerState {
  let supply = 0n
  const accounts = new Map<WalletAddress, Account>()
  for (const { address, amount } of allocations) {
    if (!isAddress(address) || !isBaseAmount(amount) || amount === 0n || accounts.has(address)) throw new Error('Invalid or duplicated genesis allocation.')
    accounts.set(address, { balance: amount, nextNonce: 0n })
    supply += amount
  }
  if (!isBaseAmount(supply)) throw new Error('Genesis supply exceeds the simulation limit.')
  return { accounts, confirmed: new Set(), supply }
}

const transactionKeys = ['chainId', 'sender', 'recipient', 'amount', 'fee', 'nonce', 'publicKey', 'signature', 'id']

export function checkTransactionShape(input: unknown, chainId: string): ValidationResult<SignedTransaction> {
  if (!isRecord(input) || !hasKeys(input, transactionKeys)) return reject('STRUCTURE', 'Expected a signed transfer with the required fields only.')
  const { sender, recipient, amount, fee, nonce, id, publicKey, signature } = input
  if (input.chainId !== chainId) return reject('NETWORK', 'The transfer was signed for a different network.')
  if (!isAddress(sender) || !isAddress(recipient)) return reject('ADDRESS', 'Sender and recipient must be fictional BLOCK addresses.')
  if (!isBaseAmount(amount) || amount === 0n || !isBaseAmount(fee) || amount + fee > MAX_AMOUNT) return reject('AMOUNT', 'Amount must be positive and the fee non-negative, within the base-unit limit.')
  if (!isBaseAmount(nonce)) return reject('NONCE', 'Expected a non-negative integer account nonce.')
  if (!isHex(id, 64)) return reject('IDENTIFIER', 'Expected a canonical transaction identifier.')
  if (!isHex(publicKey, 130) || !isHex(signature, 128)) return reject('SIGNATURE', 'The P-256 public key or signature has an invalid encoding.')
  return accept({ chainId, sender, recipient, amount, fee, nonce, id, publicKey, signature })
}

export async function authenticateTransaction(input: unknown, chainId: string): Promise<ValidationResult<SignedTransaction>> {
  const shape = checkTransactionShape(input, chainId)
  if (!shape.ok) return shape
  const transaction = shape.value
  if (await transactionId(transaction) !== transaction.id) return reject('IDENTIFIER', 'The ID does not match the signed transaction contents.')
  if (!await verifySignature(transaction)) return reject('SIGNATURE', 'The sender signature does not authorise this transfer.')
  return accept(Object.freeze(transaction))
}

export function validateSpend(ledger: LedgerState, transaction: SignedTransaction): ValidationResult<Account> {
  if (ledger.confirmed.has(transaction.id)) return reject('DUPLICATE', 'This transaction is already recorded.')
  const sender = accountAt(ledger, transaction.sender)
  if (transaction.nonce !== sender.nextNonce) return reject('NONCE', `Expected nonce ${sender.nextNonce}, received ${transaction.nonce}.`)
  if (transaction.amount + transaction.fee > sender.balance) return reject('FUNDS', 'Available balance is below the amount plus fee.')
  return accept(sender)
}

// Pending credits are displayed separately and reserved funds cannot be reused until confirmation.
export function applyAuthenticated(ledger: LedgerState, transaction: SignedTransaction, pending = false): ValidationResult<LedgerState> {
  const spend = validateSpend(ledger, transaction)
  if (!spend.ok) return spend
  const accounts = new Map(ledger.accounts)
  accounts.set(transaction.sender, {
    balance: spend.value.balance - transaction.amount - transaction.fee,
    nextNonce: spend.value.nextNonce + 1n,
  })
  const updated = { ...ledger, accounts, confirmed: new Set(ledger.confirmed).add(transaction.id) }
  if (!pending) {
    const recipient = accountAt(updated, transaction.recipient)
    accounts.set(transaction.recipient, { ...recipient, balance: recipient.balance + transaction.amount })
  }
  return accept(updated)
}

export async function validateTransfer(ledger: LedgerState, input: unknown, chainId: string): Promise<ValidationResult<LedgerState>> {
  const transaction = await authenticateTransaction(input, chainId)
  return transaction.ok ? applyAuthenticated(ledger, transaction.value) : transaction
}

export async function authoriseTransfer(wallet: Wallet, chainId: string, parameters: Pick<Transaction, 'recipient' | 'amount' | 'fee' | 'nonce'>): Promise<SignedTransaction> {
  return signTransaction(wallet, { ...parameters, sender: wallet.address, chainId })
}
