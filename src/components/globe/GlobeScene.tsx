import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending, BackSide, Quaternion, ShaderMaterial, Spherical, TextureLoader, Vector3,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import boundaryMap from '../../assets/geography/natural-earth-boundaries.png'
import landMap from '../../assets/geography/natural-earth-land.png'
import { cities } from '../../data/cities'
import { globePoint, routes, type GlobeRoute } from './globeGeometry'
import type { GlobeSceneProps } from './GlobePanel'

const home = globePoint({ latitude: 18, longitude: 24 }, 3.65)
const cameraConfig = { position: home, fov: 41, near: 0.1, far: 20 }
const cameraHome = new Vector3(...home)
const maxDistance = 6.8
const minDistance = 1.85

const surfaceVertex = /* glsl */ `
  varying vec2 geoUV;
  varying vec3 viewNormal;
  varying vec3 viewPosition;
  void main() {
    geoUV = uv;
    viewNormal = normalize(normalMatrix * normal);
    vec4 positionInView = modelViewMatrix * vec4(position, 1.0);
    viewPosition = positionInView.xyz;
    gl_Position = projectionMatrix * positionInView;
  }
`

const surfaceFragment = /* glsl */ `
  uniform sampler2D land;
  varying vec2 geoUV;
  varying vec3 viewNormal;
  varying vec3 viewPosition;
  void main() {
    vec3 normal = normalize(viewNormal);
    float facing = clamp(dot(normal, normalize(-viewPosition)), 0.0, 1.0);
    float light = 0.22 + 0.78 * max(0.0, dot(normal, normalize(vec3(-0.55, 0.65, 0.84))));
    float landCoverage = texture2D(land, geoUV).a;
    vec2 cells = geoUV * vec2(24.0, 12.0);
    vec2 distanceToGrid = abs(fract(cells + 0.5) - 0.5);
    vec2 width = max(fwidth(cells), vec2(0.001));
    vec2 grid = 1.0 - smoothstep(vec2(0.0), width * 1.3, distanceToGrid);
    float graticule = max(grid.x, grid.y) * smoothstep(0.14, 0.9, facing);
    vec2 dotCells = geoUV * vec2(240.0, 120.0);
    float pattern = 1.0 - smoothstep(0.08, 0.35, length(fract(dotCells) - 0.5));
    float stipple = pattern * (1.0 - smoothstep(0.24, 0.65, length(fwidth(dotCells))));
    vec3 ocean = mix(vec3(0.009, 0.022, 0.050), vec3(0.025, 0.115, 0.188), light);
    vec3 continent = mix(vec3(0.012, 0.080, 0.112), vec3(0.052, 0.296, 0.365), light);
    continent += stipple * vec3(0.09, 0.20, 0.23);
    vec3 color = mix(ocean, continent, landCoverage);
    color += graticule * vec3(0.035, 0.115, 0.135);
    color += pow(1.0 - facing, 3.0) * vec3(0.015, 0.19, 0.26);
    gl_FragColor = vec4(color, 1.0);
  }
`

const atmosphereFragment = /* glsl */ `
  varying vec3 viewNormal;
  varying vec3 viewPosition;
  void main() {
    vec3 normal = normalize(viewNormal);
    float edge = abs(dot(normal, normalize(-viewPosition)));
    float falloff = smoothstep(0.0, 0.4, edge);
    gl_FragColor = vec4(0.10, 0.73, 0.95, falloff * falloff * 0.52);
  }
`

const routeVertex = /* glsl */ `
  attribute float progress;
  attribute float phase;
  varying float arcProgress;
  varying float arcPhase;
  void main() {
    arcProgress = progress;
    arcPhase = phase;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const routeFragment = /* glsl */ `
  uniform float time;
  uniform float pulses;
  varying float arcProgress;
  varying float arcPhase;
  void main() {
    float trail = smoothstep(0.75, 0.995, fract(arcProgress - time * 0.27 - arcPhase)) * pulses;
    vec3 color = mix(vec3(0.17, 0.72, 0.92), vec3(0.65, 1.0, 0.95), trail);
    gl_FragColor = vec4(color, 0.52 + 0.48 * trail);
  }
