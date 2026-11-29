import { useId, useMemo } from 'react'
import boundaryMap from '../../assets/geography/natural-earth-boundaries.png'
import landMap from '../../assets/geography/natural-earth-land.png'
import type { SimulationCity } from '../../data/cities'
import type { GlobeLayers } from '../../data/globe'
import { mapArcPath, mapPoint, routes } from './globeGeometry'
import type { GlobeNetwork } from './globeNetwork'

const offsets = [-1000, 0, 1000]

export function HubMarker<Hub extends SimulationCity>({
  hub, selected, onSelect, buttonRef, onHover, network,
}: {
  hub: Hub
  selected: boolean
  onSelect: (city: Hub) => void
  buttonRef?: (element: HTMLButtonElement | null) => void
  onHover?: (hovering: boolean) => void
  network?: GlobeNetwork
}) {
  const node = network?.nodes.get(hub.id)
  const label = node?.label ?? hub.name
  const offline = node?.online === false
  return (
    <button
      className="globe-marker"
      type="button"
      ref={buttonRef}
      aria-label={`Inspect ${label}${offline ? ' (offline)' : ''}`}
      aria-pressed={selected}
      data-offline={offline}
      data-visited={network?.visited.has(hub.id)}
      data-path={network?.path.has(hub.id)}
      onClick={() => onSelect(hub)}
      onPointerEnter={() => onHover?.(true)}
      onPointerLeave={() => onHover?.(false)}
    >
      <span className="globe-marker-dot" aria-hidden="true" />
      <span className="globe-marker-label" aria-hidden="true">
        {label}{offline && ' · Offline'}
        <span className="globe-marker-detail">{hub.country} · {hub.currency}</span>
      </span>
    </button>
  )
}

export function GlobeMap<Hub extends SimulationCity>({ city, hubs, layers, onSelect, network }: {
  city: Hub
  hubs: readonly Hub[]
  layers: GlobeLayers
  onSelect: (city: Hub) => void
  network?: GlobeNetwork
}) {
  const arrowId = useId()
  const connections = network?.routes ?? routes
  const paths = useMemo(() => connections.map((route) => ({ ...route, path: mapArcPath(route.points) })), [connections])

  return (
    <div className="globe-map" role="group" aria-label="2D world map">
      <div className="globe-map-plane">
        <img src={landMap} alt="" width={2048} height={1024} />
        {layers.boundaries && <img src={boundaryMap} alt="" width={2048} height={1024} />}
        {layers.connections && (
          <svg className="map-routes" viewBox="0 0 1000 500" aria-hidden="true">
            <defs>
              <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L10 5L0 10Z" fill="#35d9ed" />
              </marker>
            </defs>
            {offsets.map((offset) => (
              <g key={offset} transform={`translate(${offset} 0)`}>
                {paths.map((route) => (
                  <path key={route.id} d={route.path}
                    data-available={route.available} data-path={network?.pathEdges.has(route.id)}
                    data-active={network?.activeEdge === route.id}
                    data-activity={network?.activity}
                    markerEnd={route.directed && route.available ? `url(#${arrowId})` : undefined} />
                ))}
              </g>
            ))}
          </svg>
        )}
        {layers.nodes && hubs.map((hub) => {
          const [x, y] = mapPoint(hub)
          return (
            <div className="map-marker-position" key={hub.id} data-side={x > 0.77 ? 'left' : 'right'} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
              <HubMarker hub={hub} selected={city.id === hub.id} onSelect={onSelect} network={network} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
