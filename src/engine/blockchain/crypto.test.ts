import { describe, expect, it } from 'vitest'
import { addressFromPublicKey, blockId, canonicalTransaction, createWallet, randomIdentifier, sha256, signTransaction, transactionId, verifySignature } from './crypto'
import type { BlockHeader, Transaction, WalletAddress } from './model'

describe('BLOCK Web Crypto primitives', () => {
  it('matches the SHA-256 abc vector', async () => {
    expect(await sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('generates distinct secure identifiers and keeps private keys non-extractable', async () => {
    const wallet = await createWallet()
    expect(randomIdentifier()).toMatch(/^[0-9a-f]{32}$/)
    expect(randomIdentifier()).not.toBe(randomIdentifier())
    expect(wallet.privateKey.extractable).toBe(false)
    expect(await addressFromPublicKey(wallet.publicKey)).toBe(wallet.address)
    await expect(crypto.subtle.exportKey('pkcs8', wallet.privateKey)).rejects.toThrow()
  })

  it('encodes exact decimal bigint strings independent of property insertion order', () => {
    const sender: WalletAddress = `blk_${'1'.repeat(64)}`
    const recipient: WalletAddress = `blk_${'2'.repeat(64)}`
    const tx = { recipient, fee: 0n, sender, chainId: 'session', amount: 9007199254740993n, nonce: 7n }
    expect(canonicalTransaction(tx)).toBe(JSON.stringify([
      'blockverse/transfer/v1', 'session', sender, recipient, '9007199254740993', '0', '7',
    ]))
  })

  it('signs and verifies, detects altered data and keys, and commits the signature in the ID', async () => {
    const [wallet, other] = await Promise.all([createWallet(), createWallet()])
    const transaction: Transaction = { chainId: 'sandbox', sender: wallet.address, recipient: other.address, amount: 8n, fee: 1n, nonce: 0n }
    const signed = await signTransaction(wallet, transaction)
    expect(await verifySignature(signed)).toBe(true)
    expect(await transactionId(signed)).toBe(signed.id)
    expect(await verifySignature({ ...signed, amount: 9n })).toBe(false)
    expect(await verifySignature({ ...signed, chainId: 'different' })).toBe(false)
    expect(await verifySignature({ ...signed, publicKey: other.publicKey })).toBe(false)
    expect(await verifySignature({ ...signed, signature: '00'.repeat(64) })).toBe(false)
    expect(await transactionId({ ...signed, signature: '00'.repeat(64) })).not.toBe(signed.id)
  })

  it('changes block hashes when header fields change', async () => {
    const header: BlockHeader = {
      chainId: 'sandbox', height: 1, timestamp: 1, previous: '0'.repeat(64), root: '1'.repeat(64),
      nonce: 0, miner: null, difficulty: 1, reward: { subsidy: 50n, fees: 1n },
    }
    expect(await blockId(header)).toMatch(/^[0-9a-f]{64}$/)
    expect(await blockId(header)).not.toBe(await blockId({ ...header, nonce: 1 }))
  })
})
