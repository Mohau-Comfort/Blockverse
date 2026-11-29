import { createSimulation } from '../finance/simulation'
import { accountCurrency, cashMovement, issueNotes, major, openAccount } from '../finance/banking'
import { announcePolicy, policyAt } from '../finance/centralBank'
import { shockFx, rateFor, convert } from '../finance/foreignExchange'
import type { CurrencyCode } from '../finance/money'
import { sovereignOpening } from '../finance/sovereign'
import { sha256 } from '../blockchain/crypto'
import { merkleTree } from '../blockchain/merkle'
import { measureEconomy } from './indicators'
import { byProduct, commodities, countries, countryIds, agreements } from './scenario'
import { clamp, ratioBps } from './markets'
import { businessAccount, progressTrade } from './trade'
import type { CountryEconomy, CountryId, EconomicEvent, EconomicShock, Market, Product, SanctionsPolicy, Shipment, TariffPolicy, WorldSimulationState } from './types'

export function createEconomy(): WorldSimulationState {
  const finance = createSimulation()
  let financeWorld = finance.world
  const profiles = Object.fromEntries(countries.map((country) => {
    const id = businessAccount(country.id)
    financeWorld = openAccount(financeWorld, { id, owner: 'horizon', bank: country.bank, kind: 'current' })
    const initial = convert({ currency: 'ZAR', minor: 30_000_000n }, rateFor(finance.rail.market, 'ZAR', accountCurrency(financeWorld, id))).minor
    financeWorld = cashMovement(issueNotes(financeWorld, id, initial), id, initial, 'deposit')
    const force = Math.round(country.population * country.workingAgeBps * 7200 / 100_000_000)
    const employed = Math.round(force * 0.91)
    const scenario: CountryEconomy = {
      country,
      households: { preferenceBps: 10_000, participationBps: 7200 },
      businesses: { investmentBps: 2000, productivityBps: 10_000 },
      markets: byProduct((product) => ({
        price: commodities[product].basePrice, demand: 0, supply: 0, produced: 0, shortage: 0, surplus: 0,
        demandBps: 10_000, supplyBps: 10_000, costBps: 10_000, demandElasticityBps: 8000, supplyElasticityBps: 6000,
      })),
      inventory: byProduct((product) => commodities[product].storable ? (country.resources.find((item) => item.product === product)?.capacity ?? 0) : 0),
      labour: { force, employed, target: employed, responseMonths: 3, skillsGap: 0, wage: major(400n, 'ZAR'),
        sectors: { extraction: 0, agriculture: 0, manufacturing: 0, services: employed } },
      fiscal: { purchases: 45, investment: 22, transfers: 30, taxBps: 1800 },
      treasury: sovereignOpening(country.treasury, country.currency,
        convert({ currency: 'ZAR', minor: 25_000_000n }, rateFor(finance.rail.market, 'ZAR', country.currency)).minor),
      reserves: major(30_000n, 'USD'),
      fxMode: country.currency === 'ZAR' ? 'fixed' : 'floating', confidenceBps: 0, capitalFlowBps: 0, history: [],
    }
    return [country.id, scenario]
  })) as Record<CountryId, CountryEconomy>
  return { month: 0, countries: profiles, finance: { ...finance, world: financeWorld }, shipments: [], tariffs: [], sanctions: [], shocks: [], agreements, events: [], audits: [], charges: new Map() }
}

export function withEvent(state: WorldSimulationState, event: Omit<Extract<EconomicEvent, { type: 'policy' | 'shock' | 'period' }>, 'month'>) {
  return { ...state, events: [...state.events.slice(-79), { ...event, month: state.month }] }
}

function whole(value: number, low: number, high: number) {
  if (!Number.isSafeInteger(value) || value < low || value > high) throw new Error('Enter a whole number between ' + low + ' and ' + high + '.')
  return value
}
type MarketSettings = Pick<Market, 'demandBps' | 'supplyBps' | 'costBps' | 'demandElasticityBps' | 'supplyElasticityBps' | 'floor' | 'ceiling'>
export function setMarket(state: WorldSimulationState, id: CountryId, product: Product, changes: MarketSettings) {
  whole(changes.demandBps, 1000, 30_000)
  whole(changes.supplyBps, 1000, 30_000)
  whole(changes.costBps, 1000, 30_000)
  whole(changes.demandElasticityBps, 0, 20_000)
  whole(changes.supplyElasticityBps, 0, 20_000)
  const base = commodities[product].basePrice
  if ((changes.floor !== undefined && (changes.floor < base / 4n || changes.floor > base * 4n))
    || (changes.ceiling !== undefined && (changes.ceiling < base / 4n || changes.ceiling > base * 4n))
    || (changes.floor !== undefined && changes.ceiling !== undefined && changes.floor > changes.ceiling)) throw new Error('Use price bounds from 25% to 400% of base price, with the floor at or below the ceiling.')
  const economy = state.countries[id]
  return withEvent({ ...state, countries: { ...state.countries, [id]: { ...economy,
    markets: { ...economy.markets, [product]: { ...economy.markets[product], ...changes } },
  } } }, { type: 'policy', message: economy.country.name + ' market settings applied.' })
}

