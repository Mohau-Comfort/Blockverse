import { useState } from 'react'
import { Card, cash, Form, Input, num, option, options, Select, Stats, text } from '../finance/controls'
import { commodities, products } from '../../engine/economics/scenario'
import { curves, ratioBps } from '../../engine/economics/markets'
import { addShock, setMarket, setProduction } from '../../engine/economics/world'
import type { CountryEconomy, Product, WorldSimulationState } from '../../engine/economics/types'

export type WorldAction = (action: (world: WorldSimulationState) => WorldSimulationState) => void
export const productOptions = products.map((id) => option(id, commodities[id].label))
export const numeric = (label: string, name: string, value: number | bigint) => <Input label={label} name={name} value={String(value)} numeric />

function MarketCurves({ economy, product }: { economy: CountryEconomy; product: Product }) {
  const [price, setPrice] = useState(10_000)
  const [demandChange, setDemand] = useState(100)
  const [supplyChange, setSupply] = useState(100)
  const market = economy.markets[product]
  const baseDemand = Math.round(Math.max(1, market.demand || economy.country.population / 155) * demandChange / 100)
  const baseSupply = Math.round(Math.max(1, market.supply || market.produced || 120) * supplyChange / 100)
  const topPrice = 25_000
  const points = Array.from({ length: 41 }, (_, index) => {
    const priceBps = 2500 + index * (topPrice - 2500) / 40
    return { priceBps, ...curves(baseDemand, baseSupply, priceBps, market) }
  })
  const lower = curves(baseDemand, baseSupply, 2500, market)
  const upper = curves(baseDemand, baseSupply, topPrice, market)
  const quantity = Math.max(1, lower.demand, upper.supply)
  const x = (units: number) => 54 + units * 380 / quantity
  const y = (bps: number) => 190 - (bps - 2500) * 165 / (topPrice - 2500)
  const line = (side: 'demand' | 'supply') => points.map(({ priceBps, [side]: units }) => x(units) + ',' + y(priceBps)).join(' ')
  const atPrice = curves(baseDemand, baseSupply, price, market)
  const equilibrium = Array.from({ length: 226 }, (_, i) => 2500 + 100 * i).find((step) => {
    const point = curves(baseDemand, baseSupply, step, market)
    return point.supply >= point.demand
  })
  return <>
    <figure className="fin-chart">
      <svg viewBox="0 0 450 230" role="img" aria-label="Illustrative supply and demand curves by price and quantity">
        <path d="M54 25V190H434" fill="none" stroke="#667f96" />
        <text x="54" y="18">Price</text><text x="386" y="215">Units</text>
        <line x1="54" x2="434" y1={y(price)} y2={y(price)} stroke="#7790a5" strokeDasharray="4 5" />
        <polyline points={line('supply')} fill="none" stroke="#ffc474" strokeWidth="3" />
        <polyline points={line('demand')} fill="none" stroke="#35d9ed" strokeWidth="3" />
        <circle cx={x(atPrice.demand)} cy={y(price)} r="5" fill="#35d9ed" />
        <circle cx={x(atPrice.supply)} cy={y(price)} r="5" fill="#ffc474" />
      </svg>
      <figcaption>Demand <span>Supply</span></figcaption>
    </figure>
    <div className="fin-fields econ-ranges">
      <label>Trial price ({price / 100}% of base)<input type="range" min="2500" max={topPrice} step="100" value={price} onChange={(event) => setPrice(Number(event.target.value))} /></label>
      <label>Demand curve ({demandChange}%)<input type="range" min="25" max="200" value={demandChange} onChange={(event) => setDemand(Number(event.target.value))} /></label>
      <label>Supply curve ({supplyChange}%)<input type="range" min="25" max="200" value={supplyChange} onChange={(event) => setSupply(Number(event.target.value))} /></label>
    </div>
    <Stats rows={[['Quantity demanded', atPrice.demand], ['Quantity supplied', atPrice.supply], ['Curve crossing', equilibrium ? equilibrium / 100 + '% of base' : 'Outside chart']]} />
    <p className="fin-muted">These chart controls let you test a price and shift the curves. Apply market settings below to change the economy.</p>
  </>
}