`

const pulseVertex = /* glsl */ `
  attribute float progress;
  attribute float phase;
  uniform float time;
  uniform float pulses;
  varying float strength;
  void main() {
    float head = fract(time * 0.27 + phase);
    strength = (1.0 - smoothstep(0.004, 0.038, abs(head - progress))) * pulses;
    gl_PointSize = mix(1.0, 11.0, strength);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const pulseFragment = /* glsl */ `
  varying float strength;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    float glow = (1.0 - smoothstep(0.0, 1.0, radius)) * strength;
    gl_FragColor = vec4(0.30, 0.93, 1.0, glow * glow * 0.68);
  }
`

function buildRouteBuffers(connections: readonly GlobeRoute[]) {
  const positions: number[] = []
  const progress: number[] = []
  const phase: number[] = []
  const arrows: number[] = []
  connections.forEach(({ points, directed }, routeIndex) => {
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1]
      const to = points[index]
      if (!from || !to) continue
      positions.push(...from, ...to)
      progress.push((index - 1) / (points.length - 1), index / (points.length - 1))
      phase.push(routeIndex / connections.length, routeIndex / connections.length)
    }

    const arrowIndex = Math.floor(points.length * 0.74)
    const tip = points[arrowIndex]
    const back = points[arrowIndex - 1]
    if (directed && tip && back) {
      const peak = new Vector3(...tip)
      const direction = peak.clone().sub(new Vector3(...back)).normalize()
      const side = new Vector3().crossVectors(peak, direction).normalize()
      const base = peak.clone().addScaledVector(direction, -0.034)
      arrows.push(
        ...peak.toArray(), ...base.clone().addScaledVector(side, 0.018).toArray(),
        ...peak.toArray(), ...base.clone().addScaledVector(side, -0.018).toArray(),
      )
    }
  })
  return {
    positions: new Float32Array(positions),
    progress: new Float32Array(progress),
    phase: new Float32Array(phase),
    arrows: new Float32Array(arrows),
  }
}

function EarthSurface({ boundaries }: { boundaries: boolean }) {
  const [land, outlines] = useLoader(TextureLoader, [landMap, boundaryMap])
  const uniforms = useMemo(() => ({ land: { value: land } }), [land])

  return (
    <>
      <mesh>
        <sphereGeometry args={[1, 72, 48]} />
        <shaderMaterial uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={surfaceFragment} />
      </mesh>
      {boundaries && (
        <mesh>
          <sphereGeometry args={[1.002, 72, 48]} />
          <meshBasicMaterial map={outlines} color="#65bed1" opacity={0.64} transparent depthWrite={false} />
        </mesh>
      )}
      <mesh>
        <sphereGeometry args={[1.1, 56, 40]} />
        <shaderMaterial
          vertexShader={surfaceVertex} fragmentShader={atmosphereFragment}
          side={BackSide} transparent depthWrite={false} blending={AdditiveBlending}
        />
      </mesh>
    </>
  )
}

function ConnectionArcs({ animated, motion, connections }: {
  animated: boolean
  motion: boolean
  connections: readonly GlobeRoute[]
}) {
  const lineBuffers = useMemo(() => buildRouteBuffers(connections), [connections])
  const material = useRef<ShaderMaterial>(null)
  const pulseMaterial = useRef<ShaderMaterial>(null)
  const time = useRef(0)
  const uniforms = useMemo(() => ({ time: { value: 0 }, pulses: { value: 0 } }), [])

  useFrame((state, delta) => {
    const lines = material.current?.uniforms
    const glow = pulseMaterial.current?.uniforms
    if (animated) {
      time.current = (time.current + Math.min(delta, 0.05)) % 100
      state.invalidate()
    }
    if (lines?.time && lines.pulses) {
      lines.time.value = time.current
      lines.pulses.value = Number(animated)
    }
    if (glow?.time && glow.pulses) {
      glow.time.value = time.current
      glow.pulses.value = Number(animated)
    }
  })

  return (
    <>
      <lineSegments frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lineBuffers.positions, 3]} />
          <bufferAttribute attach="attributes-progress" args={[lineBuffers.progress, 1]} />
          <bufferAttribute attach="attributes-phase" args={[lineBuffers.phase, 1]} />
        </bufferGeometry>
        <shaderMaterial ref={material} uniforms={uniforms} vertexShader={routeVertex} fragmentShader={routeFragment} transparent depthWrite={false} blending={AdditiveBlending} />
      </lineSegments>
      <lineSegments frustumCulled={false}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[lineBuffers.arrows, 3]} /></bufferGeometry>
        <lineBasicMaterial color="#67e5eb" transparent opacity={0.62} depthWrite={false} />
      </lineSegments>
      {motion && (
        <points frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[lineBuffers.positions, 3]} />
            <bufferAttribute attach="attributes-progress" args={[lineBuffers.progress, 1]} />
            <bufferAttribute attach="attributes-phase" args={[lineBuffers.phase, 1]} />
          </bufferGeometry>
          <shaderMaterial ref={pulseMaterial} uniforms={uniforms} vertexShader={pulseVertex} fragmentShader={pulseFragment} transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
      )}
    </>
  )
}

