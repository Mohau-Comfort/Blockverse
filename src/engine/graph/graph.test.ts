import { describe, expect, it } from 'vitest'
import { WeightedGraph, type Edge } from './graph'
import { MinHeap } from './minHeap'
import { dijkstra } from './dijkstra'
import { connectedComponents, reachableFrom, traverse } from './traversal'
import { createMessage, propagate } from './propagation'
import { advancePlayback, startPlayback } from './playback'

const node = (id: string, online = true) => ({ id, label: id, online })
const link = (from: string, to: string, latency = 1, cost = latency, distance = latency): Edge => ({
  id: `${from}-${to}`, from, to, enabled: true, weights: { latency, cost, distance },
})
const fixture = (directed = true) => new WeightedGraph({
  directed,
  vertices: ['a', 'b', 'c', 'd', 'e'].map((id) => node(id)),
  edges: [link('a', 'b', 5, 1, 10), link('a', 'c', 2, 9, 1), link('b', 'd', 1, 1, 7), link('c', 'b', 1, 9, 2), link('c', 'd', 10, 7, 1)],
})
const peers = () => new WeightedGraph({
  directed: true,
  vertices: ['a', 'b', 'c', 'd', 'e'].map((id) => node(id)),
  edges: [link('a', 'b', 2), link('a', 'c', 2), link('b', 'd'), link('c', 'd'), link('d', 'a', 2)],
})

describe('weighted adjacency-list graph', () => {
  it('discovers outgoing, bidirectional, and weak adjacency correctly', () => {
    const directed = fixture()
    const undirected = fixture(false)
    const names = (graph: WeightedGraph, id: string, weak = false) => graph.neighbours(id, { weak }).map(({ vertex }) => vertex.id)
    expect(names(directed, 'a')).toEqual(['b', 'c'])
    expect(names(directed, 'd')).toEqual([])
    expect(names(directed, 'd', true)).toEqual(['b', 'c'])
    expect(names(undirected, 'd')).toEqual(['b', 'c'])
  })

  it('edits ends and weights atomically, then removes incident edges in both directions', () => {
    const graph = fixture()
    graph.addVertex(node('f'))
    graph.updateVertex('f', { label: 'F' })
    graph.addEdge(link('d', 'f', 0))
    graph.updateEdge('a-b', { from: 'f', to: 'e', weights: { latency: 2.5, distance: 3.25, cost: 9 } })
    expect(graph.neighbours('a').map(({ vertex }) => vertex.id)).toEqual(['c'])
    expect(graph.neighbours('f').map(({ vertex }) => vertex.id)).toEqual(['e'])
    expect(graph.vertex('f').label).toBe('F')
    graph.removeVertex('f')
    expect(graph.edges.map(({ id }) => id)).not.toContain('a-b')
    expect(graph.edges.map(({ id }) => id)).not.toContain('d-f')
    graph.removeEdge('a-c')
    expect(graph.neighbours('a')).toEqual([])
  })

  it('rejects duplicate IDs, invalid labels and missing endpoints', () => {
    const graph = fixture()
    expect(() => graph.addVertex(node('a'))).toThrow(/already exists/)
    expect(() => graph.addVertex(node(' '))).toThrow(/ID/)
    expect(() => graph.updateVertex('a', { label: ' ' })).toThrow(/name/)
    expect(() => graph.addEdge(link('a', 'b'))).toThrow(/already exists/)
    expect(() => graph.addEdge(link('a', 'z'))).toThrow(/Unknown vertex/)
    expect(() => graph.updateEdge('a-b', { to: 'z' })).toThrow(/Unknown vertex/)
    expect(graph.edge('a-b').to).toBe('b')
  })

  it.each([-1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])('rejects an invalid latency %s', (value) => {
    expect(() => fixture().addEdge(link('e', 'a', value, 10, 12))).toThrow(/non-negative/)
  })

  it('uses integer minor units for cost and retains unavailable edges for inspection', () => {
    const graph = fixture()
    expect(() => graph.addEdge(link('e', 'a', 3, 1.5))).toThrow(/cents/)
    graph.updateEdge('a-b', { enabled: false })
    graph.updateVertex('c', { online: false })
    expect(graph.neighbours('a')).toEqual([])
    expect(graph.neighbours('a', { availableOnly: false })).toHaveLength(2)
  })
})

