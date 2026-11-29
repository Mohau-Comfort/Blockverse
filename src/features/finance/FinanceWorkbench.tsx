import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Activity, Landmark } from 'lucide-react'
import { workerMining } from '../cryptocurrency/workerMining'
import accountingSource from '../../engine/finance/accounting.ts?raw'
import creditSource from '../../engine/finance/credit.ts?raw'
import paymentSource from '../../engine/finance/payments.ts?raw'
import fxSource from '../../engine/finance/foreignExchange.ts?raw'
import taxSource from '../../engine/finance/tax.ts?raw'
import inflationSource from '../../engine/finance/inflation.ts?raw'
import { balanceSheet, trialBalance } from '../../engine/finance/accounting'
import { accountCurrency, availableBalance, book, depositBalance, moneySupply, reconciles } from '../../engine/finance/banking'
import { createBlockExchange, settleBlockInstruction, type BlockInstruction } from '../../engine/finance/digitalRails'
import { currencyCodes, type CurrencyCode } from '../../engine/finance/money'
import { advanceSimulation, createSimulation, type FinancialSimulation } from '../../engine/finance/simulation'
import { BankingWorkspace } from './BankingWorkspace'
import { Card, cash, clientAccounts, Form, Input, num, options, Select, Stats, type FinanceAction } from './controls'
import { PaymentsWorkspace } from './PaymentsWorkspace'
import { WealthWorkspace } from './WealthWorkspace'
import './finance.css'

export type FinanceMode = 'money-network' | 'banking' | 'inflation'
const headings: Record<FinanceMode, { title: string; introduction: string }> = {
  'money-network': { title: 'Global Money Network', introduction: 'Follow instructions, exchange rates and settlement across a fictional network of banks.' },
  banking: { title: 'Banking and Monetary Systems', introduction: 'Manage bank balance sheets, set central-bank policy and inspect the accounts behind each operation.' },
  inflation: { title: 'Inflation and Wealth', introduction: 'Compare what money can buy over time, from household expenses to saving, investing and borrowing.' },
}

