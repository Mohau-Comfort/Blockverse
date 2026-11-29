import { useState, type FormEvent } from 'react'
import { Network } from 'lucide-react'
import { cities } from '../../data/cities'
import { metrics, type Workspace } from '../../data/graphScenarios'
import { weightMetrics, type Edge, type Vertex, type WeightedGraph } from '../../engine/graph/graph'

type Edit = (description: string, edit: (graph: WeightedGraph) => void) => void

function EdgeForm({ graph, edge, workspace, edit }: { graph: WeightedGraph; edge?: Edge; workspace: Workspace; edit: Edit }) {
  const first = graph.vertices[0]?.id
  const second = graph.vertices[1]?.id ?? first
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const from = String(data.get('from'))
    const to = String(data.get('to'))
    const id = edge?.id ?? String(data.get('edge-id')).trim()
    edit(edge ? `Updated edge ${id}.` : `Added edge ${id}.`, (draft) => {
      if (workspace === 'geographic' && from === to) throw new Error('Choose two distinct geographic hubs.')
      if (!edge && draft.edges.length >= 72) throw new Error('The laboratory supports up to 72 edges per workspace.')
      const values = {
        from, to, enabled: data.has('edge-enabled'),
        weights: { latency: Number(data.get('latency')), distance: Number(data.get('distance')), cost: Number(data.get('cost')) },
      }
      if (edge) draft.updateEdge(id, values)
      else draft.addEdge({ ...values, id })
    })
  }

  return (
    <form className="lab-form" onSubmit={submit}>
      {!edge && <label>New edge ID<input name="edge-id" required maxLength={30} /></label>}
      <label>From<select name="from" defaultValue={edge?.from ?? first} required>
        {graph.vertices.map((vertex) => <option key={vertex.id} value={vertex.id}>{vertex.label} ({vertex.id})</option>)}
      </select></label>
      <label>To<select name="to" defaultValue={edge?.to ?? second} required>
        {graph.vertices.map((vertex) => <option key={vertex.id} value={vertex.id}>{vertex.label} ({vertex.id})</option>)}
      </select></label>
      {weightMetrics.map((metric) => (
        <label key={metric}>{metrics[metric].label} ({metrics[metric].unit})
          <input name={metric} type="number" min={0} step={metric === 'cost' ? '1' : 'any'} required defaultValue={edge?.weights[metric] ?? 1} />
        </label>
      ))}
      <label className="lab-check"><input name="edge-enabled" type="checkbox" defaultChecked={edge?.enabled ?? true} /> Edge enabled</label>
      <button type="submit" disabled={!first}>{edge ? 'Save edge' : 'Add edge'}</button>
    </form>
  )
}

