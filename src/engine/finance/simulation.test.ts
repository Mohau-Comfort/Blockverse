import { expect, it } from 'vitest'
import { depositBalance, reconciles } from './banking'
import { bankRun, createCrisis, crisisDefault, crisisHealth, crisisInterbankPayment, emergencyAdvance, insurancePayout, recapitalise } from './crisis'
import { issueLoan } from './credit'
import { advanceSimulation, createSimulation } from './simulation'

it('uses one virtual clock and processes scheduled events once regardless of stepping granularity', () => {
  const seed = createSimulation(23)
  expect(seed).toEqual(createSimulation(23))
  const state = { ...seed, world: issueLoan(seed.world, 'naledi', 'personal', 200_000n, 6, false) }
  const batch = advanceSimulation(state, 60)
  let stepped = state
  for (let day = 0; day < 60; day++) stepped = advanceSimulation(stepped)
  expect(batch).toEqual(stepped)
  expect(batch.world.loans[0]?.remaining).toBe(4)
  expect(batch.world.events.filter(({ text }) => text.includes('contractual savings')).map(({ tick }) => tick)).toEqual([30, 60])
  expect(createSimulation(23)).toEqual(seed)
  expect(reconciles(batch.world)).toBe(true)
})

it('distinguishes an illiquid bank from an insolvent bank and reconciles rescue operations', () => {
  const before = createCrisis()
  const afterRun = bankRun(before)
  expect(crisisHealth(afterRun)).toMatchObject({ solvent: true, canSettleTest: false })
  expect(() => crisisInterbankPayment(afterRun)).toThrow(/insufficient reserves/)
  const loss = crisisDefault(afterRun)
  expect(crisisHealth(loss).solvent).toBe(false)
  const emergency = emergencyAdvance(loss, 10_000_000n)
  expect(crisisHealth(emergency).equity).toBe(crisisHealth(loss).equity)
  expect(crisisHealth(crisisInterbankPayment(emergency)).solvent).toBe(false)
  const insured = insurancePayout(emergency, 500_000n)
  expect(depositBalance(insured.world, 'naledi-insured')).toBe(500_000n)
  expect(() => insurancePayout(insured, 5_000_000n)).toThrow(/coverage/)
  const recap = recapitalise(insured, 55_000_000n)
  expect(crisisHealth(recap).solvent).toBe(true)
  expect(reconciles(recap.world)).toBe(true)
  expect(before.world.tick).toBe(0)
})
