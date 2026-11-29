import { useId } from 'react'
import boundaryMap from '../../assets/geography/natural-earth-boundaries.png'
import landMap from '../../assets/geography/natural-earth-land.png'
import { cities, type ScenarioHub } from '../../data/cities'
import type { GlobeLayers } from '../../data/globe'
import { mapArcPath, mapPoint, routes } from './globeGeometry'

const paths = routes.map(({ points }) => mapArcPath(points))
const offsets = [-1000, 0, 1000]

export function HubMarker({
  hub, selected, onSelect, buttonRef, onHover,
}: {
  hub: ScenarioHub
  selected: boolean
  onSelect: (city: ScenarioHub) => void
  buttonRef?: (element: HTMLButtonElement | null) => void
  onHover?: (hovering: boolean) => void
}) {
  return (
    <button
      className="globe-marker"
      type="button"
      ref={buttonRef}
      aria-label={`Inspect ${hub.name}`}
      aria-pressed={selected}
      onClick={() => onSelect(hub)}
      onPointerEnter={() => onHover?.(true)}
      onPointerLeave={() => onHover?.(false)}
    >
      <span className="globe-marker-dot" aria-hidden="true" />
      <span className="globe-marker-label" aria-hidden="true">
        {hub.name}
        <span className="globe-marker-detail">{hub.country} · {hub.currency}</span>
      </span>
    </button>
  )
}

export function GlobeMap({ city, layers, onSelect }: {
  city: ScenarioHub
  layers: GlobeLayers
  onSelect: (city: ScenarioHub) => void
}) {
  const arrowId = useId()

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
                {paths.map((path) => <path key={path} d={path} markerEnd={`url(#${arrowId})`} />)}
              </g>
            ))}
          </svg>
        )}
        {layers.nodes && cities.map((hub) => {
          const [x, y] = mapPoint(hub)
          return (
            <div className="map-marker-position" key={hub.id} data-side={x > 0.77 ? 'left' : 'right'} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
              <HubMarker hub={hub} selected={city.id === hub.id} onSelect={onSelect} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
