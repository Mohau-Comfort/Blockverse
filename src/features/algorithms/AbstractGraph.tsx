import { useId } from 'react'
import type { Edge, Vertex, WeightedGraph, WeightMetric } from '../../engine/graph/graph'

interface Point { x: number; y: number }

function edgeCurve(edge: Edge, coordinates: ReadonlyMap<string, Point>, offset: number) {
  const from = coordinates.get(edge.from)
  const to = coordinates.get(edge.to)
  if (!from || !to) return null
  if (edge.from === edge.to) {
    const radius = 37 + Math.abs(offset)
    return {
      path: `M${from.x - 16},${from.y - 16} C${from.x - radius},${from.y - radius} ${from.x + radius},${from.y - radius} ${from.x + 16},${from.y - 16}`,
      label: { x: from.x, y: from.y - radius + 5 },
    }
  }
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const dx = (to.x - from.x) / length
  const dy = (to.y - from.y) / length
  const bend = edge.from < edge.to ? offset : -offset
  const control = { x: (from.x + to.x) / 2 - dy * bend, y: (from.y + to.y) / 2 + dx * bend }
  return {
    path: `M${from.x + dx * 24},${from.y + dy * 24} Q${control.x},${control.y} ${to.x - dx * 25},${to.y - dy * 25}`,
    label: { x: (control.x + (from.x + to.x) / 2) / 2, y: (control.y + (from.y + to.y) / 2) / 2 - 7 },
  }
}

export function AbstractGraph({ graph, metric, inspected, source, destination, visited, path, pathEdges, activeEdge, onSelect }: {
  graph: WeightedGraph
  metric: WeightMetric
  inspected: string
  source: string
  destination: string
  visited: ReadonlySet<string>
  path: ReadonlySet<string>
  pathEdges: ReadonlySet<string>
  activeEdge?: string
  onSelect: (vertex: Vertex) => void
}) {
  const arrow = useId()
  const coordinates = new Map(graph.vertices.map(({ id }, index, all) => {
    const angle = index / all.length * Math.PI * 2 - Math.PI / 2
    return [id, all.length === 1 ? { x: 350, y: 180 } : { x: 350 + Math.cos(angle) * 250, y: 180 + Math.sin(angle) * 116 }]
  }))
  const groups = new Map<string, Edge[]>()
  for (const edge of graph.edges) {
    const pair = JSON.stringify([edge.from, edge.to].sort())
    const group = groups.get(pair) ?? []
    group.push(edge)
    groups.set(pair, group)
  }

  return (
    <figure className="panel abstract-graph">
      <div className="figure-heading"><h2>Graph workspace</h2><span className="mono figure-status">Fictional network</span></div>
      {coordinates.size ? (
        <svg viewBox="0 0 700 360" role="group" aria-label="Interactive graph diagram">
          <defs>
            <marker id={arrow} viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="8" refY="5" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10Z" fill="context-stroke" />
            </marker>
          </defs>
          {[...groups.values()].flatMap((edges) => edges.map((edge, index) => {
            const offset = (index - (edges.length - 1) / 2) * 34
            const curve = edgeCurve(edge, coordinates, offset)
            if (!curve) return null
            return (
              <g key={edge.id} className="abstract-edge" data-edge={edge.id} data-enabled={graph.isAvailable(edge)}
                data-active={activeEdge === edge.id} data-path={pathEdges.has(edge.id)} aria-hidden="true">
                <path d={curve.path} markerEnd={graph.directed ? `url(#${arrow})` : undefined} />
                <text x={curve.label.x} y={curve.label.y}>{edge.weights[metric]}</text>
              </g>
            )
          }))}
          {graph.vertices.map((vertex) => {
            const point = coordinates.get(vertex.id)
            if (!point) return null
            const roles = [vertex.id === source ? 'source' : '', vertex.id === destination ? 'destination' : '', !vertex.online ? 'offline' : ''].filter(Boolean)
            return (
              <g key={vertex.id} transform={`translate(${point.x} ${point.y})`} className="abstract-node" role="button"
                tabIndex={0} aria-label={`Inspect ${vertex.label}${roles.length ? `, ${roles.join(', ')}` : ''}`}
                aria-pressed={inspected === vertex.id} data-visited={visited.has(vertex.id)} data-path={path.has(vertex.id)} data-offline={!vertex.online}
                onClick={() => onSelect(vertex)} onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  onSelect(vertex)
                }}>
                <circle r="23" />
                <text y="5">{vertex.id.length > 5 ? `${vertex.id.slice(0, 4)}…` : vertex.id}</text>
                <text y="44" className="abstract-label">{vertex.label.length > 20 ? `${vertex.label.slice(0, 19)}…` : vertex.label}</text>
                {!!roles.length && <text y="61" className="abstract-roles">{roles.join(' · ')}</text>}
              </g>
            )
          })}
        </svg>
      ) : <p className="lab-empty">Add a vertex in the inspector to start building your graph.</p>}
      <figcaption className="lab-legend"><span>Available edge</span><span className="legend-active">Active edge</span><span className="legend-path">Shortest path</span><span>Dashed edges are unavailable</span></figcaption>
    </figure>
  )
}
