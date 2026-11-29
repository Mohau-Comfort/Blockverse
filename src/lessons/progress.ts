import { lessonById, quizById, lessons } from './catalogue'
import { challengeById, challengePoints, earnedAchievements, validDecisions } from './challengeRegistry'
import type { ChallengeResult, Course, LearningProgress, QuizAttempt } from './types'

export const progressKey = 'blockverse:academy'
export const onboardingLength = 5
type ProgressStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const list = (value: unknown, accept: (item: string) => boolean): value is string[] =>
  Array.isArray(value) && value.every((id: unknown) => typeof id === 'string' && accept(id)) && new Set(value).size === value.length
export const freshProgress = (): LearningProgress => ({
  version: 2, completed: [], attempts: [], challenges: [], achievements: [], preference: 'beginner',
  onboarding: { status: 'new', step: 0 }, lastLesson: null,
})

export function scoreOf(total: number, missed: number) {
  return Math.round((total - missed) * 100 / total)
}

function readAttempt(value: unknown): QuizAttempt | null {
  if (!object(value) || typeof value.quiz !== 'string') return null
  const quiz = quizById.get(value.quiz)
  if (!quiz || !list(value.missed, (id) => quiz.questions.some((question) => question.id === id))) return null
  const score = scoreOf(quiz.questions.length, value.missed.length)
  const passed = score >= quiz.passPercent
  if (value.score !== score || value.passed !== passed) return null
  return { quiz: quiz.id, missed: [...value.missed], score, passed }
}

function readChallenge(value: unknown): ChallengeResult | null {
  if (!object(value) || typeof value.challenge !== 'string') return null
  const challenge = challengeById.get(value.challenge)
  if (!challenge || !Array.isArray(value.decisions) || !validDecisions(challenge, value.decisions)
    || !list(value.met, (id) => challenge.objectives.some((objective) => objective.id === id))) return null
  const score = challengePoints(challenge, value.met)
  return value.score === score ? { challenge: challenge.id, decisions: [...value.decisions], met: [...value.met], score } : null
}

export function decodeProgress(raw: string): LearningProgress {
  if (raw.length > 256_000) throw new Error('This progress file exceeds 256 KB.')
  const value: unknown = JSON.parse(raw)
  if (!object(value) || (value.version !== 1 && value.version !== 2)) throw new Error('Unsupported learning progress version.')
  const versionOne = value.version === 1
  const { completed, attempts, preference, lastLesson } = value
  const challengeResults = versionOne ? [] : value.challenges
  const achievementIds = versionOne ? [] : value.achievements
  const status = versionOne && typeof value.onboardingComplete === 'boolean'
    ? { status: value.onboardingComplete ? 'complete' : 'new', step: value.onboardingComplete ? onboardingLength - 1 : 0 }
    : value.onboarding
  if (!list(completed, (id) => lessonById.has(id)) || !Array.isArray(attempts) || attempts.length > 500
    || (preference !== 'beginner' && preference !== 'advanced' && preference !== 'developer')
    || (lastLesson !== null && (typeof lastLesson !== 'string' || !lessonById.has(lastLesson)))
    || !object(status) || (status.status !== 'new' && status.status !== 'active' && status.status !== 'complete' && status.status !== 'skipped')
    || typeof status.step !== 'number' || !Number.isInteger(status.step) || status.step < 0 || status.step >= onboardingLength
    || !Array.isArray(challengeResults) || challengeResults.length > 40 || !list(achievementIds, (id) => earnedAchievements(completed).includes(id))) {
    throw new Error('Invalid learning progress data.')
  }
  const validAttempts = attempts.map(readAttempt)
  const validChallenges = challengeResults.map(readChallenge)
  if (validChallenges.some((result) => !result) || validAttempts.some((attempt) => !attempt)
    || completed.some((id) => !validAttempts.some((attempt) => attempt?.passed && attempt.quiz === lessonById.get(id)?.quiz.id))) {
    throw new Error('A stored assessment result is invalid.')
  }
  return {
    version: 2, completed: [...completed], attempts: validAttempts.filter((attempt): attempt is QuizAttempt => attempt !== null),
    challenges: validChallenges.filter((result): result is ChallengeResult => result !== null), achievements: earnedAchievements(completed),
    preference, lastLesson, onboarding: { status: status.status, step: status.step },
  }
}

export function readProgress(storage?: ProgressStorage) {
  try {
    const raw = (storage ?? window.localStorage).getItem(progressKey)
    return raw ? decodeProgress(raw) : freshProgress()
  } catch {
    return freshProgress()
  }
}

export function saveProgress(progress: LearningProgress, storage?: ProgressStorage) {
  try {
    (storage ?? window.localStorage).setItem(progressKey, serializeProgress(progress))
  } catch {
    // Keep in-memory progress available when storage is disabled or full.
  }
}

export function serializeProgress(progress: LearningProgress) {
  return JSON.stringify(progress, null, 2)
}

export function recordAttempt(progress: LearningProgress, attempt: QuizAttempt): LearningProgress {
  const lesson = lessons.find(({ quiz }) => quiz.id === attempt.quiz)
  const validated = readAttempt(attempt)
  if (!lesson || !validated) throw new Error('Unknown or invalid assessment result.')
  const completed = new Set(progress.completed)
  if (validated.passed) completed.add(lesson.id)
  // Preserve the first passing result while keeping the latest twenty attempts per assessment.
  const prior = progress.attempts.filter(({ quiz }) => quiz === validated.quiz)
  const preserved = prior.find(({ passed }) => passed)
  const tail = prior.slice(-19)
  const remove = new Set(prior.filter((entry) => entry !== preserved && !tail.includes(entry)))
  return { ...progress, completed: [...completed], achievements: earnedAchievements([...completed]),
    attempts: [...progress.attempts.filter((entry) => !remove.has(entry)), validated] }
}

export function recordChallenge(progress: LearningProgress, result: ChallengeResult): LearningProgress {
  const validated = readChallenge(result)
  if (!validated) throw new Error('Invalid challenge result.')
  return { ...progress, challenges: [...progress.challenges.slice(-39), validated] }
}

export function courseProgress(course: Course, progress: LearningProgress) {
  const completed = course.lessons.filter((id) => progress.completed.includes(id)).length
  return { completed, total: course.lessons.length, percent: Math.round(100 * completed / course.lessons.length) }
}

export function recommendedLesson(progress: LearningProgress) {
  return lessons.find((lesson) => !progress.completed.includes(lesson.id)
    && lesson.prerequisites.every(({ lesson: id }) => progress.completed.includes(id)))
}

export function onboardingAction(progress: LearningProgress, action: 'start' | 'next' | 'back' | 'skip'): LearningProgress {
  const { step, status } = progress.onboarding
  if (action === 'start') return { ...progress, onboarding: { status: 'active', step: status === 'active' ? step : 0 } }
  if (action === 'skip') return { ...progress, onboarding: { status: 'skipped', step: 0 } }
  if (status !== 'active') return progress
  if (action === 'back') return { ...progress, onboarding: { status, step: Math.max(0, step - 1) } }
  return { ...progress, onboarding: step === onboardingLength - 1
    ? { status: 'complete', step } : { status, step: step + 1 } }
}
