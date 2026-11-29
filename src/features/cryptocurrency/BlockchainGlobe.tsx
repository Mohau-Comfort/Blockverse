import { useCallback, useEffect, useMemo, useState } from 'react'
import { GlobePanel } from '../../components/globe/GlobePanel'
import { geographicRoute } from '../../components/globe/globeGeometry'
import { cities } from '../../data/cities'
import { defaultLayers, describeGlobeEvent, type GlobeEvent } from '../../data/globe'
import type { WeightedGraph } from '../../engine/graph/graph'
import type { BlockchainEvent } from '../../engine/blockchain/model'
import { describeBlockchainEvent } from './networkView'

const emptyHighlights = new Set<string>()

export function BlockchainGlobe({ graph, node, events, onSelect, onEvent }: {
  graph: WeightedGraph; node: string; events: readonly BlockchainEvent[]; onSelect: (id: string) => void; onEvent: (text: string) => void
}) {
  const [layers, setLayers] = useState({ ...defaultLayers, rotation: false })
  const [playback, setPlayback] = useState({ source: events, cursor: 0, playing: true })
  const cursor = playback.source === events ? playback.cursor : 0
  const playing = playback.source === events ? playback.playing : true
  const event = events[cursor]
  const routes = useMemo(() => graph.edges.map((edge) => geographicRoute(edge.id, edge.from, edge.to, graph.directed, graph.isAvailable(edge))), [graph])
  const nodes = useMemo(() => new Map(graph.vertices.map((vertex) => [vertex.id, vertex])), [graph])
  const selected = cities.find(({ id }) => id === node) ?? cities[0]
  const active = event?.type === 'transfer' ? event : undefined
  const edge = active && graph.edge(active.edge)
  const logGlobe = useCallback((event: GlobeEvent) => onEvent(describeGlobeEvent(event)), [onEvent])
  useEffect(() => {
    if (!playing || cursor >= events.length - 1) return
    const timer = window.setTimeout(() => setPlayback({ source: events, cursor: cursor + 1, playing: true }), 240)
    return () => window.clearTimeout(timer)
  }, [cursor, events, playing])

  return (
    <>
      <GlobePanel city={selected} layers={layers} onSelect={(hub) => onSelect(hub.id)}
        onToggle={(layer) => setLayers((current) => ({ ...current, [layer]: !current[layer] }))}
        onEvent={logGlobe}
        network={{ routes, nodes, path: emptyHighlights, pathEdges: emptyHighlights, visited: emptyHighlights,
          activeEdge: edge?.id, reverseActiveEdge: !!edge && active?.from !== edge.from, animateActive: playing, activity: active?.item,
          purpose: 'propagation' }} />
      <section className="panel crypto-card">
        <header className="crypto-card-head"><h2>Propagation trace</h2><span className="crypto-tag">{events.length ? cursor + 1 : 0}/{events.length}</span></header>
        <p className="crypto-muted">Globe playback uses the latest network trace. Virtual arrival times come from the graph engine.</p>
        <p>{event ? `${event.time} ms · ${describeBlockchainEvent(event)}` : 'Send a transfer, mine a block or synchronise the replicas to record a trace.'}</p>
        <div className="crypto-actions">
          <button disabled={!events.length || cursor >= events.length - 1} type="button" onClick={() => setPlayback({ source: events, cursor, playing: !playing })}>{playing ? 'Pause trace' : 'Resume trace'}</button>
          <button disabled={!events.length || cursor >= events.length - 1} type="button" onClick={() => setPlayback({ source: events, cursor: cursor + 1, playing: false })}>Step trace</button>
          <button disabled={!events.length} type="button" onClick={() => setPlayback({ source: events, cursor: 0, playing: true })}>Replay trace</button>
        </div>
        <details><summary>Transport and validation events</summary><ol className="crypto-history">
          {events.map((entry, index) => <li key={index}>{entry.time} ms · {describeBlockchainEvent(entry)}</li>)}
        </ol></details>
      </section>
    </>
  )
}
