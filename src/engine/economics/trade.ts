import { dijkstra } from '../graph/dijkstra'
import { WeightedGraph } from '../graph/graph'
import { post, transferLegs, depositBalance, accountCurrency } from '../finance/banking'
import { cancelPendingPayment, quotePayment, submitPayment } from '../finance/payments'
import { advanceSimulation } from '../finance/simulation'
import { convert, rateFor } from '../finance/foreignExchange'
import { basisPoints, divideUp } from '../finance/money'
import { countries, commodities, products } from './scenario'
import { clamp } from './markets'
import type { Country, CountryId, Inventory, Product, Shipment, TradeTransaction, WorldSimulationState } from './types'

const corridors: readonly (readonly [CountryId, CountryId])[] = [
  ['za', 'gb'], ['za', 'ng'], ['za', 'sa'], ['za', 'au'], ['za', 'br'], ['ng', 'gb'],
  ['gb', 'us'], ['gb', 'de'], ['gb', 'fr'], ['de', 'fr'], ['de', 'ru'], ['fr', 'br'],
  ['us', 'br'], ['us', 'jp'], ['sa', 'in'], ['sa', 'de'], ['in', 'cn'], ['in', 'au'],
  ['ru', 'cn'], ['cn', 'jp'], ['jp', 'au'], ['au', 'cn'], ['ng', 'br'],
]
const radians = (degrees: number) => degrees * Math.PI / 180
function kilometres(from: Country, to: Country) {
  const half = Math.sin(radians(to.latitude - from.latitude) / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(radians(to.longitude - from.longitude) / 2) ** 2
  return Math.ceil(12_742 * Math.asin(Math.sqrt(Math.min(1, half))))
}
const location = new Map(countries.map((country) => [country.id, country]))
export const transportGraph = new WeightedGraph({
  directed: false,
  vertices: countries.map(({ id, name }) => ({ id, label: name, online: true })),
  edges: corridors.map(([from, to]) => {
    const distance = kilometres(location.get(from)!, location.get(to)!)
    return { id: from + '-' + to, from, to, enabled: true, weights: { distance, cost: Math.ceil(distance / 200), latency: 2 + Math.ceil(distance / 650) } }
  }),
})
export const businessAccount = (country: CountryId) => 'trade-business-' + country

export function restriction(state: WorldSimulationState, exporter: CountryId, importer: CountryId, product: Product, month: number) {
  return state.sanctions.find((policy) => {
    if (month < policy.starts || month >= policy.expires) return false
    const inbound = policy.from === importer && policy.against === exporter
    const outbound = policy.from === exporter && policy.against === importer
    if (policy.kind === 'export' ? !outbound : !inbound && !outbound) return false
    if (policy.product && policy.product !== product) return false
    if (policy.industry && policy.industry !== commodities[product].sector) return false
    if (policy.bank && policy.bank !== state.countries[policy.against].country.bank) return false
    return !(policy.humanitarian && (product === 'wheat' || product === 'maize'))
  })
}

export function quoteTrade(state: WorldSimulationState, exporter: CountryId, importer: CountryId, product: Product, requested: number) {
  if (exporter === importer || !Number.isSafeInteger(requested) || requested < 1 || requested > 200) {
    throw new Error('Choose different countries and a whole quantity between 1 and 200.')
  }
  if (restriction(state, exporter, importer, product, state.month)) throw new Error('Fictional trade or payment restrictions block this shipment.')
  const source = state.countries[exporter]
  const destination = state.countries[importer]
  const isService = product === 'transport'
  const recipe = isService ? source.country.facilities.find(({ industry }) => industry.recipe.output === product)?.industry.recipe : undefined
  const available = isService
    ? Math.max(0, source.markets.transport.surplus - state.shipments.filter(({ trade, status }) =>
      trade.exporter === exporter && trade.product === product && status === 'in-transit').reduce((sum, { trade }) => sum + trade.quantity, 0))
    : source.inventory[product]
  if (!available || (!commodities[product].storable && product !== 'transport')) throw new Error('No exportable stock or service capacity is available.')

  const route = dijkstra(transportGraph, exporter, importer, 'cost')
  if (route.total === null) throw new Error('No logistics path is open.')
  const days = route.pathEdges.reduce((sum, id) => sum + transportGraph.edge(id).weights.latency, 0)
  const tariff = state.tariffs.find((policy) => policy.exporter === exporter && policy.importer === importer && policy.product === product)
  const agreement = state.agreements.find(({ partners }) => partners.includes(exporter) && partners.includes(importer))
  const normal = tariff?.rateBps ?? 500
  const rate = agreement ? Math.min(normal, agreement.preferentialBps) : normal
  const dutyPerUnit = basisPoints(source.markets[product].price, rate) + (tariff?.fixed ?? 0n)
  const passed = basisPoints(dutyPerUnit, tariff?.passThroughBps ?? 6500)
  const demandLoss = Number(passed * 10_000n / source.markets[product].price)
    * destination.markets[product].demandElasticityBps / 10_000
  const already = state.shipments.filter(({ period, trade, status }) => status !== 'rejected' && period === state.month
    && trade.importer === importer && trade.exporter === exporter && trade.product === product).reduce((sum, { trade }) => sum + trade.quantity, 0)
  const quantity = Math.min(available, (tariff?.quota ?? 2000) - already, Math.floor(requested * clamp(1 - demandLoss / 10_000, 0, 1)))
  if (quantity < 1) throw new Error('The quota or simulated demand leaves no units for this order.')
  const serviceInputs: Partial<Record<Product, number>> = {}
  if (recipe) {
    for (const item of products) {
      const required = Math.ceil(quantity / recipe.yield) * (recipe.inputs[item] ?? 0)
      if (required && source.inventory[item] < required) throw new Error('The service exporter lacks reservable production inputs.')
      if (required) serviceInputs[item] = required
    }
  }
  const listValue = source.markets[product].price * BigInt(quantity)
  const duty = dutyPerUnit * BigInt(quantity)
  const value = listValue - (dutyPerUnit - passed) * BigInt(quantity)
  if (value < 1n) throw new Error('Absorbing this duty leaves the exporter with no positive invoice value.')
  const shipping = isService ? 0n : BigInt(route.total) * BigInt(quantity)
  const insurance = isService ? 0n : divideUp(value, 100n)
  const { market } = state.finance.rail
  const currency = destination.country.currency
  const invoice = convert({ currency: 'ZAR', minor: value }, rateFor(market, 'ZAR', currency))
  const landed = value + shipping + insurance + duty
  const charges = convert({ currency: 'ZAR', minor: landed - value }, rateFor(market, 'ZAR', currency))
  const dutyMinor = convert({ currency: 'ZAR', minor: duty }, rateFor(market, 'ZAR', currency)).minor
  return { exporter, importer, product, quantity, value, shipping, insurance, duty, dutyMinor, landed, invoice, charges,
    serviceInputs: isService ? serviceInputs : undefined,
    route: { countries: route.path, edges: route.pathEdges, days: isService ? 1 : days } }
}

export function cargo(trade: TradeTransaction): Readonly<Partial<Inventory>> {
  return commodities[trade.product].storable ? { [trade.product]: trade.quantity } : trade.serviceInputs ?? {}
}

function moveStock(stock: Inventory, parcel: Readonly<Partial<Inventory>>, sign: 1 | -1) {
  const inventory = { ...stock }
  for (const product of products) inventory[product] += sign * (parcel[product] ?? 0)
  return inventory
}

export function dispatchTrade(state: WorldSimulationState, exporter: CountryId, importer: CountryId, product: Product, quantity: number): WorldSimulationState {
  const { charges, ...quote } = quoteTrade(state, exporter, importer, product, quantity)
  const id = 'trade-' + (state.shipments.length + 1)
  const trade = { ...quote, id }
  const from = businessAccount(importer)
  const to = businessAccount(exporter)
  const finance = state.finance
  const instruction = { id, from, to, amount: trade.invoice.minor, metric: 'cost' as const, blocked: false }
  const payment = quotePayment(finance.world, finance.rail, instruction)
  const day = finance.world.tick + Math.max(payment.days, trade.route.days)
  const arrives = state.month + Math.ceil((day - finance.world.tick) / 30)
  // Keep funds for all charges unavailable until delivery, in a separate reservation.
  const held = finance.world.holds.get(from) ?? 0n
  if (depositBalance(finance.world, from) - held < payment.sent.minor + payment.fee.minor + charges.minor) {
    throw new Error('The importing business cannot fund the invoice and charges.')
  }
  const world = { ...finance.world, holds: new Map(finance.world.holds).set(from, held + charges.minor) }
  const submitted = submitPayment(world, finance.rail, instruction, finance.world.tick + (arrives * 30 - state.month * 30))
  if (submitted.payment.status !== 'pending') throw new Error(submitted.payment.reason ?? 'Trade payment was rejected.')
  const source = state.countries[exporter]
  const countries = { ...state.countries, [exporter]: { ...source, inventory: moveStock(source.inventory, cargo(trade), -1) } }
  const shipment: Shipment = { trade, period: state.month, arrives, status: 'in-transit' }
  return { ...state, countries, shipments: [...state.shipments, shipment],
    finance: { ...finance, world: submitted.world, rail: submitted.rail },
    events: [...state.events.slice(-79), { month: state.month, type: 'shipment' as const, shipment: id, message: id + ' dispatched. Invoice reserved.' }],
    charges: new Map(state.charges).set(id, charges.minor) }
}

export function progressTrade(state: WorldSimulationState, month: number) {
  let finance = state.finance
  for (const { trade, status } of state.shipments) {
    if (status !== 'in-transit' || !restriction(state, trade.exporter, trade.importer, trade.product, state.month)) continue
    const canceled = cancelPendingPayment(finance.world, finance.rail, trade.id, 'Fictional restrictions prevented trade settlement.')
    finance = { ...finance, ...canceled }
  }
  finance = advanceSimulation(finance, 30)
  const countries = { ...state.countries }
  const shipments = [...state.shipments]
  const delivered: Shipment[] = []
  const events = [...state.events]
  const charges = new Map(state.charges)
  for (const [index, current] of shipments.entries()) {
    if (current.status !== 'in-transit') continue
    const { trade } = current
    const payment = finance.rail.payments.find(({ instruction }) => instruction.id === trade.id)
    if (!payment || payment.status === 'pending') continue
    const account = businessAccount(trade.importer)
    const amount = charges.get(trade.id) ?? 0n
    const world = { ...finance.world, holds: new Map(finance.world.holds).set(account, (finance.world.holds.get(account) ?? 0n) - amount) }
    charges.delete(trade.id)
    if (payment.status === 'settled' && amount > 0n) {
      const currency = accountCurrency(world, account)
      finance = { ...finance, world: post(world, trade.id + ' logistics, insurance and duties paid to domestic clearing.', transferLegs(world, account, 'fx-' + currency, amount)) }
    } else {
      finance = { ...finance, world }
    }
    const settled = payment.status === 'settled'
    const country = settled ? trade.importer : trade.exporter
    const economy = countries[country]
    if (!settled || commodities[trade.product].storable) {
      countries[country] = { ...economy, inventory: moveStock(economy.inventory, cargo(trade), 1) }
    }
    const shipment: Shipment = { ...current, status: settled ? 'delivered' : 'rejected', reason: payment.reason, reference: payment.reference }
    shipments[index] = shipment
    if (settled) delivered.push(shipment)
    events.push({ month, type: 'shipment', shipment: trade.id, message: trade.id + (settled ? ' delivered and settled.' : ' rejected. ' + (payment.reason ?? 'Payment failed.')) })
  }
  return { ...state, countries, shipments, delivered, finance, events: events.slice(-80), charges }
}

export function frozenDeposits(state: WorldSimulationState, country: CountryId) {
  if (!state.sanctions.some((rule) => rule.against === country && rule.kind === 'freeze' && rule.starts <= state.month && rule.expires > state.month)) return 0n
  return depositBalance(state.finance.world, businessAccount(country))
}
