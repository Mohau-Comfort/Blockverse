import { useEffect, useRef, useState } from 'react'
import { initialiseChain, stepChain, type ChainExercise } from '../../lessons/chainExercise'
import { compareEnergy, compareRoutes, compareSavings, compareTariff, createLoan, remit } from '../../lessons/exercises'
import { formatMoney } from '../../engine/finance/money'
import { hospitalBudget, inspectHospital } from '../../engine/finance/procurement'
import type { ExerciseResult } from '../../lessons/exerciseResult'
import type { ExerciseId, InteractiveExercise, LearningPreference } from '../../lessons/types'
import { workerMining } from '../cryptocurrency/workerMining'

const actions = {
  money: { label: 'Payment amount in rand', initial: '10000', button: 'Settle payment', run: (input: string) => remit(Number(input)) },
  banking: { label: 'Loan amount in rand', initial: '2000', button: 'Open account and issue loan', run: (input: string) => createLoan(Number(input)) },
  wealth: { label: 'Annual inflation (%)', initial: '10', button: 'Compare purchasing power', run: (input: string) => compareSavings(Number(input)) },
  graph: { label: 'Node to take offline', initial: 'B', button: 'Compare shortest paths', run: compareRoutes },
  economy: { label: 'Alternative policy rate (%)', initial: '8', button: 'Run energy comparison', run: (input: string, country: 'za' | 'jp') => compareEnergy(Number(input), country) },
  trade: { label: 'Alternative tariff (%)', initial: '15', button: 'Compare tariffs and deliver shipment', run: (input: string) => compareTariff(Number(input)) },
}

const chainLabels = { wallets: 'Sign transfer', signed: 'Broadcast transfer', relayed: 'Mine and confirm', mined: 'Inspect accepted block',
  inspected: 'Validate changed history', checked: 'History experiment verified' }

