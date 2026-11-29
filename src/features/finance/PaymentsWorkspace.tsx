import { useCallback, useMemo, useState } from 'react'
import { GlobePanel } from '../../components/globe/GlobePanel'
import { geographicRoute } from '../../components/globe/globeGeometry'
import { cities, type ScenarioHub } from '../../data/cities'
import { defaultLayers, describeGlobeEvent, type GlobeEvent } from '../../data/globe'
import { accountCurrency } from '../../engine/finance/banking'
import { anchorBalance, anchorStatus, blockBalance, comparePaymentRails, moveAnchor, stressAnchor, tradeAnchor, type BlockInstruction } from '../../engine/finance/digitalRails'
import { fxQuote, shockFx, triangleExperiment } from '../../engine/finance/foreignExchange'
import { currencyCodes, parseMoney, type CurrencyCode } from '../../engine/finance/money'
import { quotePayment, reversePayment, setCorrespondentTerms, submitPayment, withCorrespondent, type Settlement } from '../../engine/finance/payments'
import { advanceSimulation, type FinancialSimulation } from '../../engine/finance/simulation'
import { Card, cash, clientAccounts, Form, Input, money, num, option, options, percent, Select, Stats, Tabs, text, type FinanceAction } from './controls'

const moneyTabs = [['payments', 'Payments'], ['fx', 'FX market'], ['digital', 'Digital rails']] as const
const hubName = (id: string) => cities.find((hub) => hub.id === id)?.name ?? id

