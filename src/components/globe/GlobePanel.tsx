import {
  Component, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore,
  type ReactNode, type RefObject,
} from 'react'
import { Focus, Globe2, Minus, Plus } from 'lucide-react'
import { workspaceModules } from '../../app/preload'
import { cities, type ScenarioHub, type SimulationCity } from '../../data/cities'
import { layerLabels, type CameraAction, type GlobeEvent, type GlobeLayer, type GlobeLayers } from '../../data/globe'
import { GlobeMap, HubMarker } from './GlobeMap'
import type { GlobeNetwork } from './globeNetwork'
import './globe.css'

const GlobeScene = workspaceModules.globe.Component

const cameraKeys: Record<string, CameraAction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  '+': 'zoom-in', '=': 'zoom-in', '-': 'zoom-out', Home: 'reset',
}
const motionQuery = '(prefers-reduced-motion: reduce)'
const reducedMotion = () => window.matchMedia(motionQuery).matches

function subscribeToMotion(notify: () => void) {
  const media = window.matchMedia(motionQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

class SceneErrorBoundary extends Component<{
  children: ReactNode
  onFailure: (message: string) => void
}, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure('The 3D view could not load.')
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export interface CameraCommand {
  action: CameraAction
  sequence: number
}

export interface GlobeSceneProps {
  city: SimulationCity
  hubs: readonly SimulationCity[]
  layers: GlobeLayers
  cameraCommand: CameraCommand | null
  markers: RefObject<Map<string, HTMLButtonElement>>
  active: boolean
  motion: boolean
  rotation: boolean
  onReady: () => void
  onFailure: (message: string) => void
  onOrbit: () => void
  network?: GlobeNetwork
}

interface GlobePanelProps<Hub extends SimulationCity> {
  city: Hub
  layers: GlobeLayers
  onSelect: (city: Hub) => void
  onToggle: (layer: GlobeLayer) => void
  onEvent: (event: GlobeEvent) => void
  network?: GlobeNetwork
}

export function GlobePanel(props: GlobePanelProps<ScenarioHub>) {
  return <GeographicGlobePanel {...props} hubs={cities} />
}

export function GeographicGlobePanel<Hub extends SimulationCity>({ city, hubs, layers, onSelect, onToggle, onEvent, network }:
  GlobePanelProps<Hub> & { hubs: readonly Hub[] }) {
  const [mapMode, setMapMode] = useState(false)
  const [failure, setFailure] = useState('')
  const [ready, setReady] = useState(false)
  const [active, setActive] = useState(true)
  const [focused, setFocused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const markers = useRef(new Map<string, HTMLButtonElement>())
  const motion = !useSyncExternalStore(subscribeToMotion, reducedMotion, () => true)
  const usingMap = mapMode || Boolean(failure)
  const canOrbit = ready && !usingMap
  const stopRotation = focused || (layers.nodes && hovered)

  useEffect(() => {
    const element = stage.current
    const updateActivity = (visible: boolean) => setActive(visible && !document.hidden)
    let intersecting = true
    const onVisibility = () => updateActivity(intersecting)
    document.addEventListener('visibilitychange', onVisibility)
    const observer = element && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
        intersecting = Boolean(entry?.isIntersecting)
        updateActivity(intersecting)
      })
      : null
    if (observer && element) observer.observe(element)
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const onReady = useCallback(() => setReady(true), [])
  const onFailure = useCallback((message: string) => {
    setFailure(message)
    onEvent({ type: 'fallback', reason: message })
  }, [onEvent])
  const onOrbit = useCallback(() => onEvent({ type: 'camera-adjusted', action: 'orbit' }), [onEvent])

  function switchView() {
    setReady(false)
    setCameraCommand(null)
    setFailure('')
    setHovered(false)
    setMapMode(!usingMap)
    onEvent({ type: 'view-changed', view: usingMap ? 'globe' : 'map' })
  }

  function moveCamera(action: CameraAction) {
    if (!canOrbit) return
    setCameraCommand((previous) => ({ action, sequence: (previous?.sequence ?? 0) + 1 }))
    onEvent({ type: 'camera-adjusted', action })
  }

  return (
    <figure className="earth-frame panel">
      <div className="figure-heading">
        <h2><Globe2 size={17} /> Holographic Earth</h2>
        <span className="mono figure-status">Simulated network</span>
      </div>
      <div
        className="globe-stage"
        ref={stage}
        role="group"
        aria-label={usingMap ? 'World map viewer' : 'Globe camera'}
        aria-describedby="globe-help"
        tabIndex={canOrbit ? 0 : undefined}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return
          const action = cameraKeys[event.key]
          if (!action || !canOrbit) return
          event.preventDefault()
          moveCamera(action)
        }}
      >
        {usingMap ? (
          <GlobeMap city={city} hubs={hubs} layers={layers} onSelect={onSelect} network={network} />
        ) : (
          <>
            <SceneErrorBoundary onFailure={onFailure}>
              <Suspense fallback={null}>
                <GlobeScene
                  city={city} hubs={hubs} layers={layers} cameraCommand={cameraCommand} markers={markers}
                  active={active} motion={motion} rotation={layers.rotation && !stopRotation}
                  onReady={onReady} onFailure={onFailure} onOrbit={onOrbit}
                  network={network}
                />
              </Suspense>
            </SceneErrorBoundary>
            {layers.nodes && (
              <div className="globe-markers">
                {hubs.map((hub) => (
                  <HubMarker
                    key={hub.id} hub={hub} selected={city.id === hub.id} onSelect={onSelect}
                    onHover={setHovered}
                    network={network}
                    buttonRef={(element) => {
                      if (element) markers.current.set(hub.id, element)
                      else markers.current.delete(hub.id)
                    }}
                  />
                ))}
              </div>
            )}
          </>
        )}
        {!ready && !usingMap && <p className="globe-loading" role="status">Loading 3D Earth…</p>}
        {canOrbit && (
          <div className="camera-buttons" role="group" aria-label="Camera controls">
            <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => moveCamera('zoom-in')}><Plus size={17} /></button>
            <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => moveCamera('zoom-out')}><Minus size={17} /></button>
            <button type="button" aria-label="Reset camera" title="Reset camera" onClick={() => moveCamera('reset')}><Focus size={17} /></button>
          </div>
        )}
      </div>
      <div className="globe-controls">
        <fieldset>
          <legend className="sr-only">Globe layers</legend>
          {(Object.keys(layerLabels) as GlobeLayer[]).map((layer) => {
            const disabled = layer === 'rotation' && (usingMap || !motion)
            return (
              <button type="button" key={layer} aria-pressed={layers[layer] && !disabled} disabled={disabled} onClick={() => {
                if (layer === 'nodes') setHovered(false)
                onToggle(layer)
              }}>
                {layerLabels[layer]}
              </button>
            )
          })}
        </fieldset>
        <button className="view-toggle" type="button" onClick={switchView}>
          {usingMap ? failure ? 'Retry 3D' : '3D globe' : '2D map'}
        </button>
      </div>
      <figcaption>
        <div className="globe-legend">
          <span><i className="legend-hub" /> Simulated hub</span>
          <span><i className="legend-link" /> {network?.purpose === 'trade' ? 'Shipment leg' : network ? 'Graph edge' : 'Demo connection'}</span>
          {network?.activity
            ? <span className={network.activity === 'block' ? 'legend-path' : 'legend-active'}>Relaying a {network.activity}</span>
            : network?.purpose === 'propagation' ? <span>Peer-to-peer propagation</span>
              : network?.purpose === 'trade' ? <span className="legend-path">Selected shipment route</span>
              : network && <><span className="legend-active">Active edge</span><span className="legend-path">Shortest path</span></>}
        </div>
        <p id="globe-help">{usingMap
          ? failure ? `${failure} Select a hub on the 2D map or in the inspector.` : 'Select a hub on the 2D map or in the inspector.'
          : 'Drag or use arrow keys to orbit. Scroll, pinch or use +/− to zoom. Home resets the camera.'}</p>
        {!motion && !usingMap && <p>Reduced motion is on. Auto-rotation and moving pulses are paused.</p>}
      </figcaption>
    </figure>
  )
}
