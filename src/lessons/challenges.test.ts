import { describe, expect, it } from 'vitest'
import { challenges, challengePoints } from './challengeRegistry'
import { runChallenge } from './challengeEngine'
import { mineHeader } from '../engine/blockchain/mining'
import { freshProgress, recordChallenge, recordAttempt, decodeProgress, serializeProgress } from './progress'
import { lessons } from './catalogue'

const mine = (header: Parameters<typeof mineHeader>[0]) => mineHeader(header, {})

describe('role challenges and achievements', () => {
  it('runs eight isolated roles and scores actual reported targets', async () => {
    for (const role of challenges) {
      const { result, readings } = await runChallenge(role.id, role.fields.map(({ initial }) => initial), mine)
      expect(readings.length).toBeGreaterThan(2)
      expect(result.score).toBe(challengePoints(role, result.met))
      expect(result.score).toBeGreaterThan(0)
    }
  })

  it('supports partial success and compares the same resource constraints', async () => {
    const local = await runChallenge('supply-director', [1, 39], mine)
    const regional = await runChallenge('supply-director', [2, 25], mine)
    expect(local.result.score).toBeLessThan(regional.result.score)
    expect(regional.result.score).toBe(100)
    expect((await runChallenge('auditor', [20, 2, 0], mine)).result.score).toBe(30)
    await expect(runChallenge('auditor', [101, 5, 1], mine)).rejects.toThrow()
  })

  it('persists verified scores and awards achievements once per completed requirement', async () => {
    const role = await runChallenge('auditor', [20, 5, 1], mine)
    let progress = recordChallenge(freshProgress(), role.result)
    const result = { quiz: lessons[0]!.quiz.id, score: 100, passed: true, missed: [] }
    progress = recordAttempt(recordAttempt(progress, result), result)
    expect(progress.achievements).toEqual(['first-transaction'])
    expect(decodeProgress(serializeProgress(progress))).toEqual(progress)
    expect(() => decodeProgress(JSON.stringify({ ...progress, achievements: ['financial-auditor'] }))).toThrow()
    expect(() => recordChallenge(progress, { ...role.result, score: 99 })).toThrow()
  })
})