export default function LessonActivity({ exercise, depth, onEvidence }: {
  exercise: InteractiveExercise; depth: LearningPreference; onEvidence: (exercise: ExerciseId | null) => void
}) {
  const configure = exercise.id !== 'audit' && exercise.id !== 'blockchain' ? actions[exercise.id] : null
  const [input, setInput] = useState(configure?.initial ?? '')
  const [country, setCountry] = useState<'za' | 'jp'>('za')
  const [result, setResult] = useState<ExerciseResult | null>(null)
  const [chain, setChain] = useState<ChainExercise | null>(null)
  const [audit, setAudit] = useState<Awaited<ReturnType<typeof inspectHospital>> | null>(null)
  const [finding, setFinding] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => { active.current?.abort() }, [])

  function publish(next: ExerciseResult) {
    setResult(next)
    onEvidence(next.completed ? exercise.id : null)
  }

  function reset() {
    active.current?.abort()
    active.current = null
    setResult(null)
    setChain(null)
    setAudit(null)
    setFinding('')
    setError('')
    setBusy(false)
    setInput(configure?.initial ?? '')
    setCountry('za')
    onEvidence(null)
  }

  async function run() {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    try {
      if (exercise.id === 'blockchain') {
        const next = chain ? await stepChain(chain, (header) => workerMining(header, controller.signal, () => {}), controller.signal) : await initialiseChain()
        if (!controller.signal.aborted) { setChain(next); publish(next.result) }
      } else if (exercise.id === 'audit') {
        const records = await inspectHospital()
        if (!controller.signal.aborted) setAudit(records)
      } else if (configure) {
        const outcome = await configure.run(input, country)
        if (!controller.signal.aborted) publish(outcome)
      }
    } catch (problem) {
      if (!controller.signal.aborted) {
        setError(problem instanceof Error ? problem.message : 'The exercise could not run.')
        onEvidence(null)
      }
    } finally {
      if (!controller.signal.aborted) {
        active.current = null
        setBusy(false)
      }
    }
  }

  const money = (amount: bigint) => formatMoney(amount, 'ZAR')
  return <section className="panel academy-card academy-experiment">
    <h2>Interactive simulation</h2>
    <p className="academy-meta">Isolated fictional scenario</p>
    <ol>{exercise.instructions.map((step) => <li key={step}>{step}</li>)}</ol>
    {configure && <form onSubmit={(event) => { event.preventDefault(); void run() }}>
      {exercise.id === 'economy' && <label className="academy-label">Country for the energy shock
        <select value={country} onChange={(event) => setCountry(event.target.value === 'jp' ? 'jp' : 'za')}>
          <option value="za">South Africa</option><option value="jp">Japan</option>
        </select>
      </label>}
      <label className="academy-label">{configure.label}
        {exercise.id === 'graph' ? <select value={input} onChange={(event) => setInput(event.target.value)}>
          <option value="B">B</option><option value="C">C</option>
        </select> : <input type="number" step="1" required value={input} onChange={(event) => setInput(event.target.value)} />}
      </label>
      <button className="academy-button" disabled={busy} type="submit">{configure.button}</button>
    </form>}
    {exercise.id === 'blockchain' && <button className="academy-button" type="button" disabled={busy || chain?.stage === 'checked'} onClick={() => void run()}>
      {chain ? chainLabels[chain.stage] : 'Create disposable wallets'}
    </button>}
    {exercise.id === 'audit' && (audit ? <>
      <div className="academy-table">
        <table><caption>Fictional hospital procurement register</caption>
          <thead><tr>{['Invoice', 'Contract', 'Invoiced', 'Paid', 'Delivery confirmed'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{audit.records.map((record) => <tr key={record.id}><th scope="row">{record.id}</th><td>{record.contract}</td>
            <td>{money(record.invoice)}</td><td>{money(record.payment)}</td><td>{money(record.received)}</td></tr>)}</tbody>
        </table>
      </div>
      <p>Budget {money(hospitalBudget)}. Payments {money(audit.paid)}. Unspent {money(audit.unspent)}.</p>
      <p>Conventional audit using matching journals and invoices {audit.reconciled ? 'passed for original records' : 'found a mismatch'}. The altered invoice {audit.invoiceMismatch ? 'disagrees with the posted payment' : 'matches the posted payment'}.</p>
      <p>Independent Merkle commitment {audit.originalsMatch ? 'matched the original records' : 'failed on the original records'} and {audit.alteredMatches ? 'matched the altered invoice' : 'detected the edited invoice'}.</p>
      <form onSubmit={(event) => {
        event.preventDefault()
        const completed = finding === 'evidence' && audit.reconciled && audit.originalsMatch && !audit.alteredMatches && audit.discrepancy > 0n
        publish({
          completed, readings: [['Unverified delivery value', money(audit.discrepancy)]],
          explanation: completed ? 'The unverified equipment value supports an investigation. Record integrity and payment reconciliation do not establish delivery or intent.'
            : 'Review the receiving note, payment ledger and independent commitment before recording a finding.',
          events: ['Budget ledger reconciled.', 'Original commitment verified.', 'Edited commitment rejected.'],
          metrics: { gap: Number(audit.discrepancy), evidence: completed ? 1 : 0 },
        })
      }}>
        <label className="academy-label">Audit finding
          <select value={finding} required onChange={(event) => setFinding(event.target.value)}>
            <option value="">Choose a finding</option><option value="evidence">Investigate the equipment delivery gap</option>
            <option value="guilt">The contractor is proven guilty</option><option value="complete">All equipment was delivered</option>
          </select>
        </label>
        <button className="academy-button" type="submit">Record audit finding</button>
      </form>
    </> : <button className="academy-button" disabled={busy} type="button" onClick={() => void run()}>Inspect hospital records</button>)}
    {busy && <p role="status">Running the simulated scenario…</p>}
    {error && <p role="alert" className="academy-review">{error}</p>}
    {result && <>
      <dl className="academy-readings">{result.readings.map(([label, reading]) => <div key={label}><dt>{label}</dt><dd>{reading}</dd></div>)}</dl>
      <p>{result.explanation}</p>
      {result.events.length > 0 && <details open={depth === 'developer'}><summary>Simulation event trace</summary>
        <ol className="academy-events">{result.events.map((entry, index) => <li key={index}>{entry}</li>)}</ol>
      </details>}
      <p className={result.completed ? 'academy-success' : 'academy-meta'} role="status">
        {result.completed ? 'Exercise verified by the simulation.' : 'Exercise objective pending.'}
      </p>
    </>}
    <button className="academy-button" type="button" onClick={reset}>Restart exercise</button>
  </section>
}