export function PaymentsWorkspace({ simulation, apply, onEvent, busy, onBlock }: {
  simulation: FinancialSimulation; apply: FinanceAction; onEvent: (text: string) => void; busy: boolean; onBlock: (instruction: BlockInstruction) => void
}) {
  const [tab, setTab] = useState<(typeof moneyTabs)[number][0]>('payments')
  const [from, setFrom] = useState('naledi')
  const [to, setTo] = useState('aki')
  const [amount, setAmount] = useState('10000')
  const [metric, setMetric] = useState<'latency' | 'cost'>('latency')
  const [blocked, setBlocked] = useState(false)
  const [selected, setSelected] = useState('')
  const { world, rail } = simulation
  const accounts = clientAccounts(world)
  const currency = accountCurrency(world, from)
  const draft = { from, to, metric, blocked }
  let quote: ReturnType<typeof quotePayment> | undefined
  let error = ''
  try { quote = quotePayment(world, rail, { ...draft, amount: parseMoney(amount, currency).minor }) }
  catch (problem) { error = problem instanceof Error ? problem.message : 'The quote failed.' }
  const receipt = rail.payments.find(({ instruction }) => instruction.id === selected) ?? rail.payments.at(-1)
  return <>
    <Tabs active={tab} items={moneyTabs} onChange={setTab} />
    {tab === 'payments' && <>
      <Card title="Send money" tag="Correspondent rail">
        <p>Mission · Send ZAR 10,000 from Johannesburg to Tokyo. Compare routing for speed and intermediary charges before submitting.</p>
        <div className="fin-fields">
          <Select label="Sender account" name="sender" items={accounts} value={from} onChange={setFrom} />
          <Select label="Recipient account" name="recipient" items={accounts} value={to} onChange={setTo} />
          <label>Payment amount ({currency})<input value={amount} inputMode="decimal" maxLength={23} onChange={(event) => setAmount(event.target.value)} /></label>
          <Select label="Route preference" name="metric" items={[option('latency', 'Fastest messaging'), option('cost', 'Lowest correspondent fee')]}
            value={metric} onChange={(value) => setMetric(value === 'cost' ? 'cost' : 'latency')} />
        </div>
        <label className="fin-check"><input type="checkbox" checked={blocked} onChange={(event) => setBlocked(event.target.checked)} /> Trigger a fictional compliance rejection</label>
        {quote ? <Stats rows={[
          ['Recipient gets', cash(quote.received.minor, quote.received.currency)], ['Total sender debit', cash(quote.sent.minor + quote.fee.minor, currency)],
          ['Route and account fees', cash(quote.fee.minor, currency)], ['FX spread cost', cash(quote.spreadCost, quote.received.currency)],
          ['Message latency', `${quote.latencyMs} ms`], ['Expected settlement', `${quote.days} virtual days`],
        ]} /> : <p role="status" className="fin-error">{error}</p>}
        {quote && <p className="fin-route">{quote.hops.map(hubName).join(' → ')}</p>}
        <p className="fin-muted">Messaging sends instructions. Settlement moves funds in the institutional ledgers. The lab’s Dijkstra route is a hypothetical planning model.</p>
        <button type="button" className="fin-primary" disabled={!quote || busy} onClick={() => apply((state) => {
          const next = submitPayment(state.world, state.rail, { ...draft, amount: parseMoney(amount, currency).minor, id: `P-${state.world.sequence + 1}` })
          return { ...state, world: next.world, rail: next.rail }
        })}>Submit payment</button>
      </Card>
      <PaymentGlobe simulation={simulation} receipt={receipt} onEvent={onEvent} />
      <Card title="Payment receipts">
        {!!rail.payments.length && <Select label="Payment receipt" name="receipt" items={rail.payments.map((payment) => option(payment.instruction.id, `${payment.instruction.id} · ${payment.status}`))}
          value={receipt?.instruction.id} onChange={setSelected} />}
        {receipt ? <>
          <p role="status" className="fin-result"><strong>{receipt.status}</strong> · {receipt.instruction.id} · {receipt.quote.hops.map(hubName).join(' → ')}</p>
          <Stats rows={[
            ['Recipient', cash(receipt.quote.received.minor, receipt.quote.received.currency)], ['Fee', cash(receipt.quote.fee.minor, receipt.quote.fee.currency)],
            ['Instructions relayed', `${receipt.communicated}/${receipt.quote.edges.length}`], ['Due day', receipt.due],
          ]} />
          {receipt.reason && <p className="fin-error">{receipt.reason}</p>}
          {receipt.reference && <p className="fin-muted">Journal reference {receipt.reference}</p>}
          <div className="fin-actions">
            {receipt.status === 'pending' && <button type="button" disabled={busy} onClick={() => apply((state) =>
              advanceSimulation(state, Math.max(1, receipt.due - state.world.tick)))}>Advance to settlement</button>}
            {receipt.status === 'settled' && <button type="button" disabled={busy} onClick={() => apply((state) =>
              ({ ...state, ...reversePayment(state.world, state.rail, receipt.instruction.id) }))}>Reverse settlement</button>}
            <button type="button" disabled={busy} onClick={() => apply((state) => {
              const result = submitPayment(state.world, state.rail, receipt.instruction)
              onEvent(`${receipt.instruction.id} retry returned the existing ${result.payment.status} receipt.`)
              return state
            })}>Retry same instruction</button>
          </div>
        </> : <p className="fin-muted">Submitted payments will appear here.</p>}
      </Card>
      <Card title="Correspondent links" tag="Availability">
        <p className="fin-muted">Disable a link and step the clock to test route failures and release reserved funds.</p>
        <div className="fin-actions">{rail.topology.edges.map((edge) => <button type="button" key={edge.id} aria-pressed={edge.enabled} disabled={busy}
          onClick={() => apply((state) => ({ ...state, rail: withCorrespondent(state.rail, edge.id, !edge.enabled) }))}>
          {hubName(edge.from)} – {hubName(edge.to)} · {edge.enabled ? 'On' : 'Off'}
        </button>)}</div>
        <details><summary>Edit correspondent fees and latency</summary>
          <Form label="Save correspondent terms" disabled={busy} submit={(data) => apply((state) => ({ ...state,
            rail: setCorrespondentTerms(state.rail, text(data, 'edge'), num(data, 'latency'), num(data, 'fee')) }))}>
            <Select label="Correspondent link" name="edge" items={rail.topology.edges.map((edge) => option(edge.id, `${hubName(edge.from)} – ${hubName(edge.to)}`))} />
            <Input label="Link latency (ms)" name="latency" value="190" numeric />
            <Input label="Link fee (ZAR cents)" name="fee" value="240" numeric />
          </Form>
        </details>
      </Card>
    </>}
    {tab === 'fx' && <FxPanel simulation={simulation} apply={apply} busy={busy} />}
    {tab === 'digital' && <DigitalPanel simulation={simulation} apply={apply} busy={busy} quote={quote} onBlock={onBlock} />}
  </>
}

