import { describe, expect, it } from 'vitest'
import { lessons, quizById } from './catalogue'
import { evaluateQuiz } from './assessment'
import { compareEnergy, compareRoutes, compareSavings, compareTariff, createLoan, remit } from './exercises'
import { initialiseChain, stepChain } from './chainExercise'
import { mineHeader } from '../engine/blockchain/mining'
import { inspectHospital } from '../engine/finance/procurement'
import { catalogueIssues } from './integrity'
import { glossary } from './glossary'
import { paths, references } from './catalogue'
import { explainRecentEvent } from './context'
import { freshProgress, onboardingAction } from './progress'

describe('isolated learning scenarios', () => {
  it('creates a loan and a settled remittance only inside disposable finance sessions', () => {
    expect(createLoan(2000).metrics).toEqual({ deposits: 200_000, loans: 200_000 })
    expect(createLoan(2000).completed).toBe(true)
    expect(remit(10_000).metrics.credited).toBe(79_280)
    expect(remit(100_000).completed).toBe(false)
    expect(remit(10_000)).toEqual(remit(10_000))
  })

  it('applies actual purchasing power and offline routing conditions', () => {
    expect(compareSavings(0).completed).toBe(false)
    expect(compareSavings(10).metrics).toEqual({ nominal: 121_000, real: 100_000 })
    expect(compareRoutes('C').completed).toBe(false)
    expect(compareRoutes('B').metrics).toEqual({ before: 4, after: 6 })
  })

  it('compares matched opening conditions and settles ordered shipments', async () => {
    const a = await compareEnergy(8)
    expect(a.completed).toBe(true)
    expect(a.metrics.basePower).toBeGreaterThan(a.metrics.shockedPower!)
    expect((await compareEnergy(8)).metrics).toEqual(a.metrics)
    expect((await compareEnergy(6)).completed).toBe(false)
    expect((await compareTariff(15)).completed).toBe(true)
  })

  it('confirms a signed transfer and independently rejects its altered history', async () => {
    let session = await initialiseChain()
    expect(session.result.completed).toBe(false)
    for (const stage of ['signed', 'relayed', 'mined', 'inspected', 'checked']) {
      session = await stepChain(session, (header) => mineHeader(header, {}))
      expect(session.stage).toBe(stage)
    }
    expect(session.result.completed).toBe(true)
    expect(session.result.metrics).toEqual({ confirmed: 1, rejected: 1 })
  })

  it('reconciles fictional spending and flags independent delivery and record discrepancies', async () => {
    const audit = await inspectHospital()
    expect(audit.reconciled).toBe(true)
    expect(audit.originalsMatch).toBe(true)
    expect(audit.alteredMatches).toBe(false)
    expect(audit.discrepancy).toBe(500_000_000n)
    expect(audit.invoiceMismatch).toBe(true)
  })
})

describe('Academy experience', () => {
  it('finds every glossary reference and completes or resumes the optional tour', () => {
    expect(catalogueIssues(lessons, paths, references, glossary)).toEqual([])
    let progress = onboardingAction(freshProgress(), 'start')
    progress = onboardingAction(progress, 'next')
    expect(onboardingAction(progress, 'start').onboarding).toEqual({ status: 'active', step: 1 })
    for (let index = 0; index < 4; index++) progress = onboardingAction(progress, 'next')
    expect(progress.onboarding.status).toBe('complete')
    expect(onboardingAction(progress, 'start').onboarding.step).toBe(0)
    expect(onboardingAction(progress, 'skip').onboarding.status).toBe('skipped')
  })

  it('scores multi-choice, tolerance and engine evidence without counting clicks', () => {
    const quiz = quizById.get('real-wealth-assessment')!
    const answers = { calculation: '1,210.01', risk: ['2', '1'] }
    expect(evaluateQuiz(quiz, answers, new Set()).missed).toEqual(['practical'])
    expect(evaluateQuiz(quiz, answers, new Set(['wealth'])).passed).toBe(true)
    expect(evaluateQuiz(quiz, { calculation: '1210.02', risk: ['1', '1'] }, new Set(['wealth'])).score).toBe(33)
    const ordering = quizById.get('loan-created-deposits-assessment')!
    expect(evaluateQuiz(ordering, { 'posting-order': ['2', '3', '1'], concept: '1' }, new Set(['banking'])).passed).toBe(true)
  })

  it('explains recognised events with their limits and leaves unseen causes unspecified', () => {
    expect(explainRecentEvent('global-trade', 'South Africa oil shock scheduled.')).toContain('Advance the month')
    expect(explainRecentEvent('global-trade', 'Consumer prices rose unexpectedly.')).toBeNull()
    expect(explainRecentEvent('banking', 'Currency values changed.')).toBeNull()
    expect(explainRecentEvent('blockchain', 'Tokyo rejected a block. COMMITMENT · Merkle root mismatch.')).toContain('rule named')
    expect(explainRecentEvent('computer-science', 'Skipped stale queue entry for B.')).toContain('lazy heap')
  })
})
