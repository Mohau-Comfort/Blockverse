import { describe, expect, it } from 'vitest'
import { cities } from './cities'
import { modes } from './modes'

describe('foundation datasets', () => {
  it('defines eight unique, URL-safe modes with mission previews', () => {
    expect(modes).toHaveLength(8)
    expect(new Set(modes.map(({ id }) => id)).size).toBe(8)
    for (const { id, mission } of modes) {
      expect(id).toMatch(/^[a-z]+(?:-[a-z]+)*$/)
      expect(mission.trim()).not.toBe('')
    }
  })

  it('includes the six scenario hubs with unique IDs and valid coordinates', () => {
    expect(cities.map(({ name }) => name)).toEqual(['Johannesburg', 'London', 'New York', 'Dubai', 'Singapore', 'Tokyo'])
    expect(new Set(cities.map(({ id }) => id)).size).toBe(6)
    for (const { latitude, longitude, currency } of cities) {
      expect(Math.abs(latitude)).toBeLessThanOrEqual(90)
      expect(Math.abs(longitude)).toBeLessThanOrEqual(180)
      expect(currency).toMatch(/^[A-Z]{3}$/)
    }
    expect(cities[0].currency).toBe('ZAR')
  })
})
