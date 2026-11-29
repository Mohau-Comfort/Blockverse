export interface Predecessor { vertex: string; edge: string }
export interface QueueEntry { id: number; vertex: string; priority: number }

export type GraphStep =
  | { kind: 'start'; vertex: string; online: boolean }
  | { kind: 'enqueue'; entry: QueueEntry }
  | { kind: 'extract'; entry: QueueEntry; stale: boolean }
  | { kind: 'visit'; vertex: string }
  | { kind: 'backtrack'; vertex: string }
  | { kind: 'inspect'; edge: string; from: string; to: string }
  | { kind: 'relax'; vertex: string; distance: number; via: Predecessor }
  | { kind: 'discover'; vertex: string; via: Predecessor }
  | { kind: 'schedule'; message: string; entry: QueueEntry }
  | { kind: 'transmit'; message: string; edge: string; from: string; time: number; entry: QueueEntry }
  | { kind: 'deliver'; message: string; vertex: string; time: number; queueId: number; via?: Predecessor }
  | { kind: 'duplicate'; message: string; vertex: string; time: number; queueId: number; via?: Predecessor }
  | { kind: 'blocked'; message: string; vertex: string; time: number; queueId: number }
  | { kind: 'finish' }

export interface RouteResult {
  readonly kind: 'dijkstra'
  readonly source: string
  readonly destination: string
  readonly distances: ReadonlyMap<string, number>
  readonly predecessors: ReadonlyMap<string, Predecessor>
  readonly visited: readonly string[]
  readonly path: readonly string[]
  readonly pathEdges: readonly string[]
  readonly total: number | null
  readonly steps: readonly GraphStep[]
}