describe('stable generic min-heap', () => {
  it('peeks and extracts in priority order with FIFO ties', () => {
    const queue = new MinHeap<{ value: string }>()
    expect(queue.empty).toBe(true)
    expect(queue.pop()).toBeUndefined()
    for (const [value, priority] of [['slow', 5], ['first tie', 2], ['minimum', 0], ['second tie', 2]] as const) queue.push({ value }, priority)
    expect(queue.peek()?.value).toBe('minimum')
    expect(queue.size).toBe(4)
    expect(Array.from({ length: 4 }, () => queue.pop()?.value)).toEqual(['minimum', 'first tie', 'second tie', 'slow'])
    expect(queue.empty).toBe(true)
    expect(queue.peek()).toBeUndefined()
    expect(() => queue.push({ value: 'invalid' }, NaN)).toThrow(/finite/)
  })

  it('matches a stable sort after mixed inserts and extracts', () => {
    const queue = new MinHeap<number>()
    const expected: { value: number; priority: number }[] = []
    for (let index = 0; index < 80; index++) {
      const priority = (index * 13) % 19
      expected.push({ value: index, priority })
      queue.push(index, priority)
      if (index % 4 === 0) {
        expected.sort((a, b) => a.priority - b.priority)
        expect(queue.pop()).toBe(expected.shift()?.value)
      }
    }
    expected.sort((a, b) => a.priority - b.priority)
    expect(Array.from({ length: queue.size }, () => queue.pop())).toEqual(expected.map(({ value }) => value))
  })
})

describe('Dijkstra', () => {
  it.each([
    ['latency', ['a', 'c', 'b', 'd'], 4],
    ['cost', ['a', 'b', 'd'], 2],
    ['distance', ['a', 'c', 'd'], 2],
  ] as const)('finds the expected path for %s', (metric, path, total) => {
    const result = dijkstra(fixture(), 'a', 'd', metric)
    expect(result.path).toEqual(path)
    expect(result.pathEdges).toEqual(path.slice(1).map((vertex, index) => `${path[index]}-${vertex}`))
    expect(result.total).toBe(total)
    expect(result.distances.has('e')).toBe(false)
    expect(result.predecessors.get('d')?.vertex).toBe(path.at(-2))
  })

  it('ignores stale candidates and emits repeatable events and distances', () => {
    const graph = fixture()
    const result = dijkstra(graph, 'a', 'd', 'latency')
    expect(result.visited).toEqual(['a', 'c', 'b', 'd'])
    expect(result.steps.some((step) => step.kind === 'extract' && step.stale)).toBe(true)
    expect([...result.distances]).toEqual([['a', 0], ['b', 3], ['c', 2], ['d', 4]])
    expect(dijkstra(graph, 'a', 'd', 'latency')).toEqual(result)
  })

  it('handles zero-weight cycles and stable equal-cost alternatives', () => {
    const graph = new WeightedGraph({
      directed: true, vertices: ['a', 'b', 'c', 'd'].map((id) => node(id)),
      edges: [link('a', 'b', 0), link('a', 'c', 0), link('b', 'a', 0), link('b', 'd', 0), link('c', 'd', 0)],
    })
    const result = dijkstra(graph, 'a', 'd', 'latency')
    expect(result.total).toBe(0)
    expect(result.path).toEqual(['a', 'b', 'd'])
    expect(result.visited).toEqual(['a', 'b', 'c', 'd'])
  })

  it('supports source equals destination and excludes offline or disabled data', () => {
    const graph = fixture()
    expect(dijkstra(graph, 'a', 'a', 'latency')).toMatchObject({ path: ['a'], pathEdges: [], total: 0 })
    expect(dijkstra(graph, 'a', 'e', 'latency')).toMatchObject({ path: [], total: null })
    expect(dijkstra(graph, 'd', 'a', 'latency').total).toBeNull()
    expect(dijkstra(fixture(false), 'd', 'a', 'latency').total).toBe(4)
    graph.updateVertex('c', { online: false })
    expect(dijkstra(graph, 'a', 'd', 'latency').total).toBe(6)
    graph.updateEdge('a-b', { enabled: false })
    expect(dijkstra(graph, 'a', 'd', 'latency').total).toBeNull()
    expect(dijkstra(graph, 'c', 'c', 'latency')).toMatchObject({ visited: [], path: [], total: null })
  })
})

describe('traversal and connectivity', () => {
  it('breadth-first visits by layer and depth-first completes a branch first', () => {
    const graph = fixture()
    expect(traverse(graph, 'a', 'bfs').visited).toEqual(['a', 'b', 'c', 'd'])
    expect(traverse(graph, 'a', 'dfs').visited).toEqual(['a', 'b', 'd', 'c'])
    expect(traverse(graph, 'a', 'dfs').predecessors.get('d')).toEqual({ vertex: 'b', edge: 'b-d' })
    expect(traverse(graph, 'a', 'dfs')).toEqual(traverse(graph, 'a', 'dfs'))
    expect(reachableFrom(graph, 'd')).toEqual(['d'])
  })

  it('reports weak components for directed graphs and excludes offline vertices', () => {
    const graph = fixture()
    expect(connectedComponents(graph)).toEqual([['a', 'b', 'c', 'd'], ['e']])
    expect(connectedComponents(fixture(false))).toEqual([['a', 'b', 'c', 'd'], ['e']])
    graph.updateVertex('b', { online: false })
    graph.updateEdge('a-c', { enabled: false })
    expect(connectedComponents(graph)).toEqual([['a'], ['c', 'd'], ['e']])
    expect(reachableFrom(graph, 'b')).toEqual([])
  })
})