function PaymentGlobe({ simulation, receipt, onEvent }: { simulation: FinancialSimulation; receipt?: Settlement; onEvent: (text: string) => void }) {
  const [city, setCity] = useState<ScenarioHub>(cities[0])
  const [layers, setLayers] = useState({ ...defaultLayers, rotation: false })
  const graph = simulation.rail.topology
  const routes = useMemo(() => graph.edges.map((edge) => geographicRoute(edge.id, edge.from, edge.to, graph.directed, graph.isAvailable(edge))), [graph])
  const nodes = useMemo(() => new Map(graph.vertices.map((node) => [node.id, node])), [graph])
  const log = useCallback((event: GlobeEvent) => onEvent(describeGlobeEvent(event)), [onEvent])
  const path = receipt?.status === 'settled' ? new Set(receipt.quote.edges) : new Set<string>()
  const index = (receipt?.communicated ?? 0) - 1
  const active = receipt?.status === 'pending' ? receipt.quote.edges[index] : undefined
  return <GlobePanel city={city} layers={layers} onSelect={setCity} onToggle={(layer) => setLayers({ ...layers, [layer]: !layers[layer] })}
    onEvent={log} network={{ routes, nodes, activeEdge: active, reverseActiveEdge: !!active && graph.edge(active).from !== receipt?.quote.hops[index],
      animateActive: !!active, pathEdges: path, path: new Set(), visited: new Set(), purpose: 'propagation', activity: active ? 'transaction' : undefined }} />
}

function FxPanel({ simulation, apply, busy }: { simulation: FinancialSimulation; apply: FinanceAction; busy: boolean }) {
  const [calculation, setCalculation] = useState<React.ReactNode>(null)
  const [triangle, setTriangle] = useState<React.ReactNode>(null)
  const { market } = simulation.rail
  const currencies = options(currencyCodes)
  return <>
    <Card title="Foreign exchange calculator" tag="Fictional quotes">
      <Form label="Calculate conversion" submit={(data) => {
        const base = text(data, 'base') as CurrencyCode
        const target = text(data, 'target') as CurrencyCode
        const quote = fxQuote(market, { currency: base, minor: money(data, 'principal', base) }, target, money(data, 'fee', base))
        const rate = (raw: bigint) => `${raw / 1_000_000n}.${String(raw % 1_000_000n).padStart(6, '0')}`
        setCalculation(<Stats rows={[['Receives', cash(quote.receive.minor, target)], ['At mid-rate', cash(quote.mid.minor, target)], ['Conversion fee', cash(quote.fee.minor, base)],
          ['Bid', rate(quote.bidMillionths)], ['Ask', rate(quote.askMillionths)], ['Spread cost', cash(quote.spreadCost, target)]]} />)
      }}>
        <Select label="Base currency" name="base" items={currencies} value="ZAR" /><Select label="Quote currency" name="target" items={currencies} value="JPY" />
        <Input label="Amount in base currency" name="principal" value="10000" /><Input label="Fee in base currency" name="fee" value="0" />
      </Form>
      {calculation}
      <p className="fin-muted">Quotes share a fictional ZAR reference. Each pair is computed from the two reference prices. Exchange-rate movements and domestic inflation are separate.</p>
    </Card>
    <Card title="Market scenario" tag={market.mode}>
      <Select label="Exchange-rate regime" name="regime" items={options(['floating', 'fixed'])} value={market.mode}
        onChange={(value) => apply((state) => ({ ...state, rail: { ...state.rail, market: { ...state.rail.market, mode: value === 'fixed' ? 'fixed' : 'floating' } } }))} />
      <Form label="Apply FX shock" disabled={busy} submit={(data) => apply((state) => ({ ...state, rail: { ...state.rail,
        market: shockFx(state.rail.market, text(data, 'currency') as CurrencyCode, num(data, 'shock'), state.world.tick) } }))}>
        <Select name="currency" label="Quote to shock" items={options(currencyCodes.filter((code) => code !== 'ZAR'))} value="JPY" />
        <Input name="shock" label="Change in basis points" value="-600" numeric />
      </Form>
      <Stats rows={currencyCodes.map((code) => [code, `${Number(market.quotes[code]) / 1_000_000} per ZAR`])} />
      <details><summary>Simulated quote history</summary><ul className="fin-history">{market.history.map(({ tick, currency, quote }, index) =>
        <li key={index}>Day {tick} · {currency} {Number(quote) / 1_000_000} per ZAR</li>)}</ul></details>
    </Card>
    <Card title="Isolated cross-rate experiment">
      <Form label="Compare triangle" submit={(data) => {
        const result = triangleExperiment(market, parseMoney('100', 'ZAR'), 'USD', 'JPY', num(data, 'override'))
        const consistent = triangleExperiment(market, parseMoney('100', 'ZAR'), 'USD', 'JPY', 0)
        setTriangle(<Stats rows={[[ 'Consistent round trip', cash(consistent.minor, 'ZAR')], ['With deliberate USD/JPY mismatch', cash(result.minor, 'ZAR')]]} />)
      }}><Input label="USD/JPY override in basis points" name="override" value="1000" numeric /></Form>
      {triangle}
    </Card>
  </>
}

