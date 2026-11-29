import { cities, type SimulationCity } from '../../data/cities'
import { demoConnections } from '../../data/globe'

export type Point3 = [number, number, number]
type Coordinates = { latitude: number; longitude: number }
const radians = Math.PI / 180

// Matches Three's SphereGeometry UVs for an equirectangular texture.
export function globePoint({ latitude, longitude }: Coordinates, radius = 1): Point3 {
  const phi = latitude * radians
  const lambda = longitude * radians
  return [
    radius * Math.cos(phi) * Math.cos(lambda),
    radius * Math.sin(phi),
    -radius * Math.cos(phi) * Math.sin(lambda),
  ]
}

export function mapPoint({ latitude, longitude }: Coordinates): [number, number] {
  return [(longitude + 180) / 360, (90 - latitude) / 180]
}

export function arcPoints(from: Coordinates, to: Coordinates, segments = 48): Point3[] {
  const start = globePoint(from)
  const end = globePoint(to)
  const dot = Math.max(-1, Math.min(1, start[0] * end[0] + start[1] * end[1] + start[2] * end[2]))
  const angle = Math.acos(dot)
  let tangent: Point3 = [end[0] - start[0] * dot, end[1] - start[1] * dot, end[2] - start[2] * dot]
  // An antipodal route has multiple shortest paths. Choose a stable perpendicular.
  if (Math.hypot(...tangent) < 1e-9) {
    tangent = Math.abs(start[1]) < 0.8
      ? [start[2], 0, -start[0]]
      : [-start[1], start[0], 0]
  }
  const tangentLength = Math.hypot(...tangent)
  if (angle < 1e-9) return [start, end]

  return Array.from({ length: segments + 1 }, (_, index) => {
    const progress = index / segments
    const along = progress * angle
    const height = 1.014 + Math.sin(Math.PI * progress) * Math.min(0.29, angle * 0.13)
    const fromWeight = Math.cos(along) * height
    const tangentWeight = Math.sin(along) * height / tangentLength
    return [
      start[0] * fromWeight + tangent[0] * tangentWeight,
      start[1] * fromWeight + tangent[1] * tangentWeight,
      start[2] * fromWeight + tangent[2] * tangentWeight,
    ]
  })
}

export function mapArcPath(points: Point3[]): string {
  let previousX: number | undefined
  return points.map(([x, y, z], index) => {
    const latitude = Math.asin(y / Math.hypot(x, y, z)) / radians
    const longitude = Math.atan2(-z, x) / radians
    const [rawX, rawY] = mapPoint({ latitude, longitude })
    const unwrappedX = previousX === undefined ? rawX : rawX + Math.round(previousX - rawX)
    previousX = unwrappedX
    return `${index === 0 ? 'M' : 'L'}${(unwrappedX * 1000).toFixed(2)},${(rawY * 500).toFixed(2)}`
  }).join(' ')
}

export interface GlobeRoute {
  id: string
  from: SimulationCity
  to: SimulationCity
  points: Point3[]
  directed: boolean
  available: boolean
}

export function geographicRoute(id: string, from: string, to: string, directed: boolean, available: boolean): GlobeRoute {
  const departure = cities.find((city) => city.id === from)
  const destination = cities.find((city) => city.id === to)
  if (!departure || !destination) throw new Error('A demo connection references an unknown hub')
  return { id, from: departure, to: destination, points: arcPoints(departure, destination), directed, available }
}

export const routes = demoConnections.map(({ from, to }) => geographicRoute(`${from}-${to}`, from, to, true, true))