describe('deterministic peer broadcast', () => {
  it('uses virtual link delays, forwards first copies and ignores duplicate arrivals', () => {
    const graph = peers()
    const message = createMessage('m', 'a', 'Hello', 7)
    const run = propagate(graph, [message])
    expect([...run.statuses.get('m') ?? []]).toEqual([
      ['a', { status: 'delivered', time: 7 }], ['b', { status: 'delivered', time: 9 }],
      ['c', { status: 'delivered', time: 9 }], ['d', { status: 'delivered', time: 10 }],
      ['e', { status: 'unreachable' }],
    ])
    expect(run.duplicates).toBe(2)
    expect(run.time).toBe(12)
    expect(run.steps.filter((step) => step.kind === 'deliver').map((event) => event.vertex)).toEqual(['a', 'b', 'c', 'd'])
    expect(propagate(graph, [message])).toEqual(run)
  })

  it('handles zero-latency cycles, offline sources and disabled links', () => {
    const graph = peers()
    graph.updateVertex('c', { online: false })
    graph.updateEdge('b-d', { enabled: false })
    graph.updateEdge('a-b', { weights: { latency: 0, distance: 1, cost: 1 } })
    graph.addEdge(link('b', 'a', 0))
    const run = propagate(graph, [createMessage('m', 'a', 'Ping'), createMessage('other', 'c', 'Offline')])
    expect(run.statuses.get('m')?.get('b')).toEqual({ status: 'delivered', time: 0 })
    expect(run.statuses.get('m')?.get('c')).toEqual({ status: 'offline' })
    expect(run.statuses.get('m')?.get('d')).toEqual({ status: 'unreachable' })
    expect(run.duplicates).toBe(1)
    expect(run.steps).toContainEqual(expect.objectContaining({ kind: 'blocked', message: 'other', vertex: 'c', time: 0 }))
  })

  it('rejects duplicate IDs and invalid messages', () => {
    const message = createMessage('m', 'a', 'Ping')
    expect(() => propagate(peers(), [message, { ...message, source: 'b' }])).toThrow(/already exists/)
    expect(() => createMessage('', 'a', 'Ping')).toThrow(/ID/)
    expect(() => createMessage('m', 'a', ' ')).toThrow(/message/)
    expect(() => createMessage('m', 'a', 'Ping', -1)).toThrow(/non-negative/)
  })
})

describe('trace playback', () => {
  it('steps, pauses, resumes and reproduces the computed result', () => {
    const run = dijkstra(fixture(), 'a', 'd', 'latency')
    const initial = startPlayback(run)
    expect(advancePlayback(initial, run, true)).toBe(initial)
    const first = advancePlayback(initial, run)
    expect(first.position).toBe(1)
    expect(first.progress.distances.get('a')).toBe(0)
    const second = advancePlayback({ ...first, status: 'playing' }, run, true)
    expect([...second.progress.queue.values()]).toEqual([{ id: 0, vertex: 'a', priority: 0 }])
    let current = second
    for (let index = second.position; index < run.steps.length; index++) current = advancePlayback(current, run, true)
    expect(current.status).toBe('complete')
    expect(current.progress.queue.size).toBe(0)
    expect(current.progress.distances).toEqual(run.distances)
    expect(current.progress.predecessors).toEqual(run.predecessors)
    expect(current.progress.visited).toEqual(run.visited)
  })

  it('ignores delayed ticks after reset or algorithm replacement', () => {
    const run = dijkstra(fixture(), 'a', 'd', 'latency')
    const reset = startPlayback()
    expect(advancePlayback(reset, run, true)).toBe(reset)
    expect(reset.progress.visited).toEqual([])
    const replacement = startPlayback(traverse(fixture(), 'a', 'dfs'), true)
    expect(advancePlayback(replacement, run, true)).toBe(replacement)
  })

  it('replays pending broadcast deliveries and drains the virtual queue', () => {
    const run = propagate(peers(), [createMessage('m', 'a', 'Ping')])
    let playback = advancePlayback(startPlayback(run), run)
    expect([...playback.progress.queue.values()]).toEqual([{ id: 0, vertex: 'a', priority: 0 }])
    for (let index = 1; index < run.steps.length; index++) playback = advancePlayback(playback, run)
    expect(playback.status).toBe('complete')
    expect(playback.progress.queue.size).toBe(0)
    expect(playback.progress.time).toBe(run.time)
    expect(playback.progress.duplicates).toBe(run.duplicates)
  })
})
