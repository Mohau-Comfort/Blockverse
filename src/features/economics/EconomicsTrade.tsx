import { useMemo, useState } from 'react'
import { Card, cash, Form, num, option, Select, Stats, text } from '../finance/controls'
import { countries, commodities } from '../../engine/economics/scenario'
import { dispatchTrade, quoteTrade } from '../../engine/economics/trade'
import { removeRestriction, setRestriction, setTariff } from '../../engine/economics/world'
import { numeric, productOptions, type WorldAction } from './EconomicsMarkets'
import type { CountryId, Product, SanctionsPolicy, WorldSimulationState } from '../../engine/economics/types'

export const countryOptions = countries.map(({ id, name }) => option(id, name))

export default function EconomicsTrade({ world, action, busy, focus, onFocus }: {
  world: WorldSimulationState; action: WorldAction; busy: boolean; focus: string; onFocus: (id: string) => void
}) {
  const [exporter, setExporter] = useState<CountryId>('za')
  const [importer, setImporter] = useState<CountryId>('jp')
  const [product, setProduct] = useState<Product>('platinum')
  const [quantity, setQuantity] = useState('30')
  const policy = world.tariffs.find((rule) => rule.exporter === exporter && rule.importer === importer && rule.product === product)
  const preview = useMemo(() => {
    try { return { quote: quoteTrade(world, exporter, importer, product, Number(quantity)) } }
    catch (problem) { return { error: problem instanceof Error ? problem.message : 'No trade quote is available.' } }
  }, [world, exporter, importer, product, quantity])
  const selected = world.shipments.find(({ trade }) => trade.id === focus)
  return <>
    <Card title="Book an international shipment" tag="Simulated order">
      <Form label="Dispatch shipment" disabled={busy || !preview.quote} submit={() => action((state) => dispatchTrade(state, exporter, importer, product, Number(quantity)))}>
        <Select label="Exporter" name="exporter" value={exporter} onChange={(value) => setExporter(value as CountryId)} items={countryOptions} />
        <Select label="Importer" name="importer" value={importer} onChange={(value) => setImporter(value as CountryId)} items={countryOptions} />
        <Select label="Traded product" name="product" value={product} onChange={(value) => setProduct(value as Product)} items={productOptions} />
        <label>Requested model units<input name="quantity" type="number" min="1" max="200" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /></label>
      </Form>
      {preview.quote ? <>
        <Stats rows={[['Order units after tariff response', preview.quote.quantity], ['Invoice', cash(preview.quote.invoice.minor, preview.quote.invoice.currency)],
          ['Freight', cash(preview.quote.shipping, 'ZAR')], ['Insurance', cash(preview.quote.insurance, 'ZAR')], ['Customs duty', cash(preview.quote.duty, 'ZAR')],
          ['Landed cost before bank fees', cash(preview.quote.landed, 'ZAR')], ['Transport days', preview.quote.route.days]]} />
        <p className="fin-route">{preview.quote.route.countries.map((id) => world.countries[id as CountryId].country.name).join(' → ')}</p>
      </> : <p className="fin-muted" aria-live="polite">{preview.error}</p>}
      <p className="fin-muted">Advance the clock to settle the invoice and receive the goods. Try South African platinum or Australian iron ore to compare specialisation.</p>
    </Card>
    <Card title="Customs and trade agreements">
      <Form key={exporter + importer + product} label="Apply bilateral tariff and quota" disabled={busy} submit={(form) => action((state) => setTariff(state, {
        exporter, importer, product, rateBps: num(form, 'rate') * 100, fixed: BigInt(num(form, 'fixed')), quota: num(form, 'quota'),
        passThroughBps: num(form, 'through') * 100,
      }))}>
        {numeric('Import tariff (%)', 'rate', (policy?.rateBps ?? 500) / 100)}
        {numeric('Fixed duty (ZAR cents per unit)', 'fixed', policy?.fixed ?? 0n)}
        {numeric('Monthly quantity quota', 'quota', policy?.quota ?? 2000)}
        {numeric('Importer pass-through (%)', 'through', (policy?.passThroughBps ?? 6500) / 100)}
      </Form>
      <p>The importer pays customs. The exporter absorbs part of the duty through a lower invoice price according to the pass-through setting. Reverse the trade direction to test retaliation. Compare permitted alternative suppliers to observe diversion.</p>
      <p className="fin-muted">{world.agreements.map(({ partners: [first, second], preferentialBps }) =>
        world.countries[first].country.name + ' / ' + world.countries[second].country.name + ' (' + preferentialBps / 100 + '% preferential rate)').join(' · ')}</p>
    </Card>
    <Card title="Fictional restrictions">
      <Form key={'rules-' + exporter + importer + product} label="Activate restriction" disabled={busy} submit={(form) => action((state) => setRestriction(state, {
        from: text(form, 'kind') === 'export' ? exporter : importer,
        against: text(form, 'kind') === 'export' ? importer : exporter,
        kind: text(form, 'kind') as SanctionsPolicy['kind'],
        product: form.has('product') ? product : undefined,
        industry: form.has('industry') ? commodities[product].sector : undefined,
        bank: form.has('bank') ? state.countries[text(form, 'kind') === 'export' ? importer : exporter].country.bank : undefined,
        humanitarian: form.has('humanitarian'),
      }, num(form, 'duration')))}>
        <Select label="Restriction type" name="kind" items={['trade', 'export', 'payment', 'freeze'].map((id) => option(id, ({
          trade: 'Trade embargo', export: 'Export controls', payment: 'Payment restrictions', freeze: 'Bilateral asset freeze',
        })[id]))} />
        {numeric('Duration (months)', 'duration', 3)}
        <label className="fin-check"><input type="checkbox" name="product" /> Limit to selected product</label>
        <label className="fin-check"><input type="checkbox" name="industry" /> Limit to selected industry</label>
        <label className="fin-check"><input type="checkbox" name="bank" /> Target the restricted partner’s bank</label>
        <label className="fin-check"><input type="checkbox" name="humanitarian" /> Exempt wheat and maize</label>
      </Form>
      {!!world.sanctions.length && <ul className="econ-restrictions">{world.sanctions.map((rule) => <li key={rule.id}>
        <span>{world.countries[rule.from].country.name} → {world.countries[rule.against].country.name} · {rule.kind} · expires month {rule.expires}</span>
        <button disabled={busy} onClick={() => action((state) => removeRestriction(state, rule.id))}>Remove</button>
      </li>)}</ul>}
      <p>Restrictions apply to the trading parties regardless of the transport route. A bilateral freeze restricts use of deposits for this trade and ownership stays with the account holder. Actual restrictions vary in scope and legal authority.</p>
    </Card>
    <Card title="Shipment register">
      {world.shipments.length ? <>
        <Select label="Inspect route and settlement" name="shipment" value={focus} onChange={onFocus} items={[...world.shipments].reverse().map(({ trade, status }) =>
          option(trade.id, trade.id + ' · ' + commodities[trade.product].label + ' · ' + status))} />
        {selected && <Stats rows={[
          ['Status', selected.status], ['Units', selected.trade.quantity], ['Expected month', selected.arrives], ['Bilateral invoice value', cash(selected.trade.value, 'ZAR')],
          ['Settlement', selected.reference ?? selected.reason ?? 'Reserved'], ['Audit digest', world.audits.find(({ shipment }) => shipment === selected.trade.id)?.digest ?? 'Pending'],
        ]} />}
      </> : <p>No shipments booked. Dispatch a quote to see it here and on the globe.</p>}
    </Card>
  </>
}
