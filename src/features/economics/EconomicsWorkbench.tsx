import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Globe2 } from 'lucide-react'
import { GeographicGlobePanel } from '../../components/globe/GlobePanel'
import { arcPoints, type GlobeRoute } from '../../components/globe/globeGeometry'
import type { GlobeNetwork } from '../../components/globe/globeNetwork'
import { defaultLayers, describeGlobeEvent, type GlobeEvent } from '../../data/globe'
import { countries } from '../../engine/economics/scenario'
import { INDEX } from '../../engine/finance/inflation'
import { advanceEconomy, createEconomy } from '../../engine/economics/world'
import type { CountryId, EconomicSnapshot, Product, Shipment, WorldSimulationState } from '../../engine/economics/types'
import { Card, cash, percent, Select, Stats } from '../finance/controls'
import EconomicsMarkets from './EconomicsMarkets'
import EconomicsTrade, { countryOptions } from './EconomicsTrade'
import EconomicsPolicy from './EconomicsPolicy'
import '../finance/finance.css'
import './economics.css'

const hubs = countries.map(({ id, name, currency, latitude, longitude }) => ({ id, name, country: name, currency, latitude, longitude }))
const hubAt = new Map(hubs.map((hub) => [hub.id, hub]))
const worldNodes = new Map(hubs.map(({ id, name }) => [id, { label: name, online: true }]))
const panels = [['overview', 'World overview'], ['markets', 'Markets'], ['trade', 'Trade and restrictions'], ['policy', 'Policy and labour']] as const
type Panel = (typeof panels)[number][0]

function globeNetwork(shipments: readonly Shipment[], focus: string): GlobeNetwork {
  const edges: GlobeRoute[] = []
  const highlighted = new Set<string>()
  let activeEdge: string | undefined
  const recent = shipments.slice(-8)
  const inspected = shipments.find(({ trade }) => trade.id === focus)
  if (inspected && !recent.includes(inspected)) recent.push(inspected)
  for (const { trade, status } of recent) {
    for (const [index, id] of trade.route.countries.slice(1).entries()) {
      const from = hubAt.get(trade.route.countries[index] as CountryId)!
      const to = hubAt.get(id as CountryId)!
      const key = trade.id + '-' + index
      edges.push({ id: key, from, to, points: arcPoints(from, to), directed: true, available: status !== 'rejected' })
      if (trade.id !== focus || status === 'rejected') continue
      highlighted.add(key)
      if (status === 'in-transit' && !activeEdge) activeEdge = key
    }
  }
  return { purpose: 'trade', routes: edges, nodes: worldNodes, path: new Set(), visited: new Set(), pathEdges: highlighted, activeEdge, animateActive: !!activeEdge }
}

function CountryIndicators({ snapshot, advanced }: { snapshot?: EconomicSnapshot; advanced: boolean }) {
  if (!snapshot) return <p>Advance one month to measure production and see the first price and employment readings.</p>
  const values = snapshot.current
  return <>
    <Stats rows={[
      ['Nominal GDP', cash(snapshot.nominal, 'ZAR')], ['Real GDP at base prices', cash(snapshot.real, 'ZAR')],
      ['Monthly real GDP growth', snapshot.growthBps === null ? 'Needs a prior month' : percent(snapshot.growthBps)],
      ['GDP per model person', cash(snapshot.perCapita, 'ZAR')], ['Real output per worker', cash(snapshot.productivity, 'ZAR')],
      ['CPI (base = 100)', (Number(snapshot.cpi) * 100 / Number(INDEX)).toFixed(2)],
      ['Monthly CPI change', percent(snapshot.inflationBps)], ['Unemployment', percent(snapshot.unemploymentBps)],
      ['Trade balance', cash(snapshot.tradeBalance, 'ZAR')],
    ]} />
    {advanced && <details><summary>GDP expenditure accounts</summary>
      <Stats rows={[
        ['Consumption (C)', cash(values.consumption, 'ZAR')], ['Investment and inventories (I)', cash(values.investment, 'ZAR')],
        ['Business investment', cash(values.businessInvestment, 'ZAR')], ['Inventory change and valuation', cash(values.inventories, 'ZAR')],
        ['Public purchases (G)', cash(values.government, 'ZAR')], ['Government consumption', cash(values.publicConsumption, 'ZAR')],
        ['Public investment', cash(values.publicInvestment, 'ZAR')], ['Exports (X)', cash(values.exports, 'ZAR')], ['Imports (M)', cash(values.imports, 'ZAR')],
      ]} />
    </details>}
  </>
}