export function addShock(state: WorldSimulationState, id: CountryId, product: Product, kind: EconomicShock['kind'], bps: number, months: number) {
  whole(bps, -20_000, 20_000)
  whole(months, 1, 24)
  return withEvent({ ...state, shocks: [...state.shocks, { country: id, product, kind, bps, expires: state.month + months }] },
    { type: 'shock', message: state.countries[id].country.name + ' ' + commodities[product].label + ' shock scheduled.' })
}

export function setTariff(state: WorldSimulationState, policy: TariffPolicy) {
  if (policy.importer === policy.exporter) throw new Error('Select two different trade partners.')
  whole(policy.rateBps, 0, 20_000)
  whole(policy.quota, 0, 10_000)
  whole(policy.passThroughBps, 0, 10_000)
  if (policy.fixed < 0n || policy.fixed > 10_000n) throw new Error('Fixed duty must be between ZAR 0 and 100 per unit.')
  const tariffs = state.tariffs.filter(({ exporter, importer, product }) => exporter !== policy.exporter || importer !== policy.importer || product !== policy.product)
  return withEvent({ ...state, tariffs: [...tariffs, { ...policy }] }, { type: 'policy', message: 'Bilateral duties and quota changed.' })
}

export function setRestriction(state: WorldSimulationState, policy: Omit<SanctionsPolicy, 'id' | 'starts' | 'expires'>, months: number) {
  whole(months, 1, 36)
  if (policy.from === policy.against) throw new Error('Choose two different countries.')
  const same = state.sanctions.filter((rule) => rule.from !== policy.from || rule.against !== policy.against || rule.kind !== policy.kind)
  const id = policy.from + '-' + policy.against + '-' + policy.kind
  return withEvent({ ...state, sanctions: [...same, { ...policy, id, starts: state.month, expires: state.month + months }] },
    { type: 'policy', message: 'Fictional ' + policy.kind + ' restriction activated.' })
}
export function removeRestriction(state: WorldSimulationState, id: string) {
  return withEvent({ ...state, sanctions: state.sanctions.filter((rule) => rule.id !== id) },
    { type: 'policy', message: 'Fictional restriction removed.' })
}

export function setFiscal(state: WorldSimulationState, id: CountryId, fiscal: CountryEconomy['fiscal']) {
  whole(fiscal.taxBps, 0, 6000)
  whole(fiscal.purchases, 0, 1500)
  whole(fiscal.investment, 0, 1500)
  whole(fiscal.transfers, 0, 1500)
  const economy = state.countries[id]
  return withEvent({ ...state, countries: { ...state.countries, [id]: { ...economy, fiscal: { ...fiscal } } } },
    { type: 'policy', message: economy.country.name + ' fiscal settings applied.' })
}

export function setProduction(state: WorldSimulationState, id: CountryId, product: Product, capacity: number,
  input?: { product: Product; quantity: number }) {
  whole(capacity, 0, 20_000)
  const economy = state.countries[id]
  const country = economy.country
  const facility = country.facilities.find(({ industry }) => industry.recipe.output === product)
  if (input && (!facility || input.product === product || !Number.isSafeInteger(input.quantity) || input.quantity < 0 || input.quantity > 12)) {
    throw new Error('Choose a different recipe input and a quantity between 0 and 12.')
  }
  if (!facility && !commodities[product].storable) throw new Error('This service has no configurable facility.')
  const resources = facility ? country.resources : [...country.resources.filter((item) => item.product !== product), { product, capacity }]
  const facilities = country.facilities.map((item) => item !== facility ? item : {
    ...item, capacity, industry: { ...item.industry, recipe: { ...item.industry.recipe,
      inputs: input ? { ...item.industry.recipe.inputs, [input.product]: input.quantity } : item.industry.recipe.inputs } },
  })
  return withEvent({ ...state, countries: { ...state.countries, [id]: { ...economy, country: { ...country, resources, facilities } } } },
    { type: 'policy', message: country.name + ' capacity and recipe updated.' })
}

export function setLabour(state: WorldSimulationState, id: CountryId, settings: {
  population: number; participationBps: number; productivityBps: number; responseMonths: number
  workingAgeBps?: number; employed?: number; preferenceBps?: number; investmentBps?: number
}) {
  const population = whole(settings.population, 100, 100_000)
  const participationBps = whole(settings.participationBps, 100, 10_000)
  const productivityBps = whole(settings.productivityBps, 1000, 20_000)
  const economy = state.countries[id]
  const workingAgeBps = whole(settings.workingAgeBps ?? economy.country.workingAgeBps, 100, 10_000)
  const force = Math.max(1, Math.round(population * workingAgeBps * participationBps / 100_000_000))
  const employed = settings.employed === undefined ? Math.min(force, economy.labour.employed) : whole(settings.employed, 0, force)
  return withEvent({ ...state, countries: { ...state.countries, [id]: { ...economy, country: { ...economy.country, population, workingAgeBps },
    households: { participationBps, preferenceBps: whole(settings.preferenceBps ?? economy.households.preferenceBps, 1000, 20_000) },
    businesses: { productivityBps, investmentBps: whole(settings.investmentBps ?? economy.businesses.investmentBps, 0, 10_000) },
    labour: { ...economy.labour, force, employed, target: Math.min(force, economy.labour.target), responseMonths: whole(settings.responseMonths, 1, 24) },
  } } }, { type: 'policy', message: economy.country.name + ' labour and productivity settings applied.' })
}