export default function FinanceWorkbench({ mode, session, onChange, mainRef, onEvent, advanced, paused = false }: {
  mode: FinanceMode; session: FinancialSimulation | null; onChange: (value: FinancialSimulation) => void
  mainRef: RefObject<HTMLElement | null>; onEvent: (message: string) => void; advanced: boolean; paused?: boolean
}) {
  const [baseline] = useState(() => session ?? createSimulation())
  const simulation = session ?? baseline
  const live = useRef(simulation)
  const activeWorker = useRef<AbortController | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [scenarioVersion, setScenarioVersion] = useState(0)
  const [developer, setDeveloper] = useState(advanced)
  const [currency, setCurrency] = useState<CurrencyCode>('ZAR')
  const [inspectAccount, setInspectAccount] = useState('naledi')
  const { world } = simulation

  useEffect(() => {
    title.current?.focus()
    return () => {
      const worker = activeWorker.current
      activeWorker.current = null
      worker?.abort()
    }
  }, [])

  const commit = useCallback((next: FinancialSimulation) => {
    const previous = live.current
    live.current = next
    onChange(next)
    if (next.world.sequence > previous.world.sequence) {
      const events = next.world.events.filter(({ id }) => Number(id.slice(2)) > previous.world.sequence)
      for (const event of events.slice(-8)) onEvent(`Day ${event.tick} · ${event.text}`)
    }
  }, [onChange, onEvent])

  useEffect(() => {
    if (!running || busy || paused) return
    const timer = window.setInterval(() => {
      if (activeWorker.current) return
      try {
        commit(advanceSimulation(live.current))
      } catch (problem) {
        setRunning(false)
        setError(problem instanceof Error ? problem.message : 'The clock could not advance.')
      }
    }, 850 / speed)
    return () => window.clearInterval(timer)
  }, [busy, commit, paused, running, speed])

  const apply: FinanceAction = (action) => {
    if (activeWorker.current) return
    setNotice('')
    try { commit(action(live.current)); setError('') }
    catch (problem) {
      const message = problem instanceof Error ? problem.message : 'The operation was rejected.'
      setError(message)
      onEvent(`Rejected · ${message}`)
    }
  }

  function blockAction(instruction: BlockInstruction) {
    if (activeWorker.current) return
    const operation = new AbortController()
    activeWorker.current = operation
    const snapshot = live.current
    setRunning(false)
    setBusy(true)
    setError('')
    setNotice('')
    void (async () => {
      const exchange = snapshot.block ?? await createBlockExchange()
      const result = await settleBlockInstruction(snapshot.world, exchange, instruction,
        (header) => workerMining(header, operation.signal, () => undefined), operation.signal)
      if (activeWorker.current !== operation || operation.signal.aborted || live.current !== snapshot) return
      commit({ ...snapshot, world: result.world, block: result.exchange })
      setNotice('BLOCK transfer confirmed. Both ledgers have been committed.')
    })().catch((problem: unknown) => {
      if (activeWorker.current !== operation) return
      if (operation.signal.aborted) setNotice('BLOCK exchange cancelled. Both snapshots were preserved.')
      else setError(problem instanceof Error ? problem.message : 'The BLOCK settlement failed.')
    }).finally(() => {
      if (activeWorker.current !== operation) return
      activeWorker.current = null
      setBusy(false)
    })
  }

  const heading = headings[mode]
  const inspect = world.accounts.some(({ id }) => id === inspectAccount) ? inspectAccount : 'naledi'
  const deposit = accountCurrency(world, inspect)
  const supply = moneySupply(world, currency)
  const pending = simulation.rail.payments.filter(({ status }) => status === 'pending').length

  return <>
    <main className="workspace fin-workspace" id="workspace" ref={mainRef} tabIndex={-1}>
      <header className="fin-intro">
        <p className="eyebrow"><Activity size={17} /> Fictional financial sandbox</p>
        <h1 ref={title} tabIndex={-1}>{heading.title}</h1>
        <p>{heading.introduction}</p>
      </header>
      <section className="panel fin-clock" aria-label="Shared financial clock">
        <p><strong>Virtual day {world.tick}</strong><span>{running ? 'Running' : 'Paused'} · Scenario {simulation.seed}</span></p>
        <div className="fin-actions">
          <button type="button" className="fin-primary" disabled={busy} onClick={() => setRunning(!running)}>{running ? 'Pause' : world.tick ? 'Resume' : 'Run'}</button>
          <button type="button" disabled={busy} onClick={() => { setRunning(false); apply((state) => advanceSimulation(state)) }}>Step one day</button>
          <button type="button" disabled={busy} onClick={() => { setRunning(false); apply((state) => advanceSimulation(state, 30)) }}>Advance 30 days</button>
          <Select label="Speed" name="speed" items={[{ value: '1', label: '1×' }, { value: '4', label: '4×' }, { value: '12', label: '12×' }]} value={String(speed)} onChange={(value) => setSpeed(Number(value))} />
        </div>
        <button className="fin-mobile" type="button" onClick={() => document.getElementById('fin-inspector')?.focus()}>Open inspector</button>
      </section>
      {error && <p className="fin-error" role="alert">{error}</p>}
      {(notice || busy) && <p role="status" className="fin-result">{busy ? 'Preparing and verifying a fictional BLOCK settlement…' : notice}</p>}
      {busy && <button type="button" className="fin-cancel" onClick={() => activeWorker.current?.abort()}>Cancel BLOCK settlement</button>}
      {mode === 'money-network' && <PaymentsWorkspace key={scenarioVersion} simulation={simulation} apply={apply} onEvent={onEvent} busy={busy} onBlock={blockAction} />}
      {mode === 'banking' && <BankingWorkspace key={scenarioVersion} simulation={simulation} apply={apply} disabled={busy} onEvent={onEvent} />}
      {mode === 'inflation' && <WealthWorkspace key={scenarioVersion} />}
      {developer && <DeveloperPanel world={world} />}
    </main>
    <aside className="inspector" id="fin-inspector" aria-label="Financial inspector" tabIndex={-1}>
      <section className="panel fin-card">
        <header className="section-heading"><div className="heading-icon"><Landmark size={19} /></div><div><h2>Financial inspector</h2><p>Shared simulation</p></div></header>
        <Select label="Inspect account" name="inspect" items={clientAccounts(world)} value={inspect} onChange={setInspectAccount} />
        <Stats rows={[
          ['Booked deposits', cash(depositBalance(world, inspect), deposit)], ['Available to spend', cash(availableBalance(world, inspect), deposit)],
          ['Cash in hand', cash(world.cash.get(inspect) ?? 0n, deposit)],
        ]} />
        <Select label="Money supply currency" name="currency" items={options(currencyCodes)} value={currency} onChange={(value) => setCurrency(value as CurrencyCode)} />
        <Stats rows={[[ 'Monetary base', cash(supply.base, currency)], ['Broad money', cash(supply.broad, currency)], ['Pending bank payments', pending]]} />
        <label className="fin-check"><input type="checkbox" checked={developer} onChange={(event) => setDeveloper(event.target.checked)} /> Developer mode</label>
        <Form label="Reset seeded scenario" disabled={busy} submit={(data) => {
          const next = createSimulation(num(data, 'seed'))
          setRunning(false)
          setError('')
          setScenarioVersion((version) => version + 1)
          setNotice('The financial sandbox has been reset.')
          commit(next)
          onEvent(`Financial scenario reset to seed ${next.seed}.`)
        }}>
          <Input label="Simulation seed" name="seed" value={String(simulation.seed)} numeric />
        </Form>
        <button className="fin-mobile" type="button" onClick={() => mainRef.current?.focus()}>Back to workspace</button>
      </section>
    </aside>
  </>
}

