import type { FinancialSimulation } from '../finance/simulation'
import type { CurrencyCode, Money } from '../finance/money'
import type { Ledger } from '../finance/accounting'

export type EconomicRegion = 'Africa' | 'Americas' | 'Asia' | 'Europe' | 'Oceania'
export type EconomicSector = 'extraction' | 'agriculture' | 'manufacturing' | 'services'
export type CountryId = 'za' | 'us' | 'cn' | 'gb' | 'de' | 'jp' | 'in' | 'br' | 'ru' | 'sa' | 'ng' | 'au' | 'fr'
export type Product = 'oil' | 'gas' | 'coal' | 'gold' | 'platinum' | 'iron' | 'copper' | 'wheat' | 'maize'
  | 'power' | 'components' | 'chips' | 'transport' | 'housing'
export interface Commodity {
  readonly id: Product
  readonly label: string
  readonly basePrice: bigint
  readonly storable: boolean
  readonly sector: EconomicSector
}
export interface NaturalResource { readonly product: Product; readonly capacity: number }
export type Inventory = Readonly<Record<Product, number>>
export interface ProductionRecipe { readonly inputs: Readonly<Partial<Inventory>>; readonly output: Product; readonly yield: number }
export interface Industry { readonly sector: EconomicSector; readonly recipe: ProductionRecipe }
export interface ProductionFacility { readonly industry: Industry; readonly capacity: number }
export interface HouseholdSector { readonly participationBps: number; readonly preferenceBps: number }
export interface BusinessSector { readonly investmentBps: number; readonly productivityBps: number }
export interface Country {
  readonly id: CountryId
  readonly name: string
  readonly region: EconomicRegion
  readonly latitude: number
  readonly longitude: number
  readonly currency: CurrencyCode
  readonly bank: string
  readonly monetaryAuthority: string
  readonly treasury: string
  readonly population: number
  readonly workingAgeBps: number
  readonly resources: readonly NaturalResource[]
  readonly facilities: readonly ProductionFacility[]
}
export interface Market {
  readonly price: bigint; readonly costBps: number
  readonly demandBps: number; readonly supplyBps: number
  readonly demandElasticityBps: number; readonly supplyElasticityBps: number
  readonly floor?: bigint; readonly ceiling?: bigint
  readonly demand: number; readonly supply: number; readonly produced: number
  readonly shortage: number; readonly surplus: number
}
export interface LabourMarket {
  readonly force: number; readonly employed: number; readonly target: number; readonly skillsGap: number
  readonly wage: bigint; readonly responseMonths: number
  readonly sectors: Readonly<Record<EconomicSector, number>>
}
export interface FiscalPolicy { readonly taxBps: number; readonly purchases: number; readonly investment: number; readonly transfers: number }
export interface TariffPolicy {
  readonly importer: CountryId; readonly exporter: CountryId; readonly product: Product
  readonly rateBps: number; readonly fixed: bigint; readonly quota: number; readonly passThroughBps: number
}
export interface TradeAgreement { readonly partners: readonly [CountryId, CountryId]; readonly preferentialBps: number }
export interface SanctionsPolicy {
  readonly id: string; readonly from: CountryId; readonly against: CountryId
  readonly kind: 'trade' | 'export' | 'payment' | 'freeze'
  readonly product?: Product; readonly industry?: EconomicSector; readonly bank?: string
  readonly starts: number; readonly expires: number; readonly humanitarian: boolean
}
export interface EconomicShock {
  readonly country: CountryId; readonly product: Product
  readonly kind: 'supplyBps' | 'demandBps' | 'costBps'; readonly bps: number; readonly expires: number
}
export interface TradeRoute { readonly countries: readonly string[]; readonly edges: readonly string[]; readonly days: number }
export interface TradeTransaction {
  readonly id: string; readonly exporter: CountryId; readonly importer: CountryId
  readonly product: Product; readonly quantity: number; readonly value: bigint
  readonly shipping: bigint; readonly insurance: bigint; readonly duty: bigint; readonly landed: bigint
  readonly dutyMinor: bigint
  readonly invoice: Money; readonly route: TradeRoute
  readonly serviceInputs?: Readonly<Partial<Inventory>>
}
export interface Shipment {
  readonly trade: TradeTransaction; readonly period: number; readonly arrives: number
  readonly status: 'in-transit' | 'delivered' | 'rejected'; readonly reason?: string; readonly reference?: string
}
export interface SupplyChain { readonly country: CountryId; readonly facilities: readonly ProductionFacility[] }
export interface ProcurementContract {
  readonly id: string; readonly supplier: CountryId; readonly product: Product; readonly quantity: number; readonly ceiling: bigint
}
export interface PublicInfrastructureProject { readonly id: string; readonly country: CountryId; readonly contract: ProcurementContract }
export interface AuditRecord { readonly shipment: string; readonly payment: string; readonly digest: string }
export type EconomicIndicator = 'nominal' | 'real' | 'perCapita' | 'unemployment' | 'inflation' | 'tradeBalance' | 'debt' | 'budgetBalance'
export interface Expenditure {
  readonly consumption: bigint; readonly investment: bigint; readonly government: bigint
  readonly businessInvestment: bigint; readonly inventories: bigint
  readonly publicConsumption: bigint; readonly publicInvestment: bigint
  readonly exports: bigint; readonly imports: bigint
}
export interface EconomicSnapshot {
  readonly month: number; readonly current: Expenditure; readonly constant: Expenditure
  readonly nominal: bigint; readonly real: bigint; readonly growthBps: number | null
  readonly perCapita: bigint; readonly productivity: bigint; readonly unemploymentBps: number
  readonly cpi: bigint; readonly inflationBps: number; readonly tradeBalance: bigint
  readonly debt: bigint; readonly budgetBalance: bigint; readonly debtToGdpBps: number | null
  readonly tariffRevenue: bigint; readonly borrowingBps: number
}
export interface CountryEconomy {
  readonly country: Country
  readonly households: HouseholdSector; readonly businesses: BusinessSector
  readonly markets: Readonly<Record<Product, Market>>; readonly inventory: Inventory
  readonly labour: LabourMarket; readonly fiscal: FiscalPolicy; readonly treasury: Ledger
  readonly reserves: bigint; readonly fxMode: 'floating' | 'fixed' | 'managed'
  readonly confidenceBps: number; readonly capitalFlowBps: number
  readonly history: readonly EconomicSnapshot[]
}
export type EconomicEvent =
  | { readonly type: 'shipment'; readonly month: number; readonly message: string; readonly shipment: string }
  | { readonly type: 'policy' | 'shock' | 'period'; readonly month: number; readonly message: string }
export interface WorldSimulationState {
  readonly month: number; readonly countries: Readonly<Record<CountryId, CountryEconomy>>
  readonly finance: FinancialSimulation
  readonly shipments: readonly Shipment[]; readonly tariffs: readonly TariffPolicy[]
  readonly sanctions: readonly SanctionsPolicy[]; readonly shocks: readonly EconomicShock[]
  readonly agreements: readonly TradeAgreement[]; readonly events: readonly EconomicEvent[]
  readonly audits: readonly AuditRecord[]
  readonly charges: ReadonlyMap<string, bigint>
}
