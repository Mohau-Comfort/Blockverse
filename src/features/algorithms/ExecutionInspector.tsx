import type { WeightedGraph, WeightMetric } from '../../engine/graph/graph'
import type { Playback } from '../../engine/graph/playback'
import { metrics } from '../../data/graphScenarios'
import { describeStep, lessonStep, lessons, type Algorithm } from './lessons'

export function ExecutionInspector({ graph, playback, algorithm, metric, destination, messageId, components, developer, onDeveloper }: {
  graph: WeightedGraph
  playback: Playback
  algorithm: Algorithm
  metric: WeightMetric
  destination: string
  messageId: string
  components: string[][]
  developer: boolean
  onDeveloper: (enabled: boolean) => void
}) {
  const { run, progress, position, status } = playback
  const lesson = lessons[algorithm]
  const current = lessonStep(algorithm, progress.step)
  const name = (id: string) => graph.vertex(id).label
  const complete = status === 'complete'
  const queue = [...progress.queue.values()].sort((a, b) => a.priority - b.priority || a.id - b.id)
  const delivery = complete && run?.kind === 'broadcast' ? run.statuses.get(messageId) : undefined
  let outcome = 'Run or step through the algorithm to inspect its execution.'
  if (progress.step) outcome = describeStep(progress.step, graph, metric)
  if (complete && run) {
    if (run.kind === 'dijkstra') outcome = run.total === null
      ? `Unreachable · ${name(run.destination)}`
      : `Shortest path · ${run.path.map(name).join(' → ')} · ${run.total} ${metrics[metric].unit}`
    else if (run.kind === 'broadcast') outcome = `Delivered to ${progress.arrivals.size} of ${graph.vertices.length} vertices · ${run.duplicates} ${run.duplicates === 1 ? 'duplicate' : 'duplicates'} ignored`
    else outcome = `Visited ${run.visited.length} ${run.visited.length === 1 ? 'vertex' : 'vertices'} · ${name(destination)} ${run.visited.includes(destination) ? 'is reachable' : 'is unreachable'}`
  }

  return (
    <section className="panel lab-card execution-card" aria-labelledby="execution-heading">
      <div className="lab-section-title">
        <h2 id="execution-heading">Execution</h2>
        <span className="mono lab-status">{status} · {position}/{run?.steps.length ?? 0} steps</span>
      </div>
      <p className="lab-outcome" role="status">{outcome}</p>
      {algorithm === 'broadcast' && <p className="lab-muted">Simulated time {progress.time} ms · {progress.duplicates} duplicate {progress.duplicates === 1 ? 'copy' : 'copies'} ignored</p>}
      <p className="lab-muted">Visit order {progress.visited.length ? progress.visited.map(name).join(' → ') : '—'}</p>
      <div className="lab-table-wrap">
        <table>
          <caption className="sr-only">Current algorithm state by vertex</caption>
          <thead><tr><th scope="col">Vertex</th><th scope="col">State</th>
            {algorithm === 'dijkstra' && <th scope="col">Distance ({metrics[metric].unit})</th>}
            {algorithm === 'broadcast' ? <th scope="col">Arrival (ms)</th> : <th scope="col">Predecessor</th>}
          </tr></thead>
          <tbody>{graph.vertices.map((vertex) => {
            const visited = progress.visited.includes(vertex.id)
            const predecessor = progress.predecessors.get(vertex.id)
            return (
              <tr key={vertex.id} data-visited={visited}>
                <th scope="row">{vertex.label}{vertex.id !== vertex.label && <> <span className="lab-id">{vertex.id}</span></>}</th>
                <td>{!vertex.online ? 'Offline' : visited ? algorithm === 'broadcast' ? 'Delivered' : 'Visited' : delivery?.get(vertex.id)?.status === 'unreachable' ? 'Unreachable' : complete ? 'Unvisited' : 'Waiting'}</td>
                {algorithm === 'dijkstra' && <td className="mono">{progress.distances.get(vertex.id) ?? (complete ? '∞' : '—')}</td>}
                {algorithm === 'broadcast'
                  ? <td className="mono">{progress.arrivals.get(vertex.id) ?? '—'}</td>
                  : <td>{predecessor ? name(predecessor.vertex) : '—'}</td>}
              </tr>
            )
          })}</tbody>
        </table>
      </div>
      {(algorithm === 'dijkstra' || algorithm === 'broadcast') && (
        <p className="lab-muted">{algorithm === 'dijkstra' ? 'Priority queue in extraction order' : 'Pending deliveries by arrival time'}{' '}
          <span className="mono">{queue.length ? queue.map((entry) => `${name(entry.vertex)} (${entry.priority})`).join(' → ') : 'Empty'}</span>
        </p>
      )}
      <details>
        <summary>Execution history ({position})</summary>
        {run && position ? <ol className="lab-history mono">
          {run.steps.slice(0, position).map((step, index) => <li key={index}>{describeStep(step, graph, metric)}</li>)}
        </ol> : <p className="lab-muted">No steps have executed.</p>}
      </details>
      <details>
        <summary>{graph.directed ? 'Weakly connected components' : 'Connected components'} ({components.length})</summary>
        <p className="lab-muted">{graph.directed
          ? 'Weak components treat available links as bidirectional. Search and broadcast follow each arrow. Two vertices in the same group may be unable to reach each other.'
          : 'Each group contains vertices that can reach each other using available links in either direction.'}</p>
        {components.length ? <ul>{components.map((group) => <li key={group[0]}>{group.map(name).join(', ')}</li>)}</ul> : <p className="lab-muted">No online vertices.</p>}
      </details>
      <label className="lab-check developer-toggle">
        <input type="checkbox" checked={developer} onChange={(event) => onDeveloper(event.target.checked)} /> Developer mode
      </label>
      {developer && (
        <div className="developer-pane">
          <h3>{lesson.title} internals</h3>
          <p>{lesson.explanation}</p>
          <p className="mono">Time {lesson.time} · Space {lesson.space}</p>
          <p className="lab-muted">V counts vertices and E counts edges. Space includes the stored trace. The lab’s playback state is separate.</p>
          <ol className="pseudocode">
            {lesson.steps.map((step, index) => <li key={step} aria-current={index === current ? 'step' : undefined}>{step}</li>)}
          </ol>
          <details>
            <summary>Adjacency list</summary>
            <p>For each vertex, the list stores the edges used to reach neighbours. Disabled links and offline neighbours are unavailable to the algorithms.</p>
            <pre>{graph.vertices.map(({ id }) => {
              const neighbours = graph.neighbours(id, { availableOnly: false })
              return `${id}: [${neighbours.map(({ vertex, edge }) => `${vertex.id} via ${edge.id}${graph.isAvailable(edge) ? '' : ' (unavailable)'}`).join(', ')}]`
            }).join('\n') || 'Empty graph'}</pre>
          </details>
          <details><summary>TypeScript algorithm source</summary><pre><code>{lesson.source}</code></pre></details>
          {'heap' in lesson && <details><summary>TypeScript min-heap source</summary><pre><code>{lesson.heap}</code></pre></details>}
        </div>
      )}
    </section>
  )
}