export function DeveloperPanel({ world }: { world: FinancialSimulation['world'] }) {
  const [id, setId] = useState('aster')
  const ledger = book(world, id)
  const sheet = balanceSheet(ledger)
  const trial = trialBalance(ledger)
  return <Card title="Developer mode · Accounting and calculations" tag="Exact minor units">
    <Select label="Institution ledger" name="ledger" items={options([...world.books.keys()])} value={id} onChange={setId} />
    <Stats rows={[[ 'Assets', cash(sheet.assets, ledger.currency)], ['Liabilities plus equity', cash(sheet.liabilities + sheet.equity, ledger.currency)],
      ['Trial balance debits', cash(trial.debits, ledger.currency)], ['Trial balance credits', cash(trial.credits, ledger.currency)],
      ['Inter-institutional reconciliation', reconciles(world) ? 'Balances reconcile' : 'Review required'],
    ]} />
    <details><summary>Trial balance by account</summary><div className="fin-table"><table><thead><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead><tbody>
      {trial.rows.map(({ account, debit, credit }) => <tr key={account.id}><th>{account.label}</th><td>{cash(debit, ledger.currency)}</td><td>{cash(credit, ledger.currency)}</td></tr>)}
    </tbody></table></div></details>
    <details><summary>Journal postings</summary><ol className="fin-history">{ledger.entries.slice(-20).reverse().map((entry) =>
      <li key={entry.id}><strong>{entry.id} · {entry.description}</strong>{entry.reverses && <span> · Reverses {entry.reverses}</span>}
        <ul>{entry.postings.map((line, index) => <li key={index}>{line.side} · {line.account} · {cash(line.amount, ledger.currency)}</li>)}</ul>
      </li>)}</ol></details>
    <details><summary>Recent simulation events</summary><ol className="fin-history">{world.events.slice(-30).reverse().map(({ id, tick, text }) => <li key={id}>Day {tick} · {id} · {text}</li>)}</ol></details>
    <p className="fin-muted">Money uses integer minor units. Rates use basis points and ratio calculations round at the posting or display boundary. The scenario uses a 30-day month. Policy spreads, delays and pressure scores belong to the fictional model.</p>
    {[
      ['Double-entry validation', accountingSource], ['Loan interest and amortisation', creditSource], ['FX rates and conversion', fxSource],
      ['Payment validation and settlement transitions', paymentSource], ['Price indices and purchasing power', inflationSource], ['Fictional tax brackets and VAT', taxSource],
    ].map(([label, source]) => <details key={label}><summary>{label} · TypeScript</summary><pre><code>{source}</code></pre></details>)}
  </Card>
}
