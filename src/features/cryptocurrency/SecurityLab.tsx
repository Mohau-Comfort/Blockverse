import { useEffect, useRef, useState } from 'react'
import { sha256 } from '../../engine/blockchain/crypto'
import { runSecurityExperiment, securityCases, type ExperimentStep, type SecurityCase } from '../../engine/blockchain/security'
import { workerMining } from './workerMining'

export function SecurityLab() {
  const [scenario, setScenario] = useState<SecurityCase>('history')
  const [steps, setSteps] = useState<ExperimentStep[]>([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  function reset() {
    active.current?.abort()
    active.current = null
    setRunning(false)
    setSteps([])
    setError('')
  }
  useEffect(() => () => {
    active.current?.abort()
    active.current = null
  }, [])

  return (
    <section className="panel crypto-card">
      <header className="crypto-card-head"><h2>Tampering laboratory</h2><span className="crypto-tag">Disposable experiment</span></header>
      <p>Each experiment creates its own wallets and ledger. Hashes, signatures, and consensus rules make alterations detectable under the model’s assumptions.</p>
      <label>Security scenario<select value={scenario} onChange={(event) => { reset(); setScenario(event.target.value as SecurityCase) }}>
        {Object.entries(securityCases).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <div className="crypto-actions">
        <button type="button" className="crypto-primary" disabled={running} onClick={() => {
          reset()
          const controller = new AbortController()
          active.current = controller
          setRunning(true)
          void runSecurityExperiment(scenario, (header) => workerMining(header, controller.signal, () => undefined)).then((result) => {
            if (active.current === controller) setSteps(result)
          }).catch((problem: unknown) => {
            if (active.current === controller) setError(problem instanceof Error ? problem.message : 'Experiment failed.')
          }).finally(() => {
            if (active.current === controller) {
              active.current = null
              setRunning(false)
            }
          })
        }}>Run experiment</button>
        <button type="button" onClick={reset}>Reset experiment</button>
      </div>
      {running && <p role="status">Running independent validation…</p>}
      {error && <p role="alert">{error}</p>}
      {!!steps.length && <ol aria-label="Experiment results" className="crypto-history">{steps.map(({ label, result }) => (
        <li key={label}><strong>{label}</strong> · {result}</li>
      ))}</ol>}
      <HashPlayground />
    </section>
  )
}

function HashPlayground() {
  const [text, setText] = useState('Hello, BLOCK')
  const [hash, setHash] = useState('')
  return <details>
    <summary>SHA-256 playground</summary>
    <form className="crypto-form" onSubmit={(event) => {
      event.preventDefault()
      void sha256(text).then(setHash).catch(() => setHash('Hashing failed.'))
    }}>
      <label>Text to hash<input value={text} maxLength={512} onChange={(event) => { setText(event.target.value); setHash('') }} /></label>
      <button type="submit">Hash text</button>
      <code role="status">{hash}</code>
    </form>
  </details>
}