export function setMonetary(state: WorldSimulationState, id: CountryId, fxMode: CountryEconomy['fxMode'], rate: number, delay: number,
  confidenceBps: number, capitalFlowBps: number) {
  const currency = state.countries[id].country.currency
  whole(confidenceBps, -5000, 5000)
  whole(capitalFlowBps, -5000, 5000)
  const world = announcePolicy(state.finance.world, currency, rate, delay, 1)
  const countries = { ...state.countries }
  for (const partner of countryIds) {
    const economy = countries[partner]
    if (economy.country.currency === currency) countries[partner] = { ...economy, confidenceBps, capitalFlowBps, fxMode: currency === 'ZAR' ? 'fixed' : fxMode }
  }
  return withEvent({ ...state, countries, finance: { ...state.finance, world } },
    { type: 'policy', message: currency + ' monetary authority announced a policy change.' })
}

function updateFx(state: WorldSimulationState, delivered: readonly Shipment[], before: readonly Shipment[]) {
  const economies = { ...state.countries }
  const { world, rail } = state.finance
  let { market } = rail
  const applied = new Set<CurrencyCode>()
  for (const id of countryIds) {
    const profile = economies[id]
    const currency = profile.country.currency
    if (currency === 'ZAR' || applied.has(currency) || profile.fxMode === 'fixed') continue
    applied.add(currency)
    const members = countryIds.filter((member) => economies[member].country.currency === currency)
    const flow = delivered.reduce((total, { trade }) => total
      + (members.includes(trade.exporter) ? trade.value : 0n) - (members.includes(trade.importer) ? trade.value : 0n), 0n)
    const failed = state.shipments.filter(({ status, trade }, index) => status === 'rejected' && before[index]?.status === 'in-transit'
      && (members.includes(trade.exporter) || members.includes(trade.importer))).length
    const normal = members.reduce((total, member) => total + (economies[member].history.at(-1)?.nominal ?? 0n), 0n)
    const rates = policyAt(world, currency).effective - policyAt(world, 'ZAR').effective
    const reserves = members.reduce((total, member) => total + economies[member].reserves, 0n)
    let pressure = Math.round(clamp((normal > 0n ? ratioBps(flow, normal) / 4 : 0) + rates / 14
      + profile.capitalFlowBps / 8 + profile.confidenceBps / 12 - failed * 60, -700, 700))
    if (profile.fxMode === 'managed' && pressure < 0 && reserves > 0n) {
      const intervention = members.reduce((total, member) => {
        const economy = economies[member]
        const budget = BigInt(-pressure) * 100n
        const used = economy.reserves < budget ? economy.reserves : budget
        economies[member] = { ...economy, reserves: economy.reserves - used }
        return total + used
      }, 0n)
      pressure += Math.min(-pressure, Math.floor(Number(intervention) / 200))
    } else if (profile.fxMode === 'managed' && pressure > 0) {
      for (const member of members) {
        const economy = economies[member]
        economies[member] = { ...economy, reserves: economy.reserves + BigInt(pressure) * 50n }
      }
      pressure = Math.ceil(pressure / 2)
    }
    if (pressure) market = shockFx(market, currency, -pressure, world.tick)
  }
  return { ...state, countries: economies, finance: { ...state.finance, rail: { ...rail, market } } }
}

export async function advanceEconomy(state: WorldSimulationState): Promise<WorldSimulationState> {
  if (state.month >= 120) throw new Error('This scenario supports up to 120 simulated months.')
  const month = state.month + 1
  const step = progressTrade(state, month)
  const { delivered, ...next } = step
  const economies = { ...next.countries }
  for (const id of countryIds) economies[id] = measureEconomy(state.countries[id], economies[id], next, delivered, state.shipments, month)
  const audits = await Promise.all(delivered.map(async ({ trade, reference }) => {
    const receipt = JSON.stringify(['blockverse/trade/v1', trade.id, trade.exporter, trade.importer, trade.product, trade.quantity, trade.value.toString(), reference])
    const tree = await merkleTree([await sha256(receipt)])
    return { shipment: trade.id, payment: reference!, digest: tree.root }
  }))
  return withEvent(updateFx({ ...next, countries: economies, month, shocks: next.shocks.filter(({ expires }) => expires > month),
    audits: [...state.audits, ...audits] }, delivered, state.shipments), { type: 'period', message: 'World economy closed month ' + month + '.' })
}
