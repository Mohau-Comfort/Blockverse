import { addWeight, weightMetrics, type WeightedGraph, type WeightMetric } from './graph'
import { MinHeap } from './minHeap'
import type { GraphStep, Predecessor, QueueEntry, RouteResult } from './trace'

export function dijkstra(graph: WeightedGraph, source: string, destination: string, metric: WeightMetric): RouteResult {
  const start = graph.vertex(source)
  graph.vertex(destination)
  if (!weightMetrics.includes(metric)) throw new Error('Choose a supported weight metric.')

  const distances = new Map<string, number>()
  const predecessors = new Map<string, Predecessor>()
  const visited: string[] = []
  const steps: GraphStep[] = [{ kind: 'start', vertex: source, online: start.online }]
  const queue = new MinHeap<QueueEntry>()
  let nextId = 0

  function enqueue(vertex: string, priority: number) {
    const entry = { id: nextId++, vertex, priority }
    queue.push(entry, priority)
    steps.push({ kind: 'enqueue', entry })
  }

  if (start.online) {
    distances.set(source, 0)
    enqueue(source, 0)
  }

  while (!queue.empty) {
    const entry = queue.pop()
    if (!entry) break
    const { vertex, priority } = entry
    const stale = distances.get(vertex) !== priority
    steps.push({ kind: 'extract', entry, stale })
    if (stale) continue
    visited.push(vertex)
    steps.push({ kind: 'visit', vertex })

    for (const { vertex: next, edge } of graph.neighbours(vertex)) {
      steps.push({ kind: 'inspect', edge: edge.id, from: vertex, to: next.id })
      const previous = distances.get(next.id) ?? Infinity
      if (priority >= previous) continue
      const candidate = addWeight(priority, edge.weights[metric])
      if (candidate >= previous) continue
      const via = { vertex, edge: edge.id }
      distances.set(next.id, candidate)
      predecessors.set(next.id, via)
      steps.push({ kind: 'relax', vertex: next.id, distance: candidate, via })
      enqueue(next.id, candidate)
    }
  }

  const total = distances.get(destination) ?? null
  const path = total === null ? [] : [destination]
  const pathEdges: string[] = []
  let previous = predecessors.get(destination)
  while (previous) {
    path.push(previous.vertex)
    pathEdges.push(previous.edge)
    previous = predecessors.get(previous.vertex)
  }
  steps.push({ kind: 'finish' })
  return { kind: 'dijkstra', source, destination, distances, predecessors, visited, path: path.reverse(), pathEdges: pathEdges.reverse(), total, steps }
}
