import { centralId } from '../finance/banking'
import type { CurrencyCode } from '../finance/money'
import type { Commodity, Country, CountryId, EconomicRegion, Inventory, Product, ProductionFacility, TradeAgreement } from './types'

export const commodities: Readonly<Record<Product, Commodity>> = {
  oil: { id: 'oil', label: 'Crude oil', basePrice: 1100n, storable: true, sector: 'extraction' },
  gas: { id: 'gas', label: 'Natural gas', basePrice: 650n, storable: true, sector: 'extraction' },
  coal: { id: 'coal', label: 'Coal', basePrice: 500n, storable: true, sector: 'extraction' },
  gold: { id: 'gold', label: 'Gold', basePrice: 4200n, storable: true, sector: 'extraction' },
  platinum: { id: 'platinum', label: 'Platinum', basePrice: 3800n, storable: true, sector: 'extraction' },
  iron: { id: 'iron', label: 'Iron ore', basePrice: 550n, storable: true, sector: 'extraction' },
  copper: { id: 'copper', label: 'Copper', basePrice: 1250n, storable: true, sector: 'extraction' },
  wheat: { id: 'wheat', label: 'Wheat', basePrice: 350n, storable: true, sector: 'agriculture' },
  maize: { id: 'maize', label: 'Maize', basePrice: 300n, storable: true, sector: 'agriculture' },
  power: { id: 'power', label: 'Electricity', basePrice: 320n, storable: false, sector: 'services' },
  components: { id: 'components', label: 'Industrial components', basePrice: 3600n, storable: true, sector: 'manufacturing' },
  chips: { id: 'chips', label: 'Semiconductors', basePrice: 5800n, storable: true, sector: 'manufacturing' },
  transport: { id: 'transport', label: 'Transport services', basePrice: 1300n, storable: false, sector: 'services' },
  housing: { id: 'housing', label: 'Housing services', basePrice: 2800n, storable: false, sector: 'services' },
}

export const products = Object.keys(commodities) as Product[]
export const byProduct = <T>(build: (product: Product) => T) =>
  Object.fromEntries(products.map((product) => [product, build(product)])) as Record<Product, T>

const factory = (output: Product, capacity: number, inputs: Partial<Inventory>, yieldUnits = 1): ProductionFacility =>
  ({ capacity, industry: { sector: commodities[output].sector, recipe: { output, inputs, yield: yieldUnits } } })

function country(id: CountryId, name: string, region: EconomicRegion, latitude: number, longitude: number,
  currency: CurrencyCode, bank: string, population: number, resources: Partial<Inventory>, manufacturing: number, services: number): Country {
  return {
    id, name, region, latitude, longitude, currency, bank, population, workingAgeBps: 6700,
    monetaryAuthority: centralId(currency), treasury: 'macro-treasury-' + id,
    resources: products.flatMap((product) => resources[product] ? [{ product, capacity: resources[product] }] : []),
    facilities: [
      factory('power', services * 4, { coal: 1 }, 5),
      factory('components', manufacturing, { iron: 1, copper: 1, power: 1 }, 2),
      factory('chips', Math.floor(manufacturing / 2), { components: 1, power: 1 }),
      factory('transport', services, { oil: 1 }, 3),
      factory('housing', services, {}, 2),
    ],
  }
}

// Marker locations are selected cities. Profiles and quantities are fictional.
export const countries = [
  country('za', 'South Africa', 'Africa', -26.2041, 28.0473, 'ZAR', 'aster', 8000, { platinum: 480, coal: 600, gold: 110, maize: 260, iron: 160 }, 55, 110),
  country('us', 'United States', 'Americas', 40.7128, -74.006, 'USD', 'harbor', 12000, { oil: 540, gas: 480, wheat: 280, maize: 460, copper: 240, iron: 240, coal: 330 }, 160, 170),
  country('cn', 'China', 'Asia', 39.9042, 116.4074, 'CNY', 'jade', 14400, { coal: 780, iron: 540, copper: 510, maize: 400 }, 240, 200),
  country('gb', 'United Kingdom', 'Europe', 51.5072, -0.1276, 'GBP', 'crown', 6700, { gas: 220, oil: 160, wheat: 180 }, 65, 145),
  country('de', 'Germany', 'Europe', 52.52, 13.405, 'EUR', 'lumen', 7600, { coal: 290, wheat: 260, iron: 190 }, 160, 145),
  country('jp', 'Japan', 'Asia', 35.6762, 139.6503, 'JPY', 'kumo', 9200, { copper: 80, coal: 90, wheat: 70 }, 190, 165),
  country('in', 'India', 'Asia', 28.6139, 77.209, 'INR', 'indigo', 13800, { iron: 360, coal: 650, wheat: 460, maize: 270 }, 145, 150),
  country('br', 'Brazil', 'Americas', -23.5505, -46.6333, 'BRL', 'verda', 9700, { iron: 600, maize: 570, wheat: 200, oil: 310 }, 70, 130),
  country('ru', 'Russia', 'Europe', 55.7558, 37.6173, 'RUB', 'polaris', 8900, { gas: 730, oil: 630, wheat: 420, coal: 510 }, 90, 125),
  country('sa', 'Saudi Arabia', 'Asia', 24.7136, 46.6753, 'SAR', 'dune', 4900, { oil: 960, gas: 620, wheat: 100 }, 60, 110),
  country('ng', 'Nigeria', 'Africa', 6.5244, 3.3792, 'NGN', 'lagoon', 10100, { oil: 530, gas: 430, maize: 510, coal: 180 }, 45, 100),
  country('au', 'Australia', 'Oceania', -33.8688, 151.2093, 'AUD', 'coral', 4800, { iron: 680, coal: 690, gold: 270, wheat: 330, copper: 300 }, 85, 115),
  country('fr', 'France', 'Europe', 48.8566, 2.3522, 'EUR', 'lumen', 6900, { wheat: 520, maize: 300, iron: 140 }, 110, 150),
]

export const agreements: readonly TradeAgreement[] = [
  { partners: ['de', 'fr'], preferentialBps: 0 },
  { partners: ['za', 'ng'], preferentialBps: 200 },
  { partners: ['jp', 'au'], preferentialBps: 350 },
]

export const countryIds = countries.map(({ id }) => id)
