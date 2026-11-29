import { expect, it } from 'vitest'
import { availableBalance, createWorld, depositBalance, reconciles } from './banking'
import { convert, createFx, fxQuote, rateFor, shockFx, triangleExperiment } from './foreignExchange'
import { createPaymentRail, progressPayments, quotePayment, reversePayment, setCorrespondentTerms, submitPayment, withCorrespondent } from './payments'

it('uses a common reference, exact cross rates, bid/ask, and configurable fictional shocks', () => {
  const market = createFx()
  expect(convert({ currency: 'USD', minor: 500n }, rateFor(market, 'USD', 'JPY')).minor).toBe(800n)
  expect(convert({ currency: 'JPY', minor: 800n }, rateFor(market, 'JPY', 'USD')).minor).toBe(500n)
  const quote = fxQuote(market, { currency: 'ZAR', minor: 2_000n }, 'USD', 100n)
  expect(quote.receive.minor).toBe(94n)
  expect(quote.bidMillionths).toBeLessThan(quote.askMillionths)
  expect(shockFx(market, 'JPY', 2500, 10).history[0]).toMatchObject({ tick: 10, quote: 10_000_000n })
  expect(() => shockFx({ ...market, mode: 'fixed' }, 'JPY', 100, 2)).toThrow(/fixed/)
  expect(triangleExperiment(market, { currency: 'ZAR', minor: 10_000n }, 'USD', 'JPY', 1000).minor).toBe(11_000n)
})

const instruction = { id: 'mission', from: 'naledi', to: 'aki', amount: 1_000_000n, metric: 'latency', blocked: false } as const

it('quotes costs before reserving and settles the cross-border transfer exactly once in both currencies', () => {
  const world = createWorld()
  const rail = createPaymentRail()
  const quote = quotePayment(world, rail, instruction)
  expect(quote).toMatchObject({ received: { currency: 'JPY', minor: 79_280n }, routeFeesZar: 1165n, latencyMs: 275, days: 4 })
  const submitted = submitPayment(world, rail, instruction)
  expect(depositBalance(submitted.world, 'naledi')).toBe(5_000_000n)
  expect(availableBalance(submitted.world, 'naledi')).toBe(3_998_835n)
  expect(submitPayment(submitted.world, submitted.rail, instruction).world).toBe(submitted.world)
  const mid = progressPayments({ ...submitted.world, tick: 2 }, submitted.rail)
  expect(mid.rail.payments[0]?.communicated).toBe(1)
  const settled = progressPayments({ ...mid.world, tick: 4 }, mid.rail)
  expect(settled.rail.payments[0]?.status).toBe('settled')
  expect(depositBalance(settled.world, 'naledi')).toBe(3_998_835n)
  expect(depositBalance(settled.world, 'aki')).toBe(131_280n)
  expect(progressPayments(settled.world, settled.rail).world).toBe(settled.world)
  expect(reconciles(settled.world)).toBe(true)
  const reversed = reversePayment(settled.world, settled.rail, instruction.id)
  expect(depositBalance(reversed.world, 'naledi')).toBe(5_000_000n)
  expect(depositBalance(reversed.world, 'aki')).toBe(52_000n)
  expect(reconciles(reversed.world)).toBe(true)
})

it('releases funds after routing failures and simulated compliance checks', () => {
  const world = createWorld()
  const rail = createPaymentRail()
  expect(submitPayment(world, rail, { ...instruction, blocked: true }).payment.status).toBe('rejected')
  const queued = submitPayment(world, rail, instruction)
  const offline = withCorrespondent(queued.rail, 'dxb-sin', false)
  const rejected = progressPayments({ ...queued.world, tick: 2 }, offline)
  expect(rejected.rail.payments[0]?.reason).toMatch(/offline/)
  expect(rejected.world.books).toBe(world.books)
  expect(availableBalance(rejected.world, 'naledi')).toBe(5_000_000n)
  expect(() => submitPayment(rejected.world, rejected.rail, { ...instruction, amount: 1000n })).toThrow(/reference/)
})

it('changes new quotes while preserving the accepted correspondent terms on an existing receipt', () => {
  const world = createWorld()
  const rail = createPaymentRail()
  const queued = submitPayment(world, rail, instruction)
  const repriced = setCorrespondentTerms(queued.rail, 'jnb-dxb', 120, 900)
  expect(quotePayment(world, repriced, instruction).fee.minor).toBe(1415n)
  expect(repriced.payments[0]?.quote.fee.minor).toBe(1165n)
})
