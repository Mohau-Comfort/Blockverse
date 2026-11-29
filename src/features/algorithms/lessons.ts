import dijkstraSource from '../../engine/graph/dijkstra.ts?raw'
import heapSource from '../../engine/graph/minHeap.ts?raw'
import traversalSource from '../../engine/graph/traversal.ts?raw'
import broadcastSource from '../../engine/graph/propagation.ts?raw'
import type { WeightedGraph, WeightMetric } from '../../engine/graph/graph'
import type { GraphStep } from '../../engine/graph/trace'
import { metrics } from '../../data/graphScenarios'

export const lessons = {
  dijkstra: {
    title: 'Dijkstra',
    explanation: 'Take the smallest tentative distance from the priority queue, then improve neighbours through that vertex. A negative edge could make a previously settled distance smaller. Choosing a different metric can change the route. The cheapest route can take longer.',
    time: 'O(V + E log(E + 1))', space: 'O(V + E)',
    steps: ['Set the source distance to zero and enqueue it.', 'Extract the smallest tentative distance. Skip stale entries.', 'Visit the vertex and inspect its available neighbours.', 'Record each improvement and enqueue its new distance.', 'Reconstruct the destination path from predecessors.'],
    source: dijkstraSource,
    heap: heapSource,
  },
  bfs: {
    title: 'Breadth-first search',
    explanation: 'Visit vertices in layers using a first-in, first-out queue. BFS finds the fewest hops in an unweighted graph. Edge weights play no role.',
    time: 'O(V + E)', space: 'O(V + E)',
    steps: ['Discover the source.', 'Visit the next queued vertex.', 'Inspect neighbours and queue each previously undiscovered vertex.', 'Report the vertices reached.'],
    source: traversalSource,
  },
  dfs: {
    title: 'Depth-first search',
    explanation: 'Follow a branch as far as possible before backtracking. DFS uses a stack and can discover which vertices are reachable. The first path it finds has no optimality guarantee.',
    time: 'O(V + E)', space: 'O(V + E)',
    steps: ['Discover the source and create a stack frame.', 'Visit the current vertex.', 'Inspect the next neighbour. Descend if it is new, or backtrack when the frame is exhausted.', 'Report the vertices reached.'],
    source: traversalSource,
  },
  broadcast: {
    title: 'Peer-to-peer broadcast',
    explanation: 'Each peer forwards its first copy along every available outgoing edge. Latency sets delivery time, and a repeated message ID is ignored. Redundant links can keep peers reachable during failures and can create duplicates. Peer-to-peer broadcast uses local forwarding. Dijkstra computes a route to a destination. Blockchain consensus decides which history peers accept.',
    time: 'O(V + E log(E + 1)) for one message', space: 'O(V + E) for one message',
    steps: ['Schedule the message at the source.', 'Deliver the earliest scheduled copy, or discard a duplicate.', 'Schedule forwards using each eligible link’s latency.', 'Report arrivals and unreachable peers.'],
    source: broadcastSource,
    heap: heapSource,
  },
} as const

export type Algorithm = keyof typeof lessons

export function lessonStep(algorithm: Algorithm, step?: GraphStep): number | undefined {
  if (!step) return undefined
  if (step.kind === 'start') return 0
  if (step.kind === 'finish') return algorithm === 'dijkstra' ? 4 : 3
  if (algorithm === 'dijkstra') {
    if (step.kind === 'enqueue') return step.entry.id === 0 ? 0 : 3
    if (step.kind === 'extract') return 1
    return step.kind === 'relax' ? 3 : 2
  }
  if (algorithm === 'broadcast') {
    if (step.kind === 'transmit') return 2
    if (step.kind === 'schedule') return 0
    return 1
  }
  return step.kind === 'visit' ? 1 : 2
}

export function describeStep(step: GraphStep, graph: WeightedGraph, metric: WeightMetric) {
  const name = (id: string) => graph.vertex(id).label
  switch (step.kind) {
    case 'start': return step.online ? `Started at ${name(step.vertex)}.` : `${name(step.vertex)} is offline.`
    case 'enqueue': return `Queued ${name(step.entry.vertex)} at ${step.entry.priority} ${metrics[metric].unit}.`
    case 'extract': return step.stale ? `Skipped stale queue entry for ${name(step.entry.vertex)}.` : `Extracted ${name(step.entry.vertex)} from the heap.`
    case 'visit': return `Visited ${name(step.vertex)}.`
    case 'backtrack': return `Finished exploring ${name(step.vertex)} and backtracked.`
    case 'inspect': return `Inspected ${name(step.from)} → ${name(step.to)} (${step.edge}).`
    case 'relax': return `Improved ${name(step.vertex)} to ${step.distance} ${metrics[metric].unit} via ${name(step.via.vertex)}.`
    case 'discover': return `Discovered ${name(step.vertex)} via ${name(step.via.vertex)}.`
    case 'schedule': return `Scheduled ${step.message} at ${name(step.entry.vertex)} for ${step.entry.priority} ms.`
    case 'transmit': return `At ${step.time} ms, ${name(step.from)} forwarded ${step.message} to ${name(step.entry.vertex)} (arrival ${step.entry.priority} ms).`
    case 'deliver': return `${name(step.vertex)} received ${step.message} at ${step.time} ms.`
    case 'duplicate': return `${name(step.vertex)} ignored a duplicate of ${step.message} at ${step.time} ms.`
    case 'blocked': return `${name(step.vertex)} was offline at ${step.time} ms.`
    case 'finish': return 'Execution finished.'
  }
}
