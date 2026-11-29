import { expect, it } from 'vitest'
import { balance } from './accounting'
import { book, cashMovement, createWorld, depositBalance, issueNotes, moneySupply, openAccount, reconciles, redeemVaultNotes, transfer } from './banking'

it('opens separate currency books, issues central-bank money and reconciles deposits, withdrawals and redemption', () => {
  const start = createWorld()
  expect(reconciles(start)).toBe(true)
  const opened = openAccount(start, { id: 'new', owner: 'naledi', bank: 'aster', kind: 'savings' })
  const issued = issueNotes(opened, 'new', 1_000n)
  const funded = cashMovement(issued, 'new', 1_000n, 'deposit')
  const withdrawn = cashMovement(funded, 'new', 300n, 'withdraw')
  expect(withdrawn.cash.get('new')).toBe(300n)
  expect(depositBalance(withdrawn, 'new')).toBe(700n)
  expect(moneySupply(withdrawn, 'ZAR').base - moneySupply(start, 'ZAR').base).toBe(1_000n)
  const redeemed = redeemVaultNotes(withdrawn, 'aster', 200n)
  expect(moneySupply(redeemed, 'ZAR').base).toBe(moneySupply(withdrawn, 'ZAR').base)
  expect(reconciles(redeemed)).toBe(true)
})

it('mirrors interbank reserves, avoids reserve movement for internal transfers, and charges fees separately', () => {
  const start = createWorld()
  const internal = transfer(start, 'naledi', 'naledi-save', 200n)
  expect(balance(book(internal, 'aster'), 'reserve')).toBe(balance(book(start, 'aster'), 'reserve'))
  const settled = transfer(internal, 'naledi', 'horizon', 1_000n, 25n)
  expect(depositBalance(settled, 'naledi')).toBe(5_000_000n - 1_225n)
  expect(balance(book(settled, 'aster'), 'reserve')).toBe(30_000_000n - 1_000n)
  expect(balance(book(settled, 'aster'), 'fees')).toBe(25n)
  expect(reconciles(settled)).toBe(true)
  expect(() => transfer(settled, 'naledi', 'aki', 100n)).toThrow(/foreign exchange/)
  expect(() => transfer(settled, 'naledi', 'horizon', 100_000_000n)).toThrow(/Insufficient/)
})