export default function EconomicsWorkbench({ session, onChange, onEvent, mainRef, advanced }: {
  session: WorldSimulationState | null; onChange: (value: WorldSimulationState) => void
  onEvent: (message: string) => void; mainRef: RefObject<HTMLElement | null>; advanced: boolean
}) {
  const [baseline] = useState(() => session ?? createEconomy())
  const world = session ?? baseline
  const [country, setCountry] = useState<CountryId>('za')
  const [product, setProduct] = useState<Product>('platinum')
  const [panel, setPanel] = useState<Panel>('overview')
  const [focus, setFocus] = useState('')
  const [layers, setLayers] = useState(defaultLayers)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const mounted = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const latest = world.shipments.at(-1)?.trade.id ?? ''
  const shown = focus || latest
  const economy = world.countries[country]
  const network = useMemo(() => globeNetwork(world.shipments, shown), [world.shipments, shown])

  useEffect(() => {
    mounted.current = true
    heading.current?.focus()
    return () => { mounted.current = false }
  }, [])

  function commit(next: WorldSimulationState) {
    onChange(next)
    for (const event of next.events) {
      if (!world.events.includes(event)) onEvent('Simulated month ' + event.month + ' · ' + event.message)
    }
    const newShipment = next.shipments.at(-1)?.trade.id
    if (newShipment && newShipment !== latest) setFocus(newShipment)
  }
  function act(action: (state: WorldSimulationState) => WorldSimulationState) {
    if (!lock.current) commit(action(world))
  }
  async function step() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const next = await advanceEconomy(world)
      if (mounted.current) commit(next)
    } catch (problem) {
      if (mounted.current) setError(problem instanceof Error ? problem.message : 'The period could not close.')
    } finally {
      lock.current = false
      if (mounted.current) setBusy(false)
    }
  }
  const globeEvent = useCallback((event: GlobeEvent) => onEvent(describeGlobeEvent(event)), [onEvent])

  return <>
    <main id="workspace" className="workspace fin-workspace econ-workspace" ref={mainRef} tabIndex={-1}>
      <header className="fin-intro">
        <p className="eyebrow"><Globe2 size={16} /> Simulated world economy</p>
        <h1 tabIndex={-1} ref={heading}>Global Trade and Sanctions</h1>
        <p>Change policies, book shipments and follow how a shock moves through fictional economies on a real map.</p>
      </header>
      <section className="panel fin-clock" aria-label="World simulation clock">
        <p><strong>Month {world.month}</strong><span>30 model days per month</span></p>
        <button type="button" className="fin-primary" disabled={busy || world.month === 120} onClick={() => void step()}>{busy ? 'Closing month…' : 'Advance one month'}</button>
      </section>
      {error && <p className="fin-error" role="alert">{error}</p>}
      <div className="fin-tabs" role="group" aria-label="World economy sections">
        {panels.map(([id, label]) => <button type="button" aria-pressed={panel === id} key={id} onClick={() => setPanel(id)}>{label}</button>)}
      </div>
      {(panel === 'overview' || panel === 'trade') && <GeographicGlobePanel
        city={hubAt.get(country)!} hubs={hubs} network={network} layers={layers}
        onSelect={(hub) => { setCountry(hub.id); globeEvent({ type: 'city-selected', name: hub.name }) }}
        onEvent={globeEvent} onToggle={(layer) => {
          const enabled = !layers[layer]
          setLayers({ ...layers, [layer]: enabled })
          globeEvent({ type: 'layer-changed', layer, enabled })
        }} />}
      {panel === 'overview' && <>
        <Card title={economy.country.name + ' indicators'} tag="Fictional statistics">
          <CountryIndicators snapshot={economy.history.at(-1)} advanced={advanced} />
        </Card>
        <Card title="World comparison" tag="Fictional statistics">
          <div className="fin-table"><table>
            <thead><tr><th scope="col">Economy</th><th scope="col">Real GDP</th><th scope="col">CPI change</th><th scope="col">Jobless rate</th><th scope="col">Trade balance</th></tr></thead>
            <tbody>{hubs.map(({ id, name }) => {
              const snapshot = world.countries[id].history.at(-1)
              return <tr key={id}><th scope="row"><button type="button" aria-pressed={id === country} onClick={() => setCountry(id)}>{name}</button></th>
                <td>{snapshot ? cash(snapshot.real, 'ZAR') : '—'}</td><td>{snapshot ? percent(snapshot.inflationBps) : '—'}</td>
                <td>{snapshot ? percent(snapshot.unemploymentBps) : '—'}</td><td>{snapshot ? cash(snapshot.tradeBalance, 'ZAR') : '—'}</td></tr>
            })}</tbody>
          </table></div>
        </Card>
      </>}
      {panel === 'markets' && <EconomicsMarkets economy={economy} product={product} select={setProduct} action={act} busy={busy} />}
      {panel === 'trade' && <EconomicsTrade world={world} busy={busy} action={act} focus={shown} onFocus={setFocus} />}
      {panel === 'policy' && <EconomicsPolicy world={world} economy={economy} action={act} busy={busy} />}
    </main>
    <aside className="inspector econ-inspector" aria-label="World economy inspector">
      <Card title="Inspect an economy">
        <Select label="Country" name="country" items={countryOptions} value={country} onChange={(value) => setCountry(value as CountryId)} />
        <Stats rows={[['Region', economy.country.region], ['Currency', economy.country.currency], ['Population', economy.country.population]]} />
      </Card>
      <Card title="Try a trade shock">
        <p>Book a shipment from South Africa to Japan. Apply a restriction before delivery and advance one month at a time. Compare the shipment, bank settlement and each country’s trade balance.</p>
      </Card>
      <Card title="Model assumptions">
        <p>All balances, policies and statistics are fictional. GDP uses common ZAR model prices for comparison. Countries can specialise in output with lower opportunity costs, then exchange with partners.</p>
        <p>Trade balances show the difference between exports and imports. Their effect depends on what is financed, produced and consumed.</p>
        <p>The macro sandbox uses its own clock and account balances. Delivered trade receipts have a Merkle commitment for audit.</p>
      </Card>
    </aside>
  </>
}
