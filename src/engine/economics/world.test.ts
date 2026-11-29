import { describe, expect, it } from 'vitest'
import { balance, trialBalance } from '../finance/accounting'
import { depositBalance, reconciles } from '../finance/banking'
import { policyAt } from '../finance/centralBank'
import { INDEX, realValue } from '../finance/inflation'
import { byProduct, commodities, countries, products } from './scenario'
import { produce } from './markets'
import { businessAccount, dispatchTrade, frozenDeposits, quoteTrade } from './trade'
import { addShock, advanceEconomy, createEconomy, removeRestriction, setFiscal, setLabour, setMarket, setMonetary, setProduction, setRestriction, setTariff } from './world'

describe('world economy', () => {
  it('runs reproducible, balanced national accounts with fixed base prices and labour-force unemployment', async () => {
    const opening = createEconomy()
    const first = await advanceEconomy(opening)
    const repeat = await advanceEconomy(createEconomy())
    expect(countries).toHaveLength(13)
    for (const { id } of countries) {
      const { history, labour, inventory, treasury } = first.countries[id]
      const [snapshot] = history
      if (!snapshot) throw new Error('Expected the first monthly snapshot.')
      expect(snapshot).toEqual(repeat.countries[id].history[0])
      for (const [values, total] of [[snapshot.current, snapshot.nominal], [snapshot.constant, snapshot.real]] as const) {
        expect(total).toBe(values.consumption + values.investment + values.government + values.exports - values.imports)
      }
      expect(snapshot.real).toBeGreaterThan(0n)
      expect(snapshot.unemploymentBps).toBe(Math.round((labour.force - labour.employed) * 10_000 / labour.force))
      expect(Object.values(labour.sectors).reduce((total, jobs) => total + jobs, 0)).toBe(labour.employed)
      const { debits, credits } = trialBalance(treasury)
      expect(debits).toBe(credits)
      expect(Object.values(inventory).every((units) => units >= 0)).toBe(true)
      expect(inventory.power).toBe(0)
      expect(inventory.transport).toBe(0)
    }
    expect(opening.countries.za.history).toEqual([])
    expect(reconciles(first.finance.world)).toBe(true)
  })

  it('matches delivered exports with imports and charges, settlement, and audit are applied once', async () => {
    const starting = createEconomy()
    const order = dispatchTrade(starting, 'za', 'jp', 'platinum', 30)
    const [shipment] = order.shipments
    if (!shipment) throw new Error('Expected a dispatched shipment.')
    const { trade } = shipment
    expect(order.countries.za.inventory.platinum).toBe(starting.countries.za.inventory.platinum - trade.quantity)
    expect(order.countries.jp.inventory.platinum).toBe(starting.countries.jp.inventory.platinum)
    expect(order.finance.world.holds.get(businessAccount('jp'))).toBeGreaterThan(0n)
    let next = order
    while (next.month < shipment.arrives) next = await advanceEconomy(next)
    expect(next.shipments[0]?.status).toBe('delivered')
    expect(next.finance.rail.payments[0]?.status).toBe('settled')
    expect(next.finance.world.holds.get(businessAccount('jp'))).toBe(0n)
    expect(next.countries.za.history.at(-1)?.current.exports).toBe(trade.value)
    expect(next.countries.jp.history.at(-1)?.current.imports).toBe(trade.value)
    expect(next.countries.jp.history.at(-1)?.tariffRevenue).toBe(trade.duty)
    expect(balance(next.countries.jp.treasury, 'duties')).toBe(trade.dutyMinor)
    expect(next.audits[0]?.digest).toMatch(/^[0-9a-f]{64}$/)
    expect(reconciles(next.finance.world)).toBe(true)
    const again = await advanceEconomy(next)
    expect(again.audits).toEqual(next.audits)
    expect(again.countries.jp.history.at(-1)?.current.imports).toBe(0n)
  })

  it('cancels in-transit settlement under a new fictional restriction and preserves ownership', async () => {
    const initial = createEconomy()
    const dispatched = dispatchTrade(initial, 'za', 'jp', 'platinum', 30)
    const restricted = setRestriction(dispatched, { from: 'jp', against: 'za', kind: 'freeze', humanitarian: false }, 1)
    expect(frozenDeposits(restricted, 'za')).toBe(depositBalance(initial.finance.world, businessAccount('za')))
    expect(() => quoteTrade(restricted, 'za', 'jp', 'platinum', 30)).toThrow('restrictions')
    const result = await advanceEconomy(restricted)
    expect(result.shipments[0]?.status).toBe('rejected')
    expect(depositBalance(result.finance.world, businessAccount('jp'))).toBe(depositBalance(initial.finance.world, businessAccount('jp')))
    expect(result.finance.world.holds.get(businessAccount('jp'))).toBe(0n)
    expect(result.countries.za.history.at(-1)?.current.exports).toBe(0n)
    expect(result.audits).toEqual([])
    expect(quoteTrade(removeRestriction(result, 'jp-za-freeze'), 'za', 'jp', 'platinum', 30).quantity).toBeGreaterThan(0)
  })

  it('enforces quotas and passes only the selected share of duties through to importers', () => {
    const opening = createEconomy()
    const baseline = quoteTrade(opening, 'za', 'jp', 'platinum', 80)
    const limited = setTariff(opening, { importer: 'jp', exporter: 'za', product: 'platinum', rateBps: 2000, fixed: 100n, quota: 10, passThroughBps: 5000 })
    const quote = quoteTrade(limited, 'za', 'jp', 'platinum', 80)
    expect(quote.quantity).toBe(10)
    expect(quote.value / 10n).toBeLessThan(baseline.value / BigInt(baseline.quantity))
    expect(quote.landed).toBe(quote.value + quote.shipping + quote.insurance + quote.duty)
    const ordered = dispatchTrade(limited, 'za', 'jp', 'platinum', 80)
    expect(() => quoteTrade(ordered, 'za', 'jp', 'platinum', 1)).toThrow('quota')
    expect(() => quoteTrade(opening, 'za', 'za', 'platinum', 2)).toThrow('different')
  })

  it('keeps exemptions scoped and allows a restricted shipment after the rule expires', async () => {
    const opening = createEconomy()
    const restricted = setRestriction(opening, { from: 'jp', against: 'au', kind: 'trade', humanitarian: true }, 1)
    expect(quoteTrade(restricted, 'au', 'jp', 'wheat', 30).quantity).toBeGreaterThan(0)
    expect(() => quoteTrade(restricted, 'au', 'jp', 'iron', 30)).toThrow('restrictions')
    const next = await advanceEconomy(restricted)
    expect(quoteTrade(next, 'au', 'jp', 'iron', 30).quantity).toBeGreaterThan(0)
  })

  it('reserves service inputs without turning transport services into inventory', async () => {
    const first = await advanceEconomy(createEconomy())
    const state = dispatchTrade(first, 'us', 'za', 'transport', 15)
    const shipment = state.shipments[0]
    if (!shipment) throw new Error('Expected a dispatched service order.')
    const inputs = shipment.trade.serviceInputs?.oil ?? 0
    expect(inputs).toBeGreaterThan(0)
    expect(state.countries.us.inventory.oil).toBe(first.countries.us.inventory.oil - inputs)
    const closed = await advanceEconomy(state)
    expect(closed.shipments[0]?.status).toBe('delivered')
    expect(closed.countries.za.inventory.transport).toBe(0)
    expect(closed.countries.za.history.at(-1)?.current.imports).toBe(shipment.trade.value)
    expect(closed.countries.us.history.at(-1)?.current.exports).toBe(shipment.trade.value)
  })

  it('requires physical inputs, respects price ceilings, and reuses the CPI as a wealth deflator', async () => {
    const initial = createEconomy()
    const noInputs = byProduct(() => 0)
    const japan = initial.countries.jp
    const changed = setProduction(initial, 'jp', 'chips', 200, { product: 'gold', quantity: 2 })
    const production = produce(changed.countries.jp, noInputs, [], 0, 600, {})
    expect(production.produced.chips).toBe(0)
    const market = japan.markets.wheat
    const capped = setMarket(changed, 'jp', 'wheat', { ...market, ceiling: commodities.wheat.basePrice / 2n })
    const stressed = addShock(capped, 'jp', 'wheat', 'demandBps', 10_000, 1)
    const closed = await advanceEconomy(stressed)
    expect(closed.countries.jp.markets.wheat.price).toBeLessThanOrEqual(commodities.wheat.basePrice / 2n)
    expect(closed.shocks).toHaveLength(0)
    const cpi = closed.countries.jp.history[0]?.cpi
    if (!cpi) throw new Error('Expected a measured CPI.')
    expect(realValue(100_000n, cpi) * cpi / INDEX).toBeGreaterThanOrEqual(99_999n)
    expect(products.every((product) => closed.countries.jp.inventory[product] >= 0)).toBe(true)
  })

  it('shares a delayed EUR rate and changes reserves only within the managed regime', async () => {
    const initial = createEconomy()
    const applied = setMonetary(initial, 'de', 'managed', 1200, 60, -4000, -3000)
    expect(applied.countries.fr.fxMode).toBe('managed')
    const first = await advanceEconomy(applied)
    expect(policyAt(first.finance.world, 'EUR').effective).toBe(600)
    const next = await advanceEconomy(first)
    expect(policyAt(next.finance.world, 'EUR').effective).toBe(1200)
    expect(next.countries.fr.reserves).toBeLessThan(initial.countries.fr.reserves)
    expect(next.finance.rail.market.quotes.ZAR).toBe(initial.finance.rail.market.quotes.ZAR)
    const fixed = await advanceEconomy(setMonetary(next, 'fr', 'fixed', 600, 30, 3000, 3000))
    expect(fixed.finance.rail.market.quotes.EUR).toBe(next.finance.rail.market.quotes.EUR)
  })

  it('books transfers outside public purchases and bounds labour settings', async () => {
    const initial = createEconomy()
    const changed = setFiscal(initial, 'za', { taxBps: 0, purchases: 0, investment: 0, transfers: 900 })
    const workforce = setLabour(changed, 'za', { population: 800, participationBps: 6000, productivityBps: 10_000, responseMonths: 5 })
    const next = await advanceEconomy(workforce)
    const za = next.countries.za
    expect(za.history[0]?.current.government).toBe(0n)
    expect(balance(za.treasury, 'transfers')).toBeGreaterThan(0n)
    expect(za.history[0]?.budgetBalance).toBeLessThan(0n)
    expect(za.labour.employed).toBeLessThanOrEqual(za.labour.force)
    expect(() => setLabour(next, 'za', { population: -1, participationBps: 0, productivityBps: 0, responseMonths: 0 })).toThrow()
  })
})
