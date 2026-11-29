import { basisPoints, divideRounded } from '../finance/money'
import { byProduct, commodities, products } from './scenario'
import type { CountryEconomy, EconomicShock, Inventory, Market, Product } from './types'

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const ratioBps = (part: bigint, whole: bigint) => whole === 0n ? 0 : Number(divideRounded(part * 10_000n, whole))
const scale = (value: number, bps: number) => Math.max(0, Math.round(value * bps / 10_000))

export function curves(baseDemand: number, baseSupply: number, priceBps: number, market: Market, costBps = market.costBps) {
  const demand = clamp(10_000 - (priceBps - 10_000) * market.demandElasticityBps / 10_000, 0, 30_000)
  const supply = clamp(10_000 + (priceBps - costBps) * market.supplyElasticityBps / 10_000, 0, 20_000)
  return { demand: scale(baseDemand, demand), supply: scale(baseSupply, supply) }
}

function setting(market: Market, shocks: readonly EconomicShock[], product: Product, key: EconomicShock['kind']) {
  return clamp(shocks.filter((shock) => shock.product === product && shock.kind === key)
    .reduce((value, shock) => value + shock.bps, market[key]), 1000, 30_000)
}

export function produce(economy: CountryEconomy, stocks: Inventory, shocks: readonly EconomicShock[], importPressure: number,
  policyRateBps: number, pricePressure: Partial<Inventory>) {
  const { country, markets, households, businesses, fiscal } = economy
  const supply = { ...stocks }
  const produced = byProduct(() => 0)
  const inputsUsed = byProduct(() => 0)
  const planned = byProduct((id) => country.resources.filter(({ product }) => product === id).reduce((total, item) => total + item.capacity, 0)
    + country.facilities.filter(({ industry }) => industry.recipe.output === id)
      .reduce((total, facility) => total + facility.capacity * facility.industry.recipe.yield, 0))
  const demand = byProduct((id) => {
    const foodOrService = ['wheat', 'maize', 'power', 'transport', 'housing'].includes(id)
    const base = Math.round(country.population / (foodOrService ? 42 : 155))
    const income = households.preferenceBps + fiscal.transfers * 5 - (fiscal.taxBps - 1800) / 4 - (policyRateBps - 600) / 3
    const market = markets[id]
    return curves(scale(scale(base, clamp(income, 4000, 18_000)), setting(market, shocks, id, 'demandBps')),
      planned[id], ratioBps(market.price, commodities[id].basePrice), market).demand
  })
  const capacity = byProduct((id) => {
    const market = markets[id]
    const cost = setting(market, shocks, id, 'costBps')
    const capacityBps = setting(market, shocks, id, 'supplyBps')
    const wanted = curves(0, 10_000, ratioBps(market.price, commodities[id].basePrice), market, cost).supply
    return scale(Math.min(capacityBps, wanted), businesses.productivityBps)
  })
  function add(product: Product, units: number) {
    supply[product] += units
    produced[product] += units
  }
  for (const resource of country.resources) add(resource.product, scale(resource.capacity, capacity[resource.product]))
  for (const { capacity: limit, industry: { recipe } } of country.facilities) {
    let runs = scale(limit, capacity[recipe.output])
    for (const product of products) {
      const units = recipe.inputs[product] ?? 0
      if (units > 0) runs = Math.min(runs, Math.floor(supply[product] / units))
    }
    for (const product of products) {
      const used = runs * (recipe.inputs[product] ?? 0)
      supply[product] -= used
      inputsUsed[product] += used
    }
    add(recipe.output, runs * recipe.yield)
  }

  const consumption = byProduct(() => 0)
  const government = byProduct(() => 0)
  const investment = byProduct(() => 0)
  const nextMarkets = byProduct((id) => {
    const market = markets[id]
    const good = commodities[id]
    const buyerDemand = demand[id]
    const publicDemand = id === 'housing' ? fiscal.purchases : id === 'components' ? fiscal.investment : 0
    const investmentDemand = id === 'components' || id === 'chips' ? scale(buyerDemand, businesses.investmentBps) : 0
    const available = supply[id]
    government[id] = Math.min(available, publicDemand)
    investment[id] = Math.min(available - government[id], investmentDemand)
    consumption[id] = Math.min(available - government[id] - investment[id], buyerDemand)
    const desired = publicDemand + investmentDemand + buyerDemand
    const shortage = Math.max(0, desired - available)
    const surplus = Math.max(0, available - desired)
    const pressure = clamp(1400 * (desired - available) / Math.max(1, desired, available), -1400, 1400)
    const cost = setting(market, shocks, id, 'costBps')
    const imported = pricePressure[id] ?? 0
    const inputCost = country.facilities.filter(({ industry }) => industry.recipe.output === id)
      .reduce((total, { industry }) => total + products.reduce((sum, item) => sum + (industry.recipe.inputs[item] ?? 0)
        * (ratioBps(markets[item].price, commodities[item].basePrice) - 10_000), 0), 0)
    const anchor = clamp(cost + importPressure / 4 + imported + inputCost / 6, 2500, 40_000)
    const drift = clamp(Math.round(pressure + (anchor - ratioBps(market.price, good.basePrice)) / 5), -1800, 1800)
    const adjusted = market.price + basisPoints(market.price, drift)
    const lower = market.floor ?? good.basePrice / 4n
    const upper = market.ceiling ?? good.basePrice * 4n
    const price = adjusted < lower ? lower : adjusted > upper ? upper : adjusted
    supply[id] = good.storable ? surplus : 0
    return { ...market, price, demand: desired + inputsUsed[id], supply: available + inputsUsed[id], produced: produced[id], shortage, surplus }
  })
  return { stocks: supply, produced, consumption, government, investment, nextMarkets }
}
