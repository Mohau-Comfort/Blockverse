import { beforeAll, describe, expect, it } from 'vitest'
import { createWallet, transactionId } from './crypto'
import { accountAt, authoriseTransfer, formatBlockAmount, parseBlockAmount, startLedger, validateTransfer } from './ledger'
import type { Wallet } from './model'

const chainId = 'test-network'
let sender: Wallet
let recipient: Wallet
beforeAll(async () => { [sender, recipient] = await Promise.all([createWallet(), createWallet()]) })

const initial = () => startLedger([{ address: sender.address, amount: 1000n }])
const payment = (amount = 100n, fee = 8n, nonce = 0n, network = chainId) =>
  authoriseTransfer(sender, network, { recipient: recipient.address, amount, fee, nonce })

describe('transaction validation and account ledger', () => {
  it('uses integer base units without rounding', () => {
    expect(parseBlockAmount('12.03')).toBe(1203n)
    expect(formatBlockAmount(9007199254740993n)).toBe('90071992547409.93')
    expect(() => parseBlockAmount('0.001')).toThrow()
    expect(() => parseBlockAmount('1e6')).toThrow()
  })

  it('debits amount and fees, increments the nonce and credits the recipient atomically', async () => {
    const ledger = initial()
    const result = await validateTransfer(ledger, await payment(), chainId)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(accountAt(ledger, sender.address).balance).toBe(1000n)
    expect(accountAt(result.value, sender.address)).toEqual({ balance: 892n, nextNonce: 1n })
    expect(accountAt(result.value, recipient.address).balance).toBe(100n)
  })

  it('rejects cross-network replay, duplicate IDs, conflicting nonces and amounts above funds', async () => {
    const ledger = initial()
    const tx = await payment()
    const applied = await validateTransfer(ledger, tx, chainId)
    if (!applied.ok) throw new Error(applied.message)
    expect(await validateTransfer(ledger, tx, 'other')).toMatchObject({ code: 'NETWORK' })
    expect(await validateTransfer(applied.value, tx, chainId)).toMatchObject({ code: 'DUPLICATE' })
    expect(await validateTransfer(applied.value, await payment(101n), chainId)).toMatchObject({ code: 'NONCE' })
    expect(await validateTransfer(ledger, await payment(1000n, 1n), chainId)).toMatchObject({ code: 'FUNDS' })
    expect(await validateTransfer(ledger, await payment(0n), chainId)).toMatchObject({ code: 'AMOUNT' })
  })

  it('rejects altered identifiers, forged signatures, malformed addresses and issuance data', async () => {
    const ledger = initial()
    const tx = await payment()
    expect(await validateTransfer(ledger, { ...tx, amount: 101n }, chainId)).toMatchObject({ code: 'IDENTIFIER' })
    const forged = { ...tx, signature: '00'.repeat(64) }
    expect(await validateTransfer(ledger, { ...forged, id: await transactionId(forged) }, chainId)).toMatchObject({ code: 'SIGNATURE' })
    expect(await validateTransfer(ledger, { ...tx, recipient: 'invalid' }, chainId)).toMatchObject({ code: 'ADDRESS' })
    expect(await validateTransfer(ledger, { ...tx, mint: true }, chainId)).toMatchObject({ code: 'STRUCTURE' })
    expect(ledger.confirmed.size).toBe(0)
  })
})
