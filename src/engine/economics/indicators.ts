import { balance } from '../finance/accounting'
import { transmission } from '../finance/centralBank'
import { convert, createFx, rateFor } from '../finance/foreignExchange'
import { INDEX } from '../finance/inflation'
import { basisPoints, divideRounded } from '../finance/money'
import { closeSovereignPeriod } from '../finance/sovereign'
import { clamp, produce, ratioBps } from './markets'
import { byProduct, commodities, products } from './scenario'
import { cargo } from './trade'
import type { CountryEconomy, CountryId, Expenditure, Inventory, Product, Shipment, WorldSimulationState } from './types'

const basket = { wheat: 1800, maize: 1400, power: 1800, transport: 2000, housing: 3000 } as const
const sum = (values: readonly bigint[]) => values.reduce((total, value) => total + value, 0n)
const gdp = (values: Expenditure) => values.consumption + values.investment + values.government + values.exports - values.imports
const reference = createFx()

function ownedStock(inventory: Inventory, shipments: readonly Shipment[], id: CountryId) {
  const stock = { ...inventory }
  for (const { status, trade } of shipments) {
    if (status !== 'in-transit' || trade.exporter !== id) continue
    const parcel = cargo(trade)
    for (const product of products) stock[product] += parcel[product] ?? 0
  }
  return stock
}