function DigitalPanel({ simulation, apply, busy, quote, onBlock }: {
  simulation: FinancialSimulation; apply: FinanceAction; busy: boolean; quote?: ReturnType<typeof quotePayment>; onBlock: (instruction: BlockInstruction) => void
}) {
  const { world, rail, block, anchor } = simulation
  const comparison = quote && comparePaymentRails(quote, rail.market, anchor)
  const stable = anchorStatus(world, anchor)
  const fiat = clientAccounts(world, 'ZAR').filter(({ value }) => value === 'naledi' || value === 'horizon')
  const wallets = options(['naledi', 'horizon', 'aki'])
  return <>
    <Card title="Settlement comparison" tag="Illustrative">
      {comparison && <Stats rows={[
        ['Bank receipt', cash(comparison.fiat.received.minor, comparison.fiat.received.currency)], ['Bank charges', cash(comparison.fiat.fee.minor, comparison.fiat.fee.currency)],
        ['Bank intermediaries', Math.max(0, comparison.fiat.hops.length - 2)],
        ['BLOCK principal at toy price', formatToken(comparison.block, 'BLOCK')], ['BLOCK mining fee', formatToken(comparison.blockFee, 'BLOCK')],
        ['Anchor market value', cash(comparison.anchorValue.minor, 'ZAR')],
      ]} />}
      <div className="fin-table"><table><thead><tr><th>Rail</th><th>Settlement and risk</th></tr></thead><tbody>
        <tr><th>Domestic / correspondent bank</th><td>Internal bookkeeping or reserve settlement. Banks hold deposits and perform screening. Unwinding requires reciprocal funds and entries.</td></tr>
        <tr><th>Direct BLOCK</th><td>A signed transfer awaits a valid block. This exchange exercise reports one confirmation. Keys, token price and counterparties still matter. Deeper consensus is explored in the Cryptocurrency mode.</td></tr>
        <tr><th>Anchor token</th><td>Zero token transfer fee in this scenario. The issuer holds ZAR reserve deposits. Redemption depends on backing and the issuer’s ability to settle.</td></tr>
      </tbody></table></div>
    </Card>
    <Card title="Compass exchange · ZAR and BLOCK">
      <p className="fin-muted">A fixed fictional quote of ZAR 20.00 per BLOCK. A worker mines a signed transfer before either ledger is committed. Issuance subsidy is zero on this comparison chain.</p>
      <Form label="Execute BLOCK exchange" disabled={busy} submit={(data) => onBlock({ kind: text(data, 'type') === 'buy' ? 'buy' : 'sell',
        account: text(data, 'account'), amount: money(data, 'units') })}>
        <Select label="Order" name="type" items={options(['buy', 'sell'])} /><Select label="ZAR account" name="account" items={fiat} />
        <Input label="BLOCK units" name="units" value="10" />
      </Form>
      <Form label="Send BLOCK directly" disabled={busy} submit={(data) => onBlock({ kind: 'direct', from: text(data, 'from'), to: text(data, 'to'), amount: money(data, 'units') })}>
        <Select label="BLOCK sender" name="from" items={wallets} value="naledi" /><Select label="BLOCK recipient" name="to" items={wallets} value="aki" />
        <Input label="Direct BLOCK units" name="units" value="10" />
      </Form>
      {block && <Stats rows={[
        ...wallets.map(({ label, value }): [string, string] => [label, formatToken(blockBalance(block, value), 'BLOCK')]),
        ['Confirmations', block.last?.confirmations ?? 0], ['Last transaction ID', block.last?.id ?? '—'],
      ]} />}
    </Card>
    <Card title="Anchor · reserve-backed token" tag="Fictional">
      <Stats rows={[[ 'Backing deposits', cash(stable.reserves, 'ZAR')], ['Supply', formatToken(stable.supply, 'ANCHOR')],
        ['Coverage', stable.coverageBps === null ? 'No supply' : percent(stable.coverageBps)], ['Market price vs par', percent(stable.marketPriceBps)],
        ['Naledi token balance', formatToken(anchorBalance(anchor, 'naledi'), 'ANCHOR')],
      ]} />
      <Form label="Issue or redeem Anchor" disabled={busy} submit={(data) => apply((state) => ({ ...state,
        ...tradeAnchor(state.world, state.anchor, text(data, 'account'), money(data, 'amount'), text(data, 'operation') === 'issue' ? 'issue' : 'redeem') }))}>
        <Select label="Anchor operation" name="operation" items={options(['issue', 'redeem'])} />
        <Select label="Backing account" name="account" items={fiat} /><Input label="Amount at par (ZAR)" name="amount" value="100" />
      </Form>
      <Form label="Transfer Anchor" disabled={busy} submit={(data) => apply((state) => ({ ...state,
        ...moveAnchor(state.world, state.anchor, text(data, 'from'), text(data, 'to'), money(data, 'amount')) }))}>
        <Select label="Anchor sender" name="from" items={fiat} value="naledi" /><Select label="Anchor recipient" name="to" items={fiat} value="horizon" />
        <Input label="Anchor units" name="amount" value="20" />
      </Form>
      <Form label="Stress reserves and peg" disabled={busy} submit={(data) => apply((state) => ({ ...state,
        ...stressAnchor(state.world, state.anchor, num(data, 'loss'), num(data, 'price')) }))}>
        <Input label="Backing lost (basis points)" name="loss" value="5000" numeric /><Input label="Market price (basis points of par)" name="price" value="7800" numeric />
      </Form>
      <p className="fin-muted">Par is a defined claim on the issuer. A changing market quote can differ from that claim, and the issuer can run out of reserves.</p>
      <details><summary>Anchor denomination journals</summary><ol className="fin-history">{anchor.ledger.entries.slice(-12).reverse().map((entry) =>
        <li key={entry.id}>{entry.id} · {entry.description} · {entry.postings.map((posting) => `${posting.side} ${posting.account} ${formatToken(posting.amount, 'ANCHOR')}`).join(' · ')}</li>)}</ol></details>
    </Card>
  </>
}

function formatToken(minor: bigint, token: string) {
  return `${minor / 100n}.${String(minor % 100n).padStart(2, '0')} ${token}`
}
