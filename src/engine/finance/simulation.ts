import { createWorld, dayPerMonth } from './banking'
import { activatePolicies, remunerateReserves } from './centralBank'
import { settleDueLoans } from './credit'
import { createAnchor, type AnchorToken, type BlockExchange } from './digitalRails'
import { shockFx } from './foreignExchange'
import { createPaymentRail, progressPayments, type PaymentRail } from './payments'
import { accrueSavings } from './savings'

export interface FinancialSimulation {
  readonly world: ReturnType<typeof createWorld>
  readonly rail: PaymentRail
  readonly anchor: AnchorToken
  readonly block: BlockExchange | null
  readonly seed: number
}

export function createSimulation(seed = 42): FinancialSimulation {
  if (!Number.isSafeInteger(seed)) throw new Error('Use a whole-number scenario seed.')
  const baseline = createPaymentRail()
  const shock = seed === 42 ? 0 : ((Math.imul(seed, 1664525) + 1013904223) >>> 0) % 1501 - 750
  const rail = shock ? { ...baseline, market: shockFx(baseline.market, 'USD', shock, 0) } : baseline
  return { world: createWorld(), rail, anchor: createAnchor(), block: null, seed }
}

export function advanceSimulation(state: FinancialSimulation, days = 1): FinancialSimulation {
  if (!Number.isSafeInteger(days) || days < 1 || days > 360 || state.world.tick + days > 18_000) throw new Error('Advance 1–360 days within the 18,000-day scenario limit.')
  let { world, rail } = state
  for (let index = 0; index < days; index++) {
    world = activatePolicies({ ...world, tick: world.tick + 1 })
    const settled = progressPayments(world, rail)
    world = settled.world
    rail = settled.rail
    world = settleDueLoans(world)
    if (world.tick % dayPerMonth === 0) world = remunerateReserves(accrueSavings(world))
  }
  return { ...state, world, rail }
}
