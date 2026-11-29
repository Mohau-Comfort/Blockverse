import { describe, expect, it } from 'vitest'
import { lessons, paths, references } from './catalogue'
import { catalogueIssues } from './integrity'
import { courseProgress, decodeProgress, freshProgress, progressKey, readProgress, recommendedLesson, recordAttempt, saveProgress, serializeProgress } from './progress'

describe('Academy catalogue and progress', () => {
  it('publishes eight valid paths and detects duplicates, bad links and prerequisite cycles', () => {
    expect(paths).toHaveLength(8)
    expect(catalogueIssues(lessons, paths, references)).toEqual([])
    const first = lessons[0]!
    const broken = { ...first, prerequisites: [{ lesson: first.id }, { lesson: 'missing' }] }
    const issues = catalogueIssues([broken, ...lessons.slice(1), broken], paths, references)
    expect(issues.some((issue) => issue.includes('duplicate lesson'))).toBe(true)
    expect(issues.some((issue) => issue.includes('Circular prerequisite'))).toBe(true)
    expect(issues.some((issue) => issue.includes('Unknown prerequisite'))).toBe(true)
  })

  it('computes completion from passed results and preserves past completion on retries', () => {
    const start = freshProgress()
    const quiz = lessons[0]!.quiz.id
    const failed = { quiz, missed: ['concept'], score: 67, passed: false }
    const passed = { quiz, missed: [], score: 100, passed: true }
    expect(recordAttempt(start, failed).completed).toEqual([])
    let finished = recordAttempt(start, passed)
    for (let attempt = 0; attempt < 25; attempt++) finished = recordAttempt(finished, failed)
    expect(finished.completed).toEqual(['cash-and-deposits'])
    expect(finished.attempts).toHaveLength(21)
    expect(courseProgress(paths[0]!.courses[0]!, finished)).toEqual({ completed: 1, total: 1, percent: 100 })
    expect(recommendedLesson(start)?.id).toBe('cash-and-deposits')
    expect(recommendedLesson(finished)?.id).toBe('real-wealth')
    expect(decodeProgress(serializeProgress(finished))).toEqual(finished)
  })

  it('persists locally, migrates v1, and recovers from corrupt or unavailable storage', () => {
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, data: string) => { values.set(key, data) }, removeItem: (key: string) => { values.delete(key) } }
    const preference = { ...freshProgress(), preference: 'advanced' as const }
    saveProgress(preference, storage)
    expect(readProgress(storage)).toEqual(preference)
    values.set(progressKey, JSON.stringify({ ...preference, version: 1, onboardingComplete: true }))
    expect(readProgress(storage).onboarding).toEqual({ status: 'complete', step: 4 })
    values.set(progressKey, 'broken')
    expect(readProgress(storage)).toEqual(freshProgress())
    expect(readProgress({ ...storage, getItem() { throw new Error('Disabled') } })).toEqual(freshProgress())
  })

  it('rejects unsupported imports, unearned completion, unknown IDs and fabricated scores', () => {
    for (const value of [
      { ...freshProgress(), version: 41 }, { ...freshProgress(), lastLesson: 'missing' },
      { ...freshProgress(), completed: ['cash-and-deposits'] },
      { ...freshProgress(), attempts: [{ quiz: lessons[0]!.quiz.id, missed: ['concept'], score: 100, passed: true }] },
      { ...freshProgress(), onboarding: { status: 'active', step: Infinity } },
    ]) expect(() => decodeProgress(JSON.stringify(value))).toThrow()
  })
})
