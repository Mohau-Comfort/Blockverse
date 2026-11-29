import { balance, credit, debit } from './accounting'
import { bankAt, book, centralId, facilityId, post, record, reserveId, type FinancialWorld } from './banking'
import { assertAmount, basisPoints, type CurrencyCode } from './money'

export function policyAt(world: FinancialWorld, currency: CurrencyCode) {
  const policy = world.policies.get(currency)
  if (!policy) throw new Error('Unknown monetary jurisdiction.')
  return policy
}

export function announcePolicy(world: FinancialWorld, currency: CurrencyCode, annualBps: number, delay: number, sensitivity: number): FinancialWorld {
  if (!Number.isInteger(annualBps) || annualBps < 0 || annualBps > 3000
    || !Number.isInteger(delay) || delay < 1 || delay > 360 || !Number.isInteger(sensitivity) || Math.abs(sensitivity) > 2) {
    throw new Error('Use a policy rate of 0–30%, a delay of 1–360 days and a scenario sensitivity from −2 to 2.')
  }
  const current = policyAt(world, currency)
  return record({ ...world, policies: new Map(world.policies).set(currency, {
    ...current, anchor: current.effective, announced: annualBps, due: world.tick + delay, sensitivity,
  }) }, `${currency} policy announced at ${annualBps} basis points. Transmission is due on day ${world.tick + delay}.`)
}

export function activatePolicies(world: FinancialWorld): FinancialWorld {
  let next = world
  for (const [currency, policy] of world.policies) {
    if (policy.due !== world.tick) continue
    next = record({ ...next, policies: new Map(next.policies).set(currency, { ...policy, effective: policy.announced, due: -1 }) },
      `${currency} toy pass-through now uses ${policy.announced} basis points.`)
  }
  return next
}

export function transmission(world: FinancialWorld, currency: CurrencyCode) {
  const policy = policyAt(world, currency)
  const shock = (policy.effective - policy.anchor) * policy.sensitivity
  return { ...policy, referenceLoan: policy.effective + 400, savings: Math.max(0, policy.effective - 220),
    demandPressure: -shock, spendingPressure: -shock, inflationPressure: -shock, exchangePressure: shock }
}

export function reserveFacility(world: FinancialWorld, id: string, amount: bigint, operation: 'advance' | 'repay', emergency = false): FinancialWorld {
  assertAmount(amount)
  const bank = bankAt(world, id)
  const grant = operation === 'advance'
  return post(world, `${bank.name} ${grant ? emergency ? 'received emergency liquidity' : 'received a reserve advance' : 'repaid a reserve advance'}.`, [
    [id, grant ? [debit('reserve', amount), credit('facility', amount)] : [debit('facility', amount), credit('reserve', amount)]],
    [centralId(bank.currency), grant ? [debit(facilityId(id), amount), credit(reserveId(id), amount)]
      : [debit(reserveId(id), amount), credit(facilityId(id), amount)]],
  ])
}

export function bondTrade(world: FinancialWorld, id: string, amount: bigint, action: 'purchase' | 'sale'): FinancialWorld {
  assertAmount(amount)
  const bank = bankAt(world, id)
  const buy = action === 'purchase'
  return post(world, `${bank.currency} central bank ${buy ? 'bought' : 'sold'} government bonds at book value.`, [
    [bank.id, buy ? [debit('reserve', amount), credit('bonds', amount)] : [debit('bonds', amount), credit('reserve', amount)]],
    [centralId(bank.currency), buy ? [debit('bonds', amount), credit(reserveId(id), amount)] : [debit(reserveId(id), amount), credit('bonds', amount)]],
  ])
}

export function remunerateReserves(world: FinancialWorld): FinancialWorld {
  let next = world
  for (const { currency, id, name } of world.banks) {
    const rate = Math.max(0, policyAt(next, currency).effective - 250)
    const interest = basisPoints(balance(book(next, id), 'reserve'), rate, 12)
    if (!interest) continue
    next = post(next, `Credited monthly reserve interest to ${name}.`, [
      [centralId(currency), [debit('reserve-interest', interest), credit(reserveId(id), interest)]],
      [id, [debit('reserve', interest), credit('interest-income', interest)]],
    ])
  }
  return next
}
