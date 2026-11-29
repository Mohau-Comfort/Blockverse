import type { BroadcastResult } from './propagation'
import type { GraphStep, Predecessor, QueueEntry, RouteResult } from './trace'
import type { TraversalResult } from './traversal'

export type GraphRun = RouteResult | TraversalResult | BroadcastResult

interface Progress {
  distances: ReadonlyMap<string, number>
  predecessors: ReadonlyMap<string, Predecessor>
  queue: ReadonlyMap<number, QueueEntry>
  visited: readonly string[]
  arrivals: ReadonlyMap<string, number>
  time: number
  duplicates: number
  activeEdge: string | undefined
  step: GraphStep | undefined
}

export interface Playback {
  run: GraphRun | null
  status: 'idle' | 'paused' | 'playing' | 'complete'
  position: number
  progress: Progress
}

export function startPlayback(run: GraphRun | null = null, playing = false): Playback {
  return {
    run, position: 0, status: run ? playing ? 'playing' : 'paused' : 'idle',
    progress: { distances: new Map(), predecessors: new Map(), queue: new Map(), visited: [],
      arrivals: new Map(), time: 0, duplicates: 0, activeEdge: undefined, step: undefined },
  }
}

function applyStep(progress: Progress, step: GraphStep, run: GraphRun): Progress {
  const next = { ...progress, step, activeEdge: undefined as string | undefined }
  if (step.kind === 'deliver' || step.kind === 'duplicate' || step.kind === 'blocked') {
    const queue = new Map(progress.queue)
    queue.delete(step.queueId)
    next.queue = queue
    next.time = step.time
  }
  switch (step.kind) {
    case 'start':
      if (step.online && run.kind === 'dijkstra') next.distances = new Map([[step.vertex, 0]])
      break
    case 'enqueue':
    case 'schedule':
      next.queue = new Map(progress.queue).set(step.entry.id, step.entry)
      break
    case 'extract': {
      const queue = new Map(progress.queue)
      queue.delete(step.entry.id)
      next.queue = queue
      break
    }
    case 'visit':
      next.visited = [...progress.visited, step.vertex]
      break
    case 'inspect':
      next.activeEdge = step.edge
      break
    case 'transmit':
      next.activeEdge = step.edge
      next.time = step.time
      next.queue = new Map(progress.queue).set(step.entry.id, step.entry)
      break
    case 'relax':
      next.distances = new Map(progress.distances).set(step.vertex, step.distance)
      // A relaxation also records a predecessor and the edge that produced it.
      next.predecessors = new Map(progress.predecessors).set(step.vertex, step.via)
      next.activeEdge = step.via.edge
      break
    case 'discover':
      next.predecessors = new Map(progress.predecessors).set(step.vertex, step.via)
      next.activeEdge = step.via.edge
      break
    case 'deliver':
      next.arrivals = new Map(progress.arrivals).set(step.vertex, step.time)
      next.visited = [...progress.visited, step.vertex]
      next.activeEdge = step.via?.edge
      break
    case 'duplicate':
      next.duplicates += 1
      next.activeEdge = step.via?.edge
      break
  }
  return next
}

export function advancePlayback(state: Playback, run: GraphRun, automatic = false): Playback {
  if (state.run !== run || (automatic && state.status !== 'playing')) return state
  const step = run.steps[state.position]
  if (!step) return state
  const position = state.position + 1
  return {
    run, position, progress: applyStep(state.progress, step, run),
    status: position === run.steps.length ? 'complete' : automatic ? 'playing' : 'paused',
  }
}
