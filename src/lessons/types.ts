import type { ModeId } from '../data/modes'

export type LearningPreference = 'beginner' | 'advanced' | 'developer'
export interface LearningObjective { readonly id: string; readonly description: string }
export interface LessonPrerequisite { readonly lesson: string }
export interface LessonSection { readonly title: string; readonly body: string }
export interface EducationalReference { readonly id: string; readonly title: string; readonly publisher: string; readonly url: string; readonly topics: readonly string[] }
export interface GlossaryTerm {
  readonly id: string; readonly term: string; readonly definition: string; readonly technical?: string; readonly example: string
  readonly related: readonly string[]; readonly lessons: readonly string[]; readonly mode: ModeId
}
export type ExerciseId = 'money' | 'wealth' | 'banking' | 'blockchain' | 'economy' | 'trade' | 'audit' | 'graph'
export interface InteractiveExercise { readonly id: ExerciseId; readonly instructions: readonly string[]; readonly completion: string }
interface Question {
  readonly id: string; readonly prompt: string; readonly explanation: string
}
interface QuestionOption { readonly id: string; readonly label: string }
export type QuizQuestion = Question & (
  | { readonly kind: 'single' | 'true-false' | 'scenario'; readonly options: readonly QuestionOption[]; readonly correct: string }
  | { readonly kind: 'multiple' | 'order'; readonly options: readonly QuestionOption[]; readonly correct: readonly string[] }
  | { readonly kind: 'number'; readonly correct: number; readonly tolerance: number }
  | { readonly kind: 'practical'; readonly exercise: ExerciseId }
)
export interface Quiz { readonly id: string; readonly passPercent: number; readonly questions: readonly QuizQuestion[] }
export interface QuizAttempt { readonly quiz: string; readonly score: number; readonly passed: boolean; readonly missed: readonly string[] }
export interface Lesson {
  readonly id: string; readonly title: string; readonly mode: ModeId; readonly minutes: number; readonly difficulty: 'introductory' | 'intermediate'
  readonly objectives: readonly LearningObjective[]; readonly prerequisites: readonly LessonPrerequisite[]
  readonly sections: readonly LessonSection[]; readonly terms: readonly string[]; readonly references: readonly string[]
  readonly exercise: InteractiveExercise; readonly quiz: Quiz
}
export interface Course { readonly id: string; readonly title: string; readonly description: string; readonly lessons: readonly string[] }
export interface LearningPath { readonly id: string; readonly title: string; readonly description: string; readonly courses: readonly Course[] }
export interface ChallengeObjective { readonly id: string; readonly description: string; readonly points: number }
export interface ChallengeConstraint { readonly description: string }
export interface Challenge {
  readonly id: string; readonly title: string; readonly objectives: readonly ChallengeObjective[]
  readonly constraints: readonly ChallengeConstraint[]; readonly scenario: string
}
export interface ChallengeResult { readonly challenge: string; readonly score: number; readonly met: readonly string[]; readonly decisions: readonly number[] }
export interface Achievement { readonly id: string; readonly title: string; readonly lessons: readonly string[] }
export interface ScenarioPreset { readonly id: string; readonly title: string; readonly exercise: ExerciseId; readonly seed: number; readonly assumptions: string }
export interface ScenarioComparison { readonly preset: string; readonly baseline: Readonly<Record<string, number>>; readonly alternative: Readonly<Record<string, number>> }
export interface LearningProgress {
  readonly version: 2
  readonly completed: readonly string[]
  readonly attempts: readonly QuizAttempt[]
  readonly challenges: readonly ChallengeResult[]
  readonly achievements: readonly string[]
  readonly preference: LearningPreference
  readonly onboarding: { readonly status: 'new' | 'active' | 'complete' | 'skipped'; readonly step: number }
  readonly lastLesson: string | null
}
