import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { challenges, challengeById } from '../../lessons/challengeRegistry'
import { runChallenge } from '../../lessons/challengeEngine'
import type { ChallengeResult, LearningPreference } from '../../lessons/types'
import { workerMining } from '../cryptocurrency/workerMining'
import { lessonPath } from './Lesson'
import scoreSource from '../../lessons/challengeEngine.ts?raw'

function ChallengeRun({ id, history, onResult, depth }: {
  id: string; history: readonly ChallengeResult[]; onResult: (result: ChallengeResult) => void; depth: LearningPreference
}) {
  const challenge = challengeById.get(id)!
  const [values, setValues] = useState(challenge.fields.map(({ initial }) => String(initial)))
  const [report, setReport] = useState<Awaited<ReturnType<typeof runChallenge>> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function submit() {
    if (active.current) return
    const operation = new AbortController()
    active.current = operation
    setBusy(true)
    setError('')
    try {
      const next = await runChallenge(id, values.map(Number), (header) => workerMining(header, operation.signal, () => {}))
      if (!operation.signal.aborted) { setReport(next); onResult(next.result) }
    } catch (problem) {
      if (!operation.signal.aborted) setError(problem instanceof Error ? problem.message : 'The challenge could not run.')
    } finally {
      if (!operation.signal.aborted) { setBusy(false); active.current = null }
    }
  }

  return <>
    <section className="panel academy-card academy-experiment">
      <h2>{challenge.title}</h2><p>{challenge.introduction}</p>
      {challenge.constraints.map(({ description }) => <p key={description}>{description}</p>)}
      <Link className="text-link" to={lessonPath(challenge.scenario)}>Open related lesson</Link>
      <form onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {challenge.fields.map((field, index) => <label className="academy-label" key={field.id}>{field.label}
          <input type="number" min={field.minimum} max={field.maximum} required step="1" value={values[index]} onChange={(event) => {
            setValues(values.map((value, position) => position === index ? event.target.value : value))
          }} />
        </label>)}
        <button className="academy-button" type="submit" disabled={busy}>Run challenge</button>
      </form>
      {busy && <p role="status">Running the simulated challenge…</p>}
      {error && <p className="academy-review" role="alert">{error}</p>}
    </section>
    <section className="panel academy-card">
      <h2>Scoring and performance</h2>
      <p>Each target awards its stated points once. Add the points for the targets met to get the total.</p>
      <ol>{challenge.objectives.map((item) => <li key={item.id}>
        {item.description} ({item.points} points){report && (report.result.met.includes(item.id) ? ' · Met' : ' · Unmet')}
      </li>)}</ol>
      {report && <>
        <p role="status">Score {report.result.score} of 100.</p>
        <dl className="academy-readings">{report.readings.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </>}
      {history.length > 0 && <details><summary>Decision history</summary><ol reversed>
        {[...history].reverse().map((entry, index) => <li key={index}>{entry.score}/100 · {challenge.fields.map(({ label }, i) => label + ' ' + entry.decisions[i]).join(' · ')}</li>)}
      </ol></details>}
      {depth === 'developer' && <details><summary>Challenge evaluator source</summary><pre tabIndex={0}><code>{scoreSource}</code></pre></details>}
    </section>
  </>
}

export default function Challenges({ history, onResult, depth, starting }: {
  history: readonly ChallengeResult[]; onResult: (result: ChallengeResult) => void; depth: LearningPreference; starting: string
}) {
  const [selected, select] = useState(challengeById.has(starting) ? starting : challenges[0]!.id)
  return <>
    <label className="academy-label">Choose a role
      <select value={selected} onChange={(event) => select(event.target.value)}>
        {challenges.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select>
    </label>
    <ChallengeRun key={selected} id={selected} history={history.filter(({ challenge }) => challenge === selected)} onResult={onResult} depth={depth} />
  </>
}
