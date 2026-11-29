import type { Neighbour, WeightedGraph } from './graph'
import type { GraphStep, Predecessor } from './trace'

export type TraversalKind = 'bfs' | 'dfs'

export function traverse(graph: WeightedGraph, source: string, kind: TraversalKind) {
  const online = graph.vertex(source).online
  const steps: GraphStep[] = [{ kind: 'start', vertex: source, online }]
  const discovered = new Set<string>()
  const visited: string[] = []
  const predecessors = new Map<string, Predecessor>()

  function discover(from: string, { vertex, edge }: Neighbour) {
    steps.push({ kind: 'inspect', edge: edge.id, from, to: vertex.id })
    if (discovered.has(vertex.id)) return false
    discovered.add(vertex.id)
    const via = { vertex: from, edge: edge.id }
    predecessors.set(vertex.id, via)
    steps.push({ kind: 'discover', vertex: vertex.id, via })
    return true
  }

  function visit(vertex: string) {
    visited.push(vertex)
    steps.push({ kind: 'visit', vertex })
  }

  if (online) {
    discovered.add(source)
    if (kind === 'bfs') {
      const queue = [source]
      for (const vertex of queue) {
        visit(vertex)
        for (const neighbour of graph.neighbours(vertex)) {
          if (discover(vertex, neighbour)) queue.push(neighbour.vertex.id)
        }
      }
    } else {
      const frame = (vertex: string) => ({ vertex, next: graph.neighbours(vertex)[Symbol.iterator]() })
      const stack = [frame(source)]
      visit(source)
      while (stack.length) {
        const current = stack.at(-1)
        if (!current) break
        const next = current.next.next()
        if (next.done) {
          stack.pop()
          steps.push({ kind: 'backtrack', vertex: current.vertex })
        }
        else if (discover(current.vertex, next.value)) {
          visit(next.value.vertex.id)
          stack.push(frame(next.value.vertex.id))
        }
      }
    }
  }
  steps.push({ kind: 'finish' })
  return { kind, source, visited, predecessors, steps }
}

export type TraversalResult = ReturnType<typeof traverse>

export function reachableFrom(graph: WeightedGraph, source: string): string[] {
  return traverse(graph, source, 'bfs').visited
}

// For directed graphs these are weak components, treating available edges as bidirectional.
export function connectedComponents(graph: WeightedGraph): string[][] {
  const unseen = new Set(graph.vertices.filter((vertex) => vertex.online).map((vertex) => vertex.id))
  const components: string[][] = []
  while (unseen.size) {
    const origin = unseen.values().next().value
    if (origin === undefined) break
    unseen.delete(origin)
    const component = [origin]
    for (const id of component) {
      for (const { vertex } of graph.neighbours(id, { weak: true })) {
        if (unseen.delete(vertex.id)) component.push(vertex.id)
      }
    }
    components.push(component)
  }
  return components
}
