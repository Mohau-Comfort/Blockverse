import type { GlobeRoute } from './globeGeometry'

export interface GlobeNetwork {
  routes: readonly GlobeRoute[]
  nodes: ReadonlyMap<string, { label: string; online: boolean }>
  visited: ReadonlySet<string>
  path: ReadonlySet<string>
  pathEdges: ReadonlySet<string>
  activeEdge?: string
  reverseActiveEdge?: boolean
  animateActive?: boolean
  activity?: 'transaction' | 'block'
  purpose?: 'propagation' | 'trade'
}
