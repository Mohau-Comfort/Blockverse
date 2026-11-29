import { describe, expect, it } from 'vitest'
import { comparisonCase, comparisons } from './comparisons'
import { histories } from './history'
import { references } from './catalogue'
import { mineHeader } from '../engine/blockchain/mining'

const mine = (header: Parameters<typeof mineHeader>[0]) => mineHeader(header, {})

describe('scenario comparisons', () => {
  it('runs both choices independently for every comparison', async () => {
    for (const preset of comparisons) {
      const [baseline, alternative] = await Promise.all([
        comparisonCase(preset, preset.choices[0]!.value, mine),
        comparisonCase(preset, preset.choices.at(-1)!.value, mine),
      ])
      expect(baseline.map(([label]) => label)).toEqual(alternative.map(([label]) => label))
      expect(baseline).not.toEqual(alternative)
    }
  })

  it('keeps the seed and opening conditions stable and validates scenario choices', async () => {
    const preset = comparisons.find(({ id }) => id === 'wealth')!
    const baseline = await comparisonCase(preset, 1, mine)
    await comparisonCase(preset, 0, mine)
    expect(await comparisonCase(preset, 1, mine)).toEqual(baseline)
    await expect(comparisonCase(preset, 999, mine)).rejects.toThrow('listed')
  })

  it('identifies fictional history separately and links every historical scenario to a reference', () => {
    expect(histories.filter((scenario) => !scenario.reference).map(({ id }) => id)).toEqual(['sovereign'])
    for (const scenario of histories) {
      if (scenario.reference) expect(references.some(({ id }) => id === scenario.reference)).toBe(true)
      expect(scenario.launch.path.startsWith('/academy/')).toBe(true)
    }
  })
})