export function GraphEditor({ graph, workspace, selected, onSelect, edit, onDirection, onRestore, onReload, error }: {
  graph: WeightedGraph
  workspace: Workspace
  selected: Vertex | undefined
  onSelect: (id: string) => void
  edit: Edit
  onDirection: (value: boolean) => void
  onRestore: () => void
  onReload: () => void
  error: string
}) {
  const [edgeId, setEdgeId] = useState('')
  const vertices = graph.vertices
  const edges = graph.edges
  const edge = edges.find(({ id }) => id === edgeId) ?? edges[0]
  const selectedNeighbours = selected ? graph.neighbours(selected.id) : []
  const city = workspace === 'geographic' ? cities.find(({ id }) => id === selected?.id) : undefined

  return (
    <aside className="inspector lab-inspector" id="lab-inspector" aria-label="Inspector" tabIndex={-1}>
      <section className="panel inspector-panel lab-toolbar">
        <header className="section-heading">
          <div className="heading-icon"><Network size={19} /></div>
          <div><h2>Graph inspector</h2><p>Fictional simulation data</p></div>
        </header>
        {error && <p role="alert" className="lab-error">{error}</p>}
        <label>Graph direction<select value={graph.directed ? 'directed' : 'undirected'} onChange={(event) => onDirection(event.target.value === 'directed')}>
          <option value="directed">Directed</option><option value="undirected">Undirected</option>
        </select></label>
        <div className="lab-actions">
          <button type="button" onClick={onRestore}>Restore network</button>
          <button type="button" onClick={onReload}>Reload preset</button>
          <button className="lab-mobile-jump" type="button" onClick={() => document.getElementById('workspace')?.focus()}>Back to lab</button>
        </div>
      </section>
      <section className="panel inspector-panel lab-toolbar">
        <h2>Vertices</h2>
        <label>Inspect vertex<select value={selected?.id ?? ''} onChange={(event) => onSelect(event.target.value)} disabled={!vertices.length}>
          {!vertices.length && <option value="">No vertices</option>}
          {vertices.map((vertex) => <option key={vertex.id} value={vertex.id}>{vertex.label} ({vertex.id}){vertex.online ? '' : ' · Offline'}</option>)}
        </select></label>
        {selected && (
          <>
            <p className="lab-node-detail"><strong>{selected.online ? 'Online' : 'Offline'}</strong> · {selectedNeighbours.length} available {graph.directed ? 'outgoing ' : ''}{selectedNeighbours.length === 1 ? 'edge' : 'edges'}</p>
            {city && <p className="lab-node-detail">{city.country} · {city.currency}<br /><span className="mono">{city.latitude}°, {city.longitude}°</span></p>}
            <button type="button" onClick={() => edit(`${selected.label} is ${selected.online ? 'offline' : 'online'}.`,
              (draft) => draft.updateVertex(selected.id, { online: !selected.online }))}>
              {selected.online ? 'Take vertex offline' : 'Bring vertex online'}
            </button>
            <details>
              <summary>Edit vertex</summary>
              <form key={JSON.stringify([selected.id, selected.label])} className="lab-form" onSubmit={(event) => {
                event.preventDefault()
                const label = String(new FormData(event.currentTarget).get('vertex-label'))
                edit(`Renamed vertex ${selected.id}.`, (draft) => draft.updateVertex(selected.id, { label }))
              }}>
                <label>Vertex name<input name="vertex-label" required maxLength={40} defaultValue={selected.label} /></label>
                <button type="submit">Save vertex</button>
              </form>
              {workspace === 'custom' && (
                <button className="danger-action" type="button" onClick={() => edit(`Removed vertex ${selected.id} and its incident edges.`,
                  (draft) => draft.removeVertex(selected.id))}>Remove vertex</button>
              )}
            </details>
          </>
        )}
        {workspace === 'custom' && (
          <details>
            <summary>Add vertex</summary>
            <form className="lab-form" onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              const id = String(data.get('new-vertex-id')).trim()
              const label = String(data.get('new-vertex-label'))
              edit(`Added vertex ${id}.`, (draft) => {
                if (draft.vertices.length >= 18) throw new Error('The custom workspace supports up to 18 vertices.')
                draft.addVertex({ id, label, online: true })
              })
            }}>
              <label>New vertex ID<input name="new-vertex-id" required maxLength={30} /></label>
              <label>New vertex name<input name="new-vertex-label" required maxLength={40} /></label>
              <button type="submit">Add vertex</button>
            </form>
          </details>
        )}
      </section>
      <section className="panel inspector-panel lab-toolbar">
        <h2>Edges</h2>
        <label>Inspect edge<select value={edge?.id ?? ''} onChange={(event) => setEdgeId(event.target.value)} disabled={!edge}>
          {!edge && <option value="">No edges</option>}
          {edges.map((link) => (
            <option key={link.id} value={link.id}>{link.id} · {graph.vertex(link.from).label} {graph.directed ? '→' : '↔'} {graph.vertex(link.to).label}{graph.isAvailable(link) ? '' : ' · Unavailable'}</option>
          ))}
        </select></label>
        {edge && (
          <>
            <p className="lab-node-detail">{!edge.enabled ? 'Disabled' : graph.isAvailable(edge) ? 'Available' : 'Unavailable · Endpoint offline'}</p>
            <dl className="hub-links lab-edge-weights">{weightMetrics.map((metric) => (
              <div key={metric}><dt>{metrics[metric].label}</dt><dd className="mono">{edge.weights[metric]} {metrics[metric].unit}</dd></div>
            ))}</dl>
            <button type="button" onClick={() => edit(`${edge.enabled ? 'Disabled' : 'Enabled'} edge ${edge.id}.`,
              (draft) => draft.updateEdge(edge.id, { enabled: !edge.enabled }))}>{edge.enabled ? 'Disable edge' : 'Enable edge'}</button>
            <details>
              <summary>Edit edge</summary>
              <EdgeForm key={JSON.stringify(edge)} graph={graph} edge={edge} workspace={workspace} edit={edit} />
              <button className="danger-action" type="button" onClick={() => edit(`Removed edge ${edge.id}.`, (draft) => draft.removeEdge(edge.id))}>Remove edge</button>
            </details>
          </>
        )}
        <details><summary>Add edge</summary><EdgeForm graph={graph} workspace={workspace} edit={edit} /></details>
      </section>
    </aside>
  )
}
