import type { BlockHeader, Hash, SignedTransaction, Transaction, Wallet, WalletAddress } from './model'

const encoder = new TextEncoder()
const hex = /^[a-f0-9]+$/
const keyAlgorithm = { name: 'ECDSA', namedCurve: 'P-256' }
const signatureAlgorithm = { name: 'ECDSA', hash: 'SHA-256' }

export function isHex(value: unknown, length: number): value is string {
  return typeof value === 'string' && value.length === length && hex.test(value)
}

export function isAddress(value: unknown): value is WalletAddress {
  return typeof value === 'string' && value.startsWith('blk_') && isHex(value.slice(4), 64)
}

export function encodeHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
    (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function decodeHex(value: string): Uint8Array<ArrayBuffer> {
  if (!hex.test(value) || value.length % 2) throw new Error('Invalid hexadecimal data.')
  return Uint8Array.from({ length: value.length / 2 }, (_, index) => Number.parseInt(value.slice(index * 2, index * 2 + 2), 16))
}

export async function sha256(value: string): Promise<Hash> {
  return encodeHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

export function randomIdentifier(): string {
  return encodeHex(crypto.getRandomValues(new Uint8Array(16)))
}

export function canonicalTransaction(transaction: Transaction): string {
  return JSON.stringify([
    'blockverse/transfer/v1', transaction.chainId, transaction.sender, transaction.recipient,
    transaction.amount.toString(), transaction.fee.toString(), transaction.nonce.toString(),
  ])
}

export function canonicalHeader(header: BlockHeader): string {
  return JSON.stringify([
    'blockverse/header/v1', header.chainId, header.height, header.timestamp, header.previous,
    header.root, header.difficulty, header.nonce, header.miner, header.reward.subsidy.toString(), header.reward.fees.toString(),
  ])
}

export const canonicalSignedTransaction = (transaction: Omit<SignedTransaction, 'id'>): string =>
  JSON.stringify(['blockverse/signed/v1', canonicalTransaction(transaction), transaction.publicKey, transaction.signature])

export const transactionId = (transaction: Omit<SignedTransaction, 'id'>): Promise<Hash> =>
  sha256(canonicalSignedTransaction(transaction))

export const blockId = (header: BlockHeader): Promise<Hash> => sha256(canonicalHeader(header))

export async function addressFromPublicKey(publicKey: string): Promise<WalletAddress> {
  if (!isHex(publicKey, 130) || !publicKey.startsWith('04')) throw new Error('Expected an uncompressed P-256 public key.')
  return `blk_${await sha256(JSON.stringify(['blockverse/address/v1', publicKey]))}`
}

export async function createWallet(): Promise<Wallet> {
  const keys = await crypto.subtle.generateKey(keyAlgorithm, false, ['sign', 'verify'])
  const publicKey = encodeHex(await crypto.subtle.exportKey('raw', keys.publicKey))
  return { address: await addressFromPublicKey(publicKey), publicKey, privateKey: keys.privateKey }
}

export async function signTransaction(wallet: Wallet, transaction: Transaction): Promise<SignedTransaction> {
  if (transaction.sender !== wallet.address) throw new Error('The wallet does not own the sender address.')
  const signature = await signPayload(wallet, canonicalTransaction(transaction))
  const signed = { ...transaction, publicKey: wallet.publicKey, signature }
  return { ...signed, id: await transactionId(signed) }
}

export async function verifySignature(transaction: SignedTransaction): Promise<boolean> {
  return verifyPayload(transaction.sender, transaction.publicKey, transaction.signature, canonicalTransaction(transaction))
}

export async function signPayload(wallet: Wallet, text: string): Promise<string> {
  return encodeHex(await crypto.subtle.sign(signatureAlgorithm, wallet.privateKey, encoder.encode(text)))
}

export async function verifyPayload(address: WalletAddress, publicKey: string, signature: string, text: string): Promise<boolean> {
  try {
    if (!isHex(signature, 128) || await addressFromPublicKey(publicKey) !== address) return false
    const key = await crypto.subtle.importKey('raw', decodeHex(publicKey), keyAlgorithm, false, ['verify'])
    return await crypto.subtle.verify(signatureAlgorithm, key, decodeHex(signature), encoder.encode(text))
  } catch {
    return false
  }
}
