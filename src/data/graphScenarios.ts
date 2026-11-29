import { cities } from './cities'
import { demoConnections } from './globe'
import { WeightedGraph, type Edge, type WeightMetric } from '../engine/graph/graph'

export const metrics: Record<WeightMetric, { label: string; unit: string }> = {
  latency: { label: 'Latency', unit: 'ms' },
  distance: { label: 'Distance', unit: 'km' },
  cost: { label: 'Transaction cost', unit: 'ZAR cents' },
}

export type Workspace = 'geographic' | 'custom'

export function createScenario(workspace: Workspace) {
  if (workspace === 'custom') {
    return new WeightedGraph({
      directed: false,
      vertices: ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id, online: true })),
      edges: [
        { id: 'ab', from: 'A', to: 'B', enabled: true, weights: { latency: 5, distance: 2, cost: 30 } },
        { id: 'ac', from: 'A', to: 'C', enabled: true, weights: { latency: 2, distance: 3, cost: 60 } },
        { id: 'bc', from: 'B', to: 'C', enabled: true, weights: { latency: 1, distance: 2, cost: 10 } },
        { id: 'cd', from: 'C', to: 'D', enabled: true, weights: { latency: 3, distance: 3, cost: 20 } },
      ],
    })
  }
  const weights: readonly Edge['weights'][] = [
    { latency: 190, distance: 9070, cost: 240 },
    { latency: 120, distance: 6580, cost: 650 },
    { latency: 75, distance: 5600, cost: 120 },
    { latency: 105, distance: 5500, cost: 110 },
    { latency: 90, distance: 5850, cost: 210 },
    { latency: 65, distance: 5320, cost: 155 },
    { latency: 160, distance: 10850, cost: 325 },
  ]
  return new WeightedGraph({
    directed: true,
    vertices: cities.map(({ id, name }) => ({ id, label: name, online: true })),
    edges: demoConnections.map(({ from, to }, index) => {
      const values = weights[index]
      if (!values) throw new Error('Missing simulated connection weights.')
      return { id: `${from}-${to}`, from, to, enabled: true, weights: values }
    }),
  })
}
