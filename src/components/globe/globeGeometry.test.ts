import { describe, expect, it } from 'vitest'
import { cities } from '../../data/cities'
import { arcPoints, globePoint, mapArcPath, mapPoint, routes, type Point3 } from './globeGeometry'

function expectPoint(actual: Point3 | undefined, expected: Point3) {
  expect(actual).toBeDefined()
  for (const [index, value] of expected.entries()) expect(actual?.[index]).toBeCloseTo(value, 9)
}

describe('globe geography', () => {
  it('puts the prime meridian and eastern longitudes on the matching sphere UVs', () => {
    expectPoint(globePoint({ latitude: 0, longitude: 0 }), [1, 0, 0])
    expectPoint(globePoint({ latitude: 0, longitude: 90 }), [0, 0, -1])
    expectPoint(globePoint({ latitude: 90, longitude: 0 }), [0, 1, 0])
    expect(mapPoint({ latitude: 45, longitude: -90 })).toEqual([0.25, 0.25])
  })

  it('raises each directed route above Earth and joins its two real coordinates', () => {
    expect(new Set(routes.map(({ from, to }) => `${from.id}:${to.id}`)).size).toBe(routes.length)
    expect(new Set(routes.flatMap(({ from, to }) => [from.id, to.id])).size).toBe(cities.length)
    for (const { from, to, points } of routes) {
      expect(from.id).not.toBe(to.id)
      expectPoint(points[0], globePoint(from, 1.014))
      expectPoint(points.at(-1), globePoint(to, 1.014))
      expect(Math.max(...points.map((point) => Math.hypot(...point)))).toBeGreaterThan(1.05)
      expect(points.every((point) => Math.hypot(...point) > 1)).toBe(true)
    }
  })

  it('unwraps a route across the antimeridian for clipped 2D map copies', () => {
    const positions = arcPoints({ latitude: 20, longitude: 175 }, { latitude: 20, longitude: -175 }, 8)
    const longitudes = [...mapArcPath(positions).matchAll(/[ML]([\d.]+),/g)].map((match) => Number(match[1]))
    expect(longitudes).toHaveLength(9)
    expect(longitudes[0]).toBeCloseTo(986.11, 2)
    expect(longitudes.at(-1)).toBeCloseTo(1013.89, 2)
    expect(Math.max(...longitudes) - Math.min(...longitudes)).toBeLessThan(30)
  })

  it('handles degenerate and antipodal paths without invalid coordinates', () => {
    const origin = { latitude: 0, longitude: 0 }
    expect(arcPoints(origin, origin)).toEqual([[1, 0, -0], [1, 0, -0]])
    const opposite = { latitude: 0, longitude: 180 }
    const points = arcPoints(origin, opposite)
    expectPoint(points.at(-1), globePoint(opposite, 1.014))
    expect(points.every((point) => point.every(Number.isFinite))).toBe(true)
  })
})