function HighlightedArcs({ connections, color, opacity = 1 }: {
  connections: readonly GlobeRoute[]
  color: string
  opacity?: number
}) {
  const buffer = useMemo(() => {
    const { positions, arrows } = buildRouteBuffers(connections)
    const combined = new Float32Array(positions.length + arrows.length)
    combined.set(positions)
    combined.set(arrows, positions.length)
    return combined
  }, [connections])
  if (!buffer.length) return null
  return (
    <lineSegments renderOrder={2} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[buffer, 3]} /></bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </lineSegments>
  )
}

function SceneConnections({ network, active, motion }: Pick<GlobeSceneProps, 'network' | 'active' | 'motion'>) {
  const connections = network?.routes ?? routes
  const available = useMemo(() => connections.filter((route) => route.available), [connections])
  const disabled = useMemo(() => connections.filter((route) => !route.available), [connections])
  const routeEdges = network?.pathEdges
  const currentEdge = network?.activeEdge
  const reversed = network?.reverseActiveEdge
  const shortest = useMemo(() => routeEdges ? available.filter((route) => routeEdges.has(route.id)) : [], [available, routeEdges])
  const highlighted = useMemo(() => available.filter((route) => route.id === currentEdge)
    .map((route) => reversed ? { ...route, points: [...route.points].reverse() } : route), [available, currentEdge, reversed])
  return (
    <>
      <ConnectionArcs connections={available} animated={!network && active && motion} motion={!network && motion} />
      {network && (
        <>
          <HighlightedArcs connections={disabled} color="#79899c" opacity={0.42} />
          <HighlightedArcs connections={shortest} color="#27c99a" />
          {highlighted.length > 0 && network.animateActive && <ConnectionArcs connections={highlighted} animated={active && motion} motion={motion} />}
          <HighlightedArcs connections={highlighted} color={network.activity === 'block' ? '#27c99a' : '#ffc474'} opacity={0.9} />
        </>
      )}
    </>
  )
}

function CameraRig({ city, cameraCommand, active, motion, rotation, onOrbit }: GlobeSceneProps) {
  const { camera, gl, invalidate } = useThree()
  const orbit = useRef<OrbitControls | null>(null)
  const destination = useRef<Vector3 | null>(null)
  const zoomTarget = useRef<number | null>(null)
  const selection = useRef<string>(cities[0].id)
  const userOrbit = useRef(false)
  const manualUntil = useRef(0)
  const vectors = useMemo(() => ({ start: new Vector3(), inputStart: new Vector3(), turn: new Quaternion(), step: new Quaternion() }), [])

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement)
    controls.enablePan = false
    controls.dampingFactor = 0.09
    controls.autoRotateSpeed = 0.62
    controls.minDistance = minDistance
    controls.maxDistance = maxDistance
    controls.rotateSpeed = 0.56
    orbit.current = controls
    let lastEvent = -Infinity

    const change = () => invalidate()
    const start = () => {
      userOrbit.current = true
      vectors.inputStart.copy(camera.position)
      destination.current = null
      zoomTarget.current = null
    }
    const end = () => {
      const now = performance.now()
      userOrbit.current = false
      manualUntil.current = now + 1600
      if (camera.position.distanceToSquared(vectors.inputStart) > 0.000001 && now - lastEvent > 380) {
        onOrbit()
        lastEvent = now
      }
      invalidate()
    }
    controls.addEventListener('change', change)
    controls.addEventListener('start', start)
    controls.addEventListener('end', end)
    invalidate()
    return () => {
      controls.removeEventListener('change', change)
      controls.removeEventListener('start', start)
      controls.removeEventListener('end', end)
      controls.dispose()
      orbit.current = null
    }
  }, [camera, gl, invalidate, onOrbit, vectors])

  useEffect(() => {
    if (selection.current === city.id) return
    selection.current = city.id
    destination.current = new Vector3(...globePoint(city))
    invalidate()
  }, [city, invalidate])

  useEffect(() => {
    if (!cameraCommand) return
    const { action } = cameraCommand
    manualUntil.current = performance.now() + 1600
    if (action === 'reset') {
      destination.current = cameraHome.clone().normalize()
      zoomTarget.current = cameraHome.length()
    } else if (action === 'zoom-in' || action === 'zoom-out') {
      const factor = action === 'zoom-in' ? 0.81 : 1.23
      zoomTarget.current = Math.min(maxDistance, Math.max(minDistance, (zoomTarget.current ?? camera.position.length()) * factor))
    } else {
      const angles = new Spherical().setFromVector3(destination.current ?? camera.position)
      if (action === 'left') angles.theta += 0.23
      if (action === 'right') angles.theta -= 0.23
      if (action === 'up') angles.phi += 0.19
      if (action === 'down') angles.phi -= 0.19
      destination.current = new Vector3().setFromSpherical(angles.makeSafe()).normalize()
    }
    invalidate()
  }, [camera, cameraCommand, invalidate])

  useEffect(() => {
    invalidate()
  }, [active, rotation, motion, invalidate])

  useFrame((state, delta) => {
    const controls = orbit.current
    if (!controls) return
    const dt = Math.min(delta, 0.05)
    const ease = motion && active ? 1 - Math.exp(-dt * 7) : 1
    const target = destination.current
    if (target) {
      const distance = camera.position.length()
      const start = vectors.start.copy(camera.position).normalize()
      if (start.distanceToSquared(target) < 0.000025 || ease === 1) {
        camera.position.copy(target).multiplyScalar(distance)
        destination.current = null
      } else {
        vectors.turn.setFromUnitVectors(start, target)
        vectors.step.identity().slerp(vectors.turn, ease)
        camera.position.applyQuaternion(vectors.step)
      }
    }
    if (zoomTarget.current !== null) {
      const distance = camera.position.length()
      if (Math.abs(zoomTarget.current - distance) < 0.008 || ease === 1) {
        camera.position.setLength(zoomTarget.current)
        zoomTarget.current = null
      } else {
        camera.position.setLength(distance + (zoomTarget.current - distance) * ease)
      }
    }
    const rotating = active && motion && rotation && !userOrbit.current
    controls.enableDamping = active && motion && !target
    controls.autoRotate = rotating && !target && performance.now() >= manualUntil.current
    controls.update(dt)
    if (active && (rotating || destination.current || zoomTarget.current !== null)) state.invalidate()
  }, -2)

  return null
}

