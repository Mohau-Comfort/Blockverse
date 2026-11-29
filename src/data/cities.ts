export interface SimulationCity {
  id: string
  name: string
  country: string
  currency: 'ZAR' | 'GBP' | 'USD' | 'AED' | 'SGD' | 'JPY'
  latitude: number
  longitude: number
}

// Approximate city-centre coordinates for fictional scenario hubs.
export const cities = [
  { id: 'jnb', name: 'Johannesburg', country: 'South Africa', currency: 'ZAR', latitude: -26.2041, longitude: 28.0473 },
  { id: 'lon', name: 'London', country: 'United Kingdom', currency: 'GBP', latitude: 51.5072, longitude: -0.1276 },
  { id: 'nyc', name: 'New York', country: 'United States', currency: 'USD', latitude: 40.7128, longitude: -74.006 },
  { id: 'dxb', name: 'Dubai', country: 'United Arab Emirates', currency: 'AED', latitude: 25.2048, longitude: 55.2708 },
  { id: 'sin', name: 'Singapore', country: 'Singapore', currency: 'SGD', latitude: 1.3521, longitude: 103.8198 },
  { id: 'tyo', name: 'Tokyo', country: 'Japan', currency: 'JPY', latitude: 35.6762, longitude: 139.6503 },
] as const satisfies readonly [SimulationCity, ...SimulationCity[]]

export type ScenarioHub = (typeof cities)[number]
export type CityId = ScenarioHub['id']
