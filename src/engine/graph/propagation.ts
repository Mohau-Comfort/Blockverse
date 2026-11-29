import { addWeight, requireIdentifier, requireWeight, type WeightedGraph } from './graph'
import { MinHeap } from './minHeap'
import type { GraphStep, Predecessor, QueueEntry } from './trace'

export interface Message {
  readonly id: string
  readonly source: string
  readonly text: string
  readonly sentAt: number
}

interface Delivery {
  message: Message
  entry: QueueEntry
  via?: Predecessor
}

export type DeliveryStatus =
  | { status: 'delivered'; time: number }
  | { status: 'offline' | 'unreachable' }

export function createMessage(id: string, source: string, text: string, sentAt = 0): Message {
  requireIdentifier(id)
  requireIdentifier(source)
  requireWeight(sentAt, 'latency')
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter a message.')
  return { id, source, text: text.trim(), sentAt }
}

export function propagate(graph: WeightedGraph, messages: readonly Message[]) {
  const queue = new MinHeap<Delivery>()
  const delivered = new Map<string, Map<string, number>>()
  const steps: GraphStep[] = []
  let duplicates = 0
  let time = 0
  let nextId = 0

  function schedule(message: Message, vertex: string, priority: number, via?: Predecessor) {
    const entry = { id: nextId++, vertex, priority }
    queue.push({ message, entry, via }, priority)
    return entry
  }

  for (const input of messages) {
    const message = createMessage(input.id, input.source, input.text, input.sentAt)
    graph.vertex(message.source)
    if (delivered.has(message.id)) throw new Error(`Message ID already exists: ${message.id}`)
    delivered.set(message.id, new Map())
    steps.push({ kind: 'schedule', message: message.id, entry: schedule(message, message.source, message.sentAt) })
  }

  while (!queue.empty) {
    const event = queue.pop()
    if (!event) break
    const { message, via, entry: { id: queueId, vertex, priority } } = event
    time = priority
    const received = delivered.get(message.id)
    if (!received) throw new Error('Delivery has no registered message.')
    if (!graph.vertex(vertex).online) {
      steps.push({ kind: 'blocked', message: message.id, vertex, time, queueId })
    } else if (received.has(vertex)) {
      duplicates++
      steps.push({ kind: 'duplicate', message: message.id, vertex, time, queueId, via })
    } else {
      received.set(vertex, time)
      steps.push({ kind: 'deliver', message: message.id, vertex, time, queueId, via })
      for (const { vertex: peer, edge } of graph.neighbours(vertex)) {
        const arrival = addWeight(time, edge.weights.latency)
        const entry = schedule(message, peer.id, arrival, { vertex, edge: edge.id })
        steps.push({ kind: 'transmit', message: message.id, edge: edge.id, from: vertex, time, entry })
      }
    }
  }

  const statuses = new Map<string, ReadonlyMap<string, DeliveryStatus>>()
  const vertices = graph.vertices
  for (const [id, arrivals] of delivered) {
    statuses.set(id, new Map(vertices.map((vertex): [string, DeliveryStatus] => {
      const arrival = arrivals.get(vertex.id)
      return [vertex.id, arrival === undefined
        ? { status: vertex.online ? 'unreachable' : 'offline' }
        : { status: 'delivered', time: arrival }]
    })))
  }
  steps.push({ kind: 'finish' })
  return { kind: 'broadcast' as const, statuses, duplicates, time, steps }
}

export type BroadcastResult = ReturnType<typeof propagate>
