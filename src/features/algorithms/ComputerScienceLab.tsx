import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { CodeXml, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { GlobePanel } from '../../components/globe/GlobePanel'
import { geographicRoute } from '../../components/globe/globeGeometry'
import { cities } from '../../data/cities'
import { defaultLayers, describeGlobeEvent, type GlobeEvent, type GlobeLayer } from '../../data/globe'
import { createScenario, metrics, type Workspace } from '../../data/graphScenarios'
import { dijkstra } from '../../engine/graph/dijkstra'
import { WeightedGraph, weightMetrics, type WeightMetric } from '../../engine/graph/graph'
import { advancePlayback, startPlayback, type GraphRun } from '../../engine/graph/playback'
import { createMessage, propagate } from '../../engine/graph/propagation'
import { connectedComponents, traverse } from '../../engine/graph/traversal'
import { AbstractGraph } from './AbstractGraph'
import { ExecutionInspector } from './ExecutionInspector'
import { GraphEditor } from './GraphEditor'
import { describeStep, lessons, type Algorithm } from './lessons'
import './lab.css'

const labLayers = { ...defaultLayers, rotation: false }
const speeds = [0.5, 1, 2, 4, 8, 16]

function ComputerScienceLab({ mainRef, onEvent, advanced, paused = false }: {
  mainRef: RefObject<HTMLElement | null>
  onEvent: (text: string) => void
  advanced: boolean
  paused?: boolean
}) {
  const [workspace, setWorkspace] = useState<Workspace>('geographic')
  const [graphs, setGraphs] = useState(() => ({ geographic: createScenario('geographic'), custom: createScenario('custom') }))
  const [algorithm, setAlgorithm] = useState<Algorithm>('dijkstra')
  const [metric, setMetric] = useState<WeightMetric>('latency')
  const [sourceId, setSource] = useState('')
  const [destinationId, setDestination] = useState('')
  const [selectedId, setSelected] = useState('')
  const [message, setMessage] = useState('Hello, peers!')
  const [messageId, setMessageId] = useState('message-1')
  const [speed, setSpeed] = useState(4)
  const [playback, setPlayback] = useState(startPlayback)
  const [layers, setLayers] = useState(labLayers)
  const [developer, setDeveloper] = useState(advanced)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const logged = useRef({ run: null as GraphRun | null, position: 0 })

  const graph = graphs[workspace]
  const vertices = useMemo(() => graph.vertices, [graph])
  const source = vertices.find(({ id }) => id === sourceId)?.id ?? vertices[0]?.id ?? ''
  const destination = vertices.find(({ id }) => id === destinationId)?.id ?? vertices.at(-1)?.id ?? ''
  const selected = vertices.find(({ id }) => id === selectedId) ?? vertices[0]
  const selectedCity = cities.find(({ id }) => id === selected?.id) ?? cities[0]
  const { run, status, position, progress } = playback
  const completedRoute = status === 'complete' && run?.kind === 'dijkstra' ? run : undefined
  const visited = useMemo(() => new Set(progress.visited), [progress.visited])
  const path = useMemo(() => new Set(completedRoute?.path), [completedRoute])
  const pathEdges = useMemo(() => new Set(completedRoute?.pathEdges), [completedRoute])
  const components = useMemo(() => connectedComponents(graph), [graph])
  const nodes = useMemo(() => new Map(vertices.map((vertex) => [vertex.id, vertex])), [vertices])
  const routes = useMemo(() => workspace === 'geographic'
    ? graph.edges.map((edge) => geographicRoute(edge.id, edge.from, edge.to, graph.directed, graph.isAvailable(edge)))
    : [], [graph, workspace])
  const step = progress.step
  const from = step?.kind === 'inspect' || step?.kind === 'transmit' ? step.from
    : step?.kind === 'relax' || step?.kind === 'discover' ? step.via.vertex
      : step?.kind === 'deliver' || step?.kind === 'duplicate' ? step.via?.vertex : undefined
  const activeEdge = progress.activeEdge
  const reverseActiveEdge = !!activeEdge && !!from && graph.edge(activeEdge).from !== from

  useEffect(() => { heading.current?.focus() }, [])

  useEffect(() => {
    if (!run || status !== 'playing' || paused) return
    const timer = window.setTimeout(() => setPlayback((current) => advancePlayback(current, run, true)), 480 / speed)
    return () => window.clearTimeout(timer)
  }, [run, status, position, speed, paused])

  useEffect(() => {
    if (!run || !position || !step || (logged.current.run === run && logged.current.position === position)) return
    logged.current = { run, position }
    onEvent(describeStep(step, graph, metric))
  }, [run, position, step, graph, metric, onEvent])

  function invalidate() {
    setPlayback(startPlayback())
    setError('')
  }

  function changeWorkspace(next: Workspace) {
    if (next === workspace) return
    invalidate()
    setWorkspace(next)
    setSource('')
    setDestination('')
    setSelected('')
    onEvent(next === 'custom' ? 'Opened the custom graph.' : 'Opened the geographic graph.')
  }

  function replaceGraph(next: WeightedGraph, description: string) {
    setGraphs({ ...graphs, [workspace]: next })
    if (!next.vertices.some(({ id }) => id === sourceId)) setSource('')
    if (!next.vertices.some(({ id }) => id === destinationId)) setDestination('')
    if (!next.vertices.some(({ id }) => id === selectedId)) setSelected('')
    invalidate()
    onEvent(description)
  }

  function edit(description: string, mutate: (draft: WeightedGraph) => void) {
    try {
      const draft = new WeightedGraph(graph)
      mutate(draft)
      replaceGraph(draft, description)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The graph could not be updated.')
    }
  }

  function begin(playing: boolean) {
    if (!source || !destination) return
    try {
      const result = algorithm === 'dijkstra' ? dijkstra(graph, source, destination, metric)
        : algorithm === 'broadcast' ? propagate(graph, [createMessage(messageId, source, message)])
          : traverse(graph, source, algorithm)
      const initial = startPlayback(result, playing)
      setPlayback(playing ? initial : advancePlayback(initial, result))
      setError('')
      onEvent(`Prepared ${lessons[algorithm].title} from ${graph.vertex(source).label}.`)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The algorithm could not run.')
    }
  }

  function toggleLayer(layer: GlobeLayer) {
    setLayers({ ...layers, [layer]: !layers[layer] })
    onEvent(describeGlobeEvent({ type: 'layer-changed', layer, enabled: !layers[layer] }))
  }

  const logGlobe = useCallback((event: GlobeEvent) => {
    onEvent(describeGlobeEvent(event))
  }, [onEvent])

  function inspect(id: string) {
    if (id === selected?.id) return
    setSelected(id)
    onEvent(`Inspected ${graph.vertex(id).label}.`)
  }

  return (
    <>
      <main className="workspace lab-workspace" id="workspace" ref={mainRef} tabIndex={-1}>
        <header className="lab-intro">
          <p className="eyebrow"><CodeXml size={17} /> Graph algorithms</p>
          <h1 ref={heading} tabIndex={-1}>Computer Science Laboratory</h1>
          <p>Vertices are places or peers. Edges connect them. Route a message, compare weights, or see what happens when a link fails.</p>
        </header>
        <div className="lab-workspace-options" role="group" aria-label="Graph workspace">
          <button type="button" aria-pressed={workspace === 'geographic'} onClick={() => changeWorkspace('geographic')}>Geographic network</button>
          <button type="button" aria-pressed={workspace === 'custom'} onClick={() => changeWorkspace('custom')}>Custom graph</button>
          <button className="lab-mobile-jump" type="button" onClick={() => document.getElementById('lab-inspector')?.focus()}>Graph editor</button>
        </div>
        <section className="panel lab-card lab-settings" aria-label="Algorithm controls">
          <div className="lab-fields">
            <label>Algorithm<select value={algorithm} onChange={(event) => { invalidate(); setAlgorithm(event.target.value as Algorithm) }}>
              {Object.entries(lessons).map(([id, lesson]) => <option key={id} value={id}>{lesson.title}</option>)}
            </select></label>
            <label>Source<select value={source} disabled={!vertices.length} onChange={(event) => { invalidate(); setSource(event.target.value) }}>
              {!vertices.length && <option value="">No vertices</option>}
              {vertices.map((vertex) => <option key={vertex.id} value={vertex.id}>{vertex.label}{vertex.online ? '' : ' · Offline'}</option>)}
            </select></label>
            {algorithm !== 'broadcast' && <label>Destination<select value={destination} disabled={!vertices.length} onChange={(event) => { invalidate(); setDestination(event.target.value) }}>
              {!vertices.length && <option value="">No vertices</option>}
              {vertices.map((vertex) => <option key={vertex.id} value={vertex.id}>{vertex.label}{vertex.online ? '' : ' · Offline'}</option>)}
            </select></label>}
            <label>Weight metric<select value={algorithm === 'broadcast' ? 'latency' : metric} disabled={algorithm !== 'dijkstra'}
              onChange={(event) => { invalidate(); setMetric(event.target.value as WeightMetric) }}>
              {weightMetrics.map((weight) => <option key={weight} value={weight}>{metrics[weight].label} ({metrics[weight].unit})</option>)}
            </select></label>
            {algorithm === 'broadcast' && <>
              <label>Message ID<input maxLength={32} value={messageId} onChange={(event) => { invalidate(); setMessageId(event.target.value) }} /></label>
              <label>Message text<input maxLength={120} value={message} onChange={(event) => { invalidate(); setMessage(event.target.value) }} /></label>
            </>}
          </div>
          <div className="lab-playback" role="group" aria-label="Algorithm playback">
            <button className="lab-run" type="button" disabled={!vertices.length} onClick={() => {
              if (status === 'playing') setPlayback({ ...playback, status: 'paused' })
              else if (status === 'paused') setPlayback({ ...playback, status: 'playing' })
              else begin(true)
            }}>{status === 'playing' ? <Pause size={16} /> : <Play size={16} />}
              {status === 'playing' ? 'Pause' : status === 'paused' ? 'Resume' : status === 'complete' ? 'Run again' : 'Run'}
            </button>
            <button type="button" disabled={!vertices.length || status === 'complete'} onClick={() => {
              if (run) setPlayback((current) => advancePlayback(current, run))
              else begin(false)
            }}><SkipForward size={15} /> Step</button>
            <button type="button" disabled={status === 'idle'} onClick={() => { invalidate(); onEvent('Reset algorithm playback.') }}>
              <RotateCcw size={15} /> Reset playback
            </button>
            <label>Speed<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
              {speeds.map((value) => <option key={value} value={value}>{value}×</option>)}
            </select></label>
          </div>
          <p className="lab-lesson">{lessons[algorithm].explanation}</p>
          {algorithm === 'broadcast' && <p className="lab-muted">Playback speed changes the teaching animation. Arrival times use the simulated clock.</p>}
        </section>
        {workspace === 'geographic' ? (
          <GlobePanel city={selectedCity} layers={layers} onSelect={(hub) => inspect(hub.id)} onToggle={toggleLayer} onEvent={logGlobe}
            network={{ routes, nodes, visited, path, pathEdges, activeEdge, reverseActiveEdge, animateActive: status === 'playing' }} />
        ) : (
          <AbstractGraph graph={graph} metric={algorithm === 'broadcast' ? 'latency' : metric} inspected={selected?.id ?? ''} source={source}
            destination={algorithm === 'broadcast' ? '' : destination} visited={visited} path={path} pathEdges={pathEdges} activeEdge={activeEdge}
            onSelect={(vertex) => inspect(vertex.id)} />
        )}
        {workspace === 'geographic' && <p className="lab-mission"><strong>Mission · Restore connectivity.</strong> Disable Dubai → Singapore, test Johannesburg → Tokyo, then restore the link or add another route.</p>}
        <ExecutionInspector graph={graph} playback={playback} algorithm={algorithm} metric={metric} destination={destination}
          messageId={messageId} components={components} developer={developer} onDeveloper={setDeveloper} />
      </main>
      <GraphEditor key={workspace} graph={graph} workspace={workspace} selected={selected} onSelect={inspect} edit={edit} error={error}
        onDirection={(directed) => replaceGraph(new WeightedGraph({ directed, vertices, edges: graph.edges }), `Switched to a ${directed ? 'directed' : 'undirected'} graph.`)}
        onReload={() => replaceGraph(createScenario(workspace), 'Reloaded the current graph preset.')}
        onRestore={() => edit('Restored existing vertices and edges.', (draft) => {
          for (const vertex of draft.vertices) if (!vertex.online) draft.updateVertex(vertex.id, { online: true })
          for (const edge of draft.edges) if (!edge.enabled) draft.updateEdge(edge.id, { enabled: true })
        })} />
    </>
  )
}

export default ComputerScienceLab
