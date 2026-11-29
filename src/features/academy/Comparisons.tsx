import { useEffect, useRef, useState } from 'react'
import { comparisonCase, comparisons, type ComparisonPreset } from '../../lessons/comparisons'
import { workerMining } from '../cryptocurrency/workerMining'

type CaseId = 'baseline' | 'alternative'
type CaseState = { readonly value: number; readonly readings: Awaited<ReturnType<typeof comparisonCase>>; readonly history: readonly string[]; readonly selection?: string }

function opening(preset: ComparisonPreset, name: CaseId): CaseState {
  return { value: preset.choices[name === 'baseline' ? 0 : preset.choices.length - 1]!.value, readings: [], history: [] }
}

function Experiment({ preset }: { preset: ComparisonPreset }) {
  const [cases, setCases] = useState<Record<CaseId, CaseState>>(() => ({ baseline: opening(preset, 'baseline'), alternative: opening(preset, 'alternative') }))
  const [busy, setBusy] = useState<CaseId | null>(null)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function run(name: CaseId) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    const value = cases[name].value
    const selection = preset.choices.find((choice) => choice.value === value)!.label
    setBusy(name)
    setError('')
    try {
      const readings = await comparisonCase(preset, value, (header) => workerMining(header, controller.signal, () => {}))
      if (!controller.signal.aborted) setCases((previous) => ({
        ...previous, [name]: { ...previous[name], readings, selection, history: [...previous[name].history.slice(-19), selection] },
      }))
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'This scenario could not run.')
    } finally {
      if (!controller.signal.aborted) { active.current = null; setBusy(null) }
    }
  }

  const baseline = new Map(cases.baseline.readings)
  const alternative = new Map(cases.alternative.readings)
  const columns = [...new Set([...baseline.keys(), ...alternative.keys()])]
  return <>
    <section className="panel academy-card">
      <h2>{preset.title}</h2><p>{preset.assumptions}</p>
      <p className="academy-meta">Fictional cases · Same opening conditions · Seed {preset.seed} where randomness affects indicators</p>
      <button className="academy-button" type="button" disabled={busy !== null} onClick={() => setCases((previous) => ({
        ...previous, alternative: { ...previous.alternative, value: previous.baseline.value, readings: [], selection: undefined, history: [] },
      }))}>Copy baseline setup to alternative</button>
    </section>
    <div className="academy-catalogue">
      {(['baseline', 'alternative'] as const).map((name) => <section className="panel academy-card" key={name}>
        <h2>{name === 'baseline' ? 'Baseline' : 'Alternative'}</h2>
        <label className="academy-label">{preset.field} ({name})
          <select value={cases[name].value} disabled={busy === name} onChange={(event) => {
            const value = Number(event.target.value)
            setCases((previous) => ({ ...previous, [name]: { ...previous[name], value } }))
          }}>
            {preset.choices.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <div className="academy-actions">
          <button className="academy-button" disabled={busy !== null} type="button" onClick={() => void run(name)}>Run {name}</button>
          <button className="academy-button" disabled={busy !== null} type="button" onClick={() => {
            setCases((previous) => ({ ...previous, [name]: opening(preset, name) })); setError('')
          }}>Reset {name}</button>
        </div>
        {cases[name].history.length > 0 && <details><summary>Decision history</summary><ol>
          {cases[name].history.map((entry, index) => <li key={index}>{entry}</li>)}</ol></details>}
      </section>)}
    </div>
    {busy && <p role="status">Running {busy}…</p>}
    {error && <p className="academy-review" role="alert">{error}</p>}
    <section className="panel academy-card" aria-live="polite">
      <h2>Results</h2>
      {columns.length ? <div className="academy-table">
        <table><caption>Comparison of model outputs</caption>
          <thead><tr><th scope="col">Indicator</th><th scope="col">Baseline · {cases.baseline.selection ?? 'Pending'}</th>
            <th scope="col">Alternative · {cases.alternative.selection ?? 'Pending'}</th></tr></thead>
          <tbody>{columns.map((label) => <tr key={label}><th scope="row">{label}</th><td>{baseline.get(label) ?? '—'}</td>
            <td>{alternative.get(label) ?? '—'}</td></tr>)}</tbody>
        </table>
      </div> : <p>Run each case to compare its indicators.</p>}
      <p>Differences follow the simulation’s rules and starting conditions. Real economies may respond through additional channels.</p>
    </section>
  </>
}

export default function Comparisons({ selected }: { selected: string }) {
  const [id, change] = useState(comparisons.some((preset) => preset.id === selected) ? selected : comparisons[0]!.id)
  const preset = comparisons.find((entry) => entry.id === id)!
  return <>
    <label className="academy-label">Choose a comparison
      <select value={id} onChange={(event) => change(event.target.value)}>
        {comparisons.map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
      </select>
    </label>
    <Experiment preset={preset} key={id} />
  </>
}
