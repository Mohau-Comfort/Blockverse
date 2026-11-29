import { WeightedGraph } from '../../engine/graph/graph'
import { createScenario } from '../../data/graphScenarios'
import { cities } from '../../data/cities'
import type { BlockchainEvent } from '../../engine/blockchain/model'

export function blockchainTopology() {
  const graph = createScenario('geographic')
  return new WeightedGraph({ directed: false, vertices: graph.vertices, edges: graph.edges })
}

export function hubName(id: string): string {
  return cities.find((hub) => hub.id === id)?.name ?? id.toUpperCase()
}

export function describeBlockchainEvent(event: BlockchainEvent): string {
  if (event.type === 'transfer') return `${hubName(event.from)} relayed a ${event.item} to ${hubName(event.to)} at ${event.time} ms.`
  const node = hubName(event.node)
  switch (event.type) {
    case 'adopted': return `${node} ${event.reorganised ? 'reorganised its chain' : 'adopted a new tip'} at cumulative work ${event.work}.`
    case 'rejected': return `${node} rejected a ${event.item}. ${event.error.code} · ${event.error.message}`
    case 'duplicate': return `${node} ignored a duplicate ${event.item}.`
    case 'mined': return `${node} mined a valid block.`
    case 'accepted': return `${node} validated a ${event.item}.`
  }
}
