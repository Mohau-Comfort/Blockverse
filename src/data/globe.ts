import type { CityId } from './cities'

export const demoConnections = [
  { from: 'jnb', to: 'lon' },
  { from: 'jnb', to: 'dxb' },
  { from: 'nyc', to: 'lon' },
  { from: 'lon', to: 'dxb' },
  { from: 'dxb', to: 'sin' },
  { from: 'sin', to: 'tyo' },
  { from: 'tyo', to: 'nyc' },
] as const satisfies readonly { from: CityId; to: CityId }[]

export const layerLabels = {
  nodes: 'Nodes',
  connections: 'Connections',
  boundaries: 'Boundaries',
  rotation: 'Auto-rotate',
}

export const defaultLayers = { nodes: true, connections: true, boundaries: true, rotation: true }
export type GlobeLayers = typeof defaultLayers
export type GlobeLayer = keyof GlobeLayers
export type CameraAction = 'left' | 'right' | 'up' | 'down' | 'zoom-in' | 'zoom-out' | 'reset'

export type GlobeEvent =
  | { type: 'city-selected'; name: string }
  | { type: 'layer-changed'; layer: GlobeLayer; enabled: boolean }
  | { type: 'camera-adjusted'; action: CameraAction | 'orbit' }
  | { type: 'view-changed'; view: 'globe' | 'map' }
  | { type: 'fallback'; reason: string }

export function describeGlobeEvent(event: GlobeEvent): string {
  switch (event.type) {
    case 'city-selected':
      return `Inspected simulated hub: ${event.name}.`
    case 'layer-changed':
      return `${layerLabels[event.layer]} ${event.enabled ? 'enabled' : 'disabled'}.`
    case 'camera-adjusted':
      if (event.action === 'reset') return 'Globe camera reset.'
      if (event.action === 'zoom-in') return 'Globe zoomed in.'
      if (event.action === 'zoom-out') return 'Globe zoomed out.'
      return 'Globe camera moved.'
    case 'view-changed':
      return event.view === 'map' ? 'Switched to the 2D map.' : 'Switched to the 3D globe.'
    case 'fallback':
      return `2D map enabled. ${event.reason}`
  }
}