export function measureEconomy(prior: CountryEconomy, economy: CountryEconomy, state: WorldSimulationState, delivered: readonly Shipment[],
  openings: readonly Shipment[], month: number) {
  const id = economy.country.id
  const currency = economy.country.currency
  const { market } = state.finance.rail
  const policy = transmission(state.finance.world, currency)
  const imports = delivered.filter(({ trade }) => trade.importer === id)
  const exports = delivered.filter(({ trade }) => trade.exporter === id)
  const fxPressure = clamp(ratioBps(reference.quotes[currency], market.quotes[currency]) - 10_000, -5000, 6000)
  const pricePressure = byProduct((product) => imports.filter(({ trade }) => trade.product === product)
    .reduce((total, { trade }) => total + clamp(ratioBps(trade.landed, prior.markets[product].price * BigInt(trade.quantity)) - 10_000,
      -3500, 3500), 0))
  const shocks = state.shocks.filter((shock) => shock.country === id && shock.expires >= month)
  const period = produce(economy, economy.inventory, shocks, fxPressure, 600 - policy.demandPressure, pricePressure)
  const opening = ownedStock(prior.inventory, openings, id)
  const closing = ownedStock(period.stocks, state.shipments, id)
  const prices = byProduct((product) => period.nextMarkets[product].price)
  const base = byProduct((product) => commodities[product].basePrice)
  function expenditure(price: Readonly<Record<Product, bigint>>, nominal: boolean): Expenditure {
    const serviceImports = imports.filter(({ trade }) => !commodities[trade.product].storable)
    const value = (shipment: Shipment) => nominal ? shipment.trade.value : price[shipment.trade.product] * BigInt(shipment.trade.quantity)
    const inventoryChange = sum(products.map((product) => price[product] * BigInt(closing[product] - opening[product])))
    // Keep trade at the common invoice value. Revalue stock flows from local market to invoice prices.
    const valuation = (shipment: Shipment) => commodities[shipment.trade.product].storable
      ? value(shipment) - price[shipment.trade.product] * BigInt(shipment.trade.quantity) : 0n
    const inventories = inventoryChange + sum(imports.map(valuation)) - sum(exports.map(valuation))
    const businessInvestment = sum(products.map((product) => price[product] * BigInt(period.investment[product])))
    const publicConsumption = price.housing * BigInt(period.government.housing)
    const publicInvestment = price.components * BigInt(period.government.components)
    return {
      consumption: sum(products.map((product) => price[product] * BigInt(period.consumption[product]))) + sum(serviceImports.map(value)),
      investment: businessInvestment + inventories, businessInvestment, inventories,
      government: publicConsumption + publicInvestment, publicConsumption, publicInvestment,
      exports: sum(exports.map(value)),
      imports: sum(imports.map(value)),
    }
  }
  const current = expenditure(prices, true)
  const constant = expenditure(base, false)
  const nominal = gdp(current)
  const real = gdp(constant)
  const last = prior.history.at(-1)
  const cpi = divideRounded(sum((Object.keys(basket) as (keyof typeof basket)[]).map((product) =>
    divideRounded(prices[product] * INDEX * BigInt(basket[product]), base[product]))), 10_000n)
  const labour = { ...economy.labour }
  const trend = last && last.real > 0n ? clamp(ratioBps(real - last.real, last.real), -3500, 3500) : 0
  labour.target = clamp(Math.round(labour.target * (1 + trend / 27_000)
    - labour.force * (economy.businesses.productivityBps - 10_000) / 450_000), 0, labour.force)
  const move = (labour.target - labour.employed) / labour.responseMonths
  labour.employed = clamp(labour.employed + (move < 0 ? Math.floor(move) : Math.ceil(move)), 0, labour.force)
  const manufacturing = Math.min(Math.floor(labour.employed * 0.3), 2 * (period.produced.components + period.produced.chips))
  const extraction = Math.floor(labour.employed * 0.12)
  const agriculture = Math.floor(labour.employed * 0.17)
  labour.sectors = { manufacturing, extraction, agriculture, services: labour.employed - manufacturing - extraction - agriculture }
  labour.skillsGap = Math.max(0, labour.target - labour.employed)
  labour.wage = basisPoints(labour.wage, 10_000 + clamp(Math.round((trend + ratioBps(cpi - (last?.cpi ?? INDEX), last?.cpi ?? INDEX)) / 12), -400, 400))
  const tariffRevenue = sum(imports.map(({ trade }) => trade.duty))
  const debtBefore = balance(economy.treasury, 'debt')
  const localRate = rateFor(market, 'ZAR', currency)
  const local = (amount: bigint) => convert({ currency: 'ZAR', minor: amount }, localRate).minor
  const annualisedGdp = nominal > 0n ? local(nominal) * 12n : 0n
  const leverage = annualisedGdp > 0n ? ratioBps(debtBefore, annualisedGdp) : null
  const borrowingBps = policy.effective + 100 + (leverage === null ? 500 : clamp(Math.trunc(leverage / 40), 0, 1500))
  const fiscal = closeSovereignPeriod(economy.treasury, month, {
    tax: local(basisPoints(nominal > 0n ? nominal : 0n, economy.fiscal.taxBps)),
    duties: sum(imports.map(({ trade }) => trade.dutyMinor)), purchases: local(current.government),
    transfers: local(150n * BigInt(economy.fiscal.transfers)), borrowingBps,
  })
  const debt = balance(fiscal.treasury, 'debt')
  const snapshot = {
    month, current, constant, nominal, real, cpi, tariffRevenue, borrowingBps, debt,
    growthBps: last && last.real > 0n ? ratioBps(real - last.real, last.real) : null,
    perCapita: divideRounded(nominal, BigInt(economy.country.population)),
    productivity: divideRounded(real, BigInt(Math.max(1, labour.employed))),
    unemploymentBps: ratioBps(BigInt(labour.force - labour.employed), BigInt(labour.force)),
    inflationBps: ratioBps(cpi - (last?.cpi ?? INDEX), last?.cpi ?? INDEX),
    tradeBalance: current.exports - current.imports, budgetBalance: fiscal.budgetBalance,
    debtToGdpBps: annualisedGdp > 0n ? ratioBps(debt, annualisedGdp) : null,
  }
  return { ...economy, treasury: fiscal.treasury, labour, markets: period.nextMarkets, inventory: period.stocks,
    history: [...economy.history, snapshot] }
}
