import { expect, it } from 'vitest'
import { mineHeader } from './mining'
import { runSecurityExperiment, type SecurityCase } from './security'

it.each<[SecurityCase, string]>([
  ['history', 'IDENTIFIER'], ['hash', 'HASH'], ['link', 'LINK'], ['remine', 'SIGNATURE'],
  ['forged', 'SIGNATURE'], ['funds', 'FUNDS'], ['duplicate', 'DUPLICATE'], ['double', 'NONCE'],
])('isolates the %s demonstration and reports %s', async (scenario, code) => {
  const result = await runSecurityExperiment(scenario, mineHeader)
  expect(result.at(-1)?.result).toMatch(new RegExp(`^${code}`))
  if (scenario === 'remine') expect(result[0]?.result).toMatch(/Target met/)
})

it.each<[SecurityCase, number, number]>([['partition', 1, 256], ['majority', 2, 32]])(
  'reconnects the %s exercise and adopts a valid survivor',
  async (scenario, height, work) => {
    const result = await runSecurityExperiment(scenario, mineHeader)
    expect(result.at(-1)?.result).toBe(`Height ${height} · work ${work} · 1 reorganisations`)
  },
  15_000,
)