function ProjectedMarkers({ markers, hubs }: Pick<GlobeSceneProps, 'markers' | 'hubs'>) {
  const projected = useMemo(() => new Vector3(), [])
  const markerPositions = useMemo(() => hubs.map((hub) => new Vector3(...globePoint(hub, 1.01))), [hubs])
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld()
    hubs.forEach((hub, index) => {
      const marker = markers.current.get(hub.id)
      const position = markerPositions[index]
      if (!marker || !position) return
      projected.copy(position).project(camera)
      const visible = position.dot(camera.position) > 1.035 && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1
      if (marker.style.visibility !== (visible ? 'visible' : 'hidden')) marker.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) return
      const x = (projected.x + 1) * size.width * 0.5
      const y = (1 - projected.y) * size.height * 0.5
      const side = size.width - x < 125 ? 'left' : 'right'
      if (marker.dataset.side !== side) marker.dataset.side = side
      marker.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    })
  }, -1)
  return null
}

function SceneContent(props: GlobeSceneProps) {
  const { gl, invalidate } = useThree()
  const { onFailure, onReady, layers, active, motion } = props
  useEffect(() => {
    const canvas = gl.domElement
    const handleLoss = () => onFailure('The WebGL context was lost.')
    canvas.addEventListener('webglcontextlost', handleLoss, { once: true })
    onReady()
    invalidate()
    return () => canvas.removeEventListener('webglcontextlost', handleLoss)
  }, [gl, invalidate, onFailure, onReady])

  // Wake the demand loop when only flags or motion preferences change.
  useEffect(() => {
    invalidate()
  }, [active, invalidate, layers, motion])

  return (
    <>
      <CameraRig {...props} />
      <EarthSurface boundaries={layers.boundaries} />
      {layers.connections && <SceneConnections network={props.network} active={active} motion={motion} />}
      {layers.nodes && <ProjectedMarkers markers={props.markers} hubs={props.hubs} />}
    </>
  )
}

function GlobeScene(props: GlobeSceneProps) {
  return (
    <div className="globe-canvas" aria-hidden="true">
      <Canvas camera={cameraConfig} dpr={[1, 1.5]} frameloop="demand" gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}>
        <SceneContent {...props} />
      </Canvas>
    </div>
  )
}

export default memo(GlobeScene)