export default function EconomicsMarkets({ economy, product, select, action, busy }: {
  economy: CountryEconomy; product: Product; select: (id: Product) => void; action: WorldAction; busy: boolean
}) {
  const id = economy.country.id
  const market = economy.markets[product]
  const facility = economy.country.facilities.find(({ industry }) => industry.recipe.output === product)
  const capacity = facility?.capacity ?? economy.country.resources.find((resource) => resource.product === product)?.capacity ?? 0
  const base = commodities[product].basePrice
  return <>
    <Card title="Commodity and service markets">
      <Select label="Market product" name="product" value={product} onChange={(value) => select(value as Product)} items={productOptions} />
      <Stats rows={[['Price per model unit', cash(market.price, 'ZAR')], ['Produced', market.produced], ['Available volume', market.supply],
        ['Demand', market.demand], ['Shortage', market.shortage], ['Surplus', market.surplus],
        ['Inventory', commodities[product].storable ? economy.inventory[product] : 'Non-storable service']]} />
      <MarketCurves key={id + product} economy={economy} product={product} />
    </Card>
    <Card title="Market settings">
      <Form key={id + product} label="Apply market settings" disabled={busy} submit={(form) => action((world) => setMarket(world, id, product, {
        demandBps: num(form, 'demand') * 100, supplyBps: num(form, 'supply') * 100, costBps: num(form, 'cost') * 100,
        demandElasticityBps: num(form, 'elasticity') * 100, supplyElasticityBps: num(form, 'supply-elasticity') * 100,
        floor: base * BigInt(num(form, 'floor')) / 100n, ceiling: base * BigInt(num(form, 'ceiling')) / 100n,
      }))}>
        {numeric('Demand (% of baseline)', 'demand', market.demandBps / 100)}
        {numeric('Supply capacity (%)', 'supply', market.supplyBps / 100)}
        {numeric('Production cost (%)', 'cost', market.costBps / 100)}
        {numeric('Demand elasticity (%)', 'elasticity', market.demandElasticityBps / 100)}
        {numeric('Supply elasticity (%)', 'supply-elasticity', market.supplyElasticityBps / 100)}
        {numeric('Floor (% of base price)', 'floor', market.floor === undefined ? 25 : Math.round(ratioBps(market.floor, base) / 100))}
        {numeric('Ceiling (% of base price)', 'ceiling', market.ceiling === undefined ? 400 : Math.round(ratioBps(market.ceiling, base) / 100))}
      </Form>
      <Form key={'shock-' + id + product} label="Schedule market shock" disabled={busy} submit={(form) => action((world) => addShock(world, id, product,
        text(form, 'kind') as 'supplyBps' | 'demandBps' | 'costBps', num(form, 'change') * 100, num(form, 'period')))}>
        <Select label="Shock type" name="kind" items={[option('supplyBps', 'Supply disruption'), option('demandBps', 'Demand shift'), option('costBps', 'Production cost shock')]} />
        {numeric('Change (percentage points)', 'change', -60)}
        {numeric('Duration (months)', 'period', 3)}
      </Form>
    </Card>
    <Card title="Production capacity and inputs">
      {facility && <p>Each run produces {facility.industry.recipe.yield} units of {commodities[product].label} using {
        products.filter((item) => (facility.industry.recipe.inputs[item] ?? 0) > 0).map((item) => facility.industry.recipe.inputs[item] + ' ' + commodities[item].label).join(', ') || 'labour and capacity'
      }.</p>}
      <Form key={'production-' + id + product} label="Update production" disabled={busy} submit={(form) => action((world) => setProduction(world, id, product,
        num(form, 'capacity'), text(form, 'input') ? { product: text(form, 'input') as Product, quantity: num(form, 'units') } : undefined))}>
        {numeric(facility ? 'Monthly runs' : 'Monthly extraction capacity', 'capacity', capacity)}
        {facility && <><Select label="Recipe input to change" name="input" items={[option('', 'Keep inputs'), ...productOptions.filter(({ value }) => value !== product)]} />
          {numeric('Units used per run', 'units', 1)}</>}
      </Form>
      <p className="fin-muted">Production waits for required inputs. Electricity, transport and housing services cannot be stored.</p>
    </Card>
  </>
}

export const regimes = options(['floating', 'fixed', 'managed'])
