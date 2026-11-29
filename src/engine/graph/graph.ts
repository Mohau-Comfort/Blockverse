export const weightMetrics = ['latency', 'distance', 'cost'] as const
export type WeightMetric = (typeof weightMetrics)[number]
export type Weights = Readonly<Record<WeightMetric, number>>

export interface Vertex {
  readonly id: string
  readonly label: string
  readonly online: boolean
}

export interface Edge {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly enabled: boolean
  readonly weights: Weights
}

export interface GraphDefinition {
  readonly directed: boolean
  readonly vertices: readonly Vertex[]
  readonly edges: readonly Edge[]
}

export interface Neighbour {
  readonly vertex: Vertex
  readonly edge: Edge
}

export function requireIdentifier(id: string) {
  if (typeof id !== 'string' || !id.trim() || id !== id.trim()) throw new Error('Enter a non-empty ID without surrounding whitespace.')
}

export function requireWeight(value: number, metric: WeightMetric) {
  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER || (metric === 'cost' && !Number.isSafeInteger(value))) {
    throw new Error(metric === 'cost' ? 'Cost must be a non-negative whole number of cents.' : 'Weight must be a finite non-negative number within the safe range.')
  }
}

export function addWeight(total: number, weight: number) {
  const sum = total + weight
  if (!Number.isFinite(sum) || sum > Number.MAX_SAFE_INTEGER) throw new Error('The accumulated weight exceeds the safe numeric range.')
  return sum
}

export class WeightedGraph {
  readonly directed: boolean
  private readonly nodes = new Map<string, Vertex>()
  private readonly links = new Map<string, Edge>()
  private readonly outgoing = new Map<string, Set<string>>()
  private readonly incoming = new Map<string, Set<string>>()

  constructor(definition: GraphDefinition) {
    if (typeof definition.directed !== 'boolean') throw new Error('Specify whether the graph is directed.')
    this.directed = definition.directed
    for (const vertex of definition.vertices) this.addVertex(vertex)
    for (const edge of definition.edges) this.addEdge(edge)
  }

  get vertices(): readonly Vertex[] { return [...this.nodes.values()] }
  get edges(): readonly Edge[] { return [...this.links.values()] }

  vertex(id: string): Vertex {
    const vertex = this.nodes.get(id)
    if (!vertex) throw new Error(`Unknown vertex: ${id}`)
    return vertex
  }

  edge(id: string): Edge {
    const edge = this.links.get(id)
    if (!edge) throw new Error(`Unknown edge: ${id}`)
    return edge
  }

  addVertex(vertex: Vertex) {
    if (this.nodes.has(vertex.id)) throw new Error(`Vertex ID already exists: ${vertex.id}`)
    this.saveVertex(vertex)
    this.outgoing.set(vertex.id, new Set())
    this.incoming.set(vertex.id, new Set())
  }

  updateVertex(id: string, changes: Partial<Omit<Vertex, 'id'>>) {
    this.saveVertex({ ...this.vertex(id), ...changes, id })
  }

  removeVertex(id: string) {
    this.vertex(id)
    const incident = new Set([...this.outgoing.get(id) ?? [], ...this.incoming.get(id) ?? []])
    for (const edgeId of incident) this.removeEdge(edgeId)
    this.nodes.delete(id)
    this.outgoing.delete(id)
    this.incoming.delete(id)
  }

  addEdge(edge: Edge) {
    if (this.links.has(edge.id)) throw new Error(`Edge ID already exists: ${edge.id}`)
    this.saveEdge(edge)
  }

  updateEdge(id: string, changes: Partial<Omit<Edge, 'id'>>) {
    this.saveEdge({ ...this.edge(id), ...changes, id })
  }

  removeEdge(id: string) {
    this.unlink(this.edge(id))
    this.links.delete(id)
  }

  isAvailable(edge: Edge) {
    return edge.enabled && this.vertex(edge.from).online && this.vertex(edge.to).online
  }

  neighbours(id: string, options: { weak?: boolean; availableOnly?: boolean } = {}): Neighbour[] {
    const origin = this.vertex(id)
    const { weak = false, availableOnly = true } = options
    if (availableOnly && !origin.online) return []
    const outgoing = this.outgoing.get(id) ?? []
    const incident = this.directed && !weak ? outgoing : new Set([...outgoing, ...this.incoming.get(id) ?? []])
    const neighbours: Neighbour[] = []
    for (const edgeId of incident) {
      const edge = this.edge(edgeId)
      const vertex = this.vertex(edge.from === id ? edge.to : edge.from)
      if (!availableOnly || (edge.enabled && vertex.online)) neighbours.push({ vertex, edge })
    }
    return neighbours
  }

  private saveVertex(vertex: Vertex) {
    requireIdentifier(vertex.id)
    if (typeof vertex.label !== 'string' || !vertex.label.trim()) throw new Error('Enter a vertex name.')
    if (typeof vertex.online !== 'boolean') throw new Error('Specify whether the vertex is online.')
    this.nodes.set(vertex.id, Object.freeze({ ...vertex, label: vertex.label.trim() }))
  }

  private saveEdge(edge: Edge) {
    requireIdentifier(edge.id)
    this.vertex(edge.from)
    this.vertex(edge.to)
    if (typeof edge.enabled !== 'boolean') throw new Error('Specify whether the edge is enabled.')
    for (const metric of weightMetrics) requireWeight(edge.weights[metric], metric)
    const previous = this.links.get(edge.id)
    if (previous && (previous.from !== edge.from || previous.to !== edge.to)) {
      this.unlink(previous)
      this.links.delete(edge.id)
    }
    this.links.set(edge.id, Object.freeze({ ...edge, weights: Object.freeze({ ...edge.weights }) }))
    this.outgoing.get(edge.from)?.add(edge.id)
    this.incoming.get(edge.to)?.add(edge.id)
  }

  private unlink(edge: Edge) {
    this.outgoing.get(edge.from)?.delete(edge.id)
    this.incoming.get(edge.to)?.delete(edge.id)
  }
}
