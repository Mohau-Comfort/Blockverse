import { expect, it } from 'vitest'
import { mineHeader } from '../blockchain/mining'
import { balanceSheet } from './accounting'
import { createWorld, depositBalance, reconciles } from './banking'
import { anchorStatus, blockBalance, createAnchor, createBlockExchange, moveAnchor, settleBlockInstruction, stressAnchor, tradeAnchor } from './digitalRails'

it('commits signed, mined BLOCK buys and sells with the matching ZAR legs', async () => {
  const world = createWorld()
  const exchange = await createBlockExchange('finance-test')
  const bought = await settleBlockInstruction(world, exchange, { kind: 'buy', account: 'naledi', amount: 100n }, mineHeader)
  expect(depositBalance(bought.world, 'naledi')).toBe(depositBalance(world, 'naledi') - 2000n)
  expect(blockBalance(bought.exchange, 'naledi')).toBe(blockBalance(exchange, 'naledi') + 100n)
  const sold = await settleBlockInstruction(bought.world, bought.exchange, { kind: 'sell', account: 'naledi', amount: 100n }, mineHeader)
  expect(depositBalance(sold.world, 'naledi')).toBe(depositBalance(world, 'naledi'))
  expect(blockBalance(sold.exchange, 'naledi')).toBe(blockBalance(exchange, 'naledi') - 5n)
  expect(sold.exchange.ledger.supply).toBe(exchange.ledger.supply)
  expect(reconciles(sold.world)).toBe(true)
  await expect(settleBlockInstruction(world, exchange, { kind: 'buy', account: 'naledi', amount: 100n },
    async () => ({ status: 'cancelled', attempts: 0, elapsedMs: 0 }))).rejects.toThrow(/cancelled/)
  expect(exchange.chain).toHaveLength(1)
})

it('reconciles reserve deposits with Anchor issuance, token transfers, redemption and depegging', () => {
  const start = createWorld()
  const issued = tradeAnchor(start, createAnchor(), 'naledi', 1000n, 'issue')
  expect(anchorStatus(issued.world, issued.anchor)).toMatchObject({ supply: 1000n, reserves: 1000n, coverageBps: 10000n })
  const sent = moveAnchor(issued.world, issued.anchor, 'naledi', 'horizon', 300n)
  const redeemed = tradeAnchor(sent.world, sent.anchor, 'horizon', 300n, 'redeem')
  const stress = stressAnchor(redeemed.world, redeemed.anchor, 5000, 7800)
  expect(anchorStatus(stress.world, stress.anchor)).toMatchObject({ supply: 700n, reserves: 350n, coverageBps: 5000n, marketPriceBps: 7800 })
  expect(balanceSheet(stress.anchor.ledger)).toMatchObject({ assets: 700n, liabilities: 700n, balanced: true })
  expect(() => tradeAnchor(stress.world, stress.anchor, 'naledi', 700n, 'redeem')).toThrow(/reserves/)
  expect(reconciles(stress.world)).toBe(true)
})
