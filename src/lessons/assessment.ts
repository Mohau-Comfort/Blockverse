import { scoreOf } from './progress'
import type { ExerciseId, Quiz, QuizAttempt, QuizQuestion } from './types'

export type Answer = string | readonly string[]
export type Answers = Readonly<Record<string, Answer>>

function numericAnswer(input: string) {
  const trimmed = input.trim()
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed)) return Number(trimmed.replaceAll(',', ''))
  if (/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(trimmed)) return Number(trimmed.replace(',', '.'))
  return Number.NaN
}

export function checkAnswer(question: QuizQuestion, answer: Answer | undefined, evidence: ReadonlySet<ExerciseId>) {
  if (question.kind === 'practical') return evidence.has(question.exercise)
  if (question.kind === 'number') {
    if (typeof answer !== 'string') return false
    const input = numericAnswer(answer)
    return Number.isFinite(input) && Math.abs(input - question.correct) <= question.tolerance + Number.EPSILON * Math.max(1, Math.abs(question.correct))
  }
  if (question.kind === 'multiple' || question.kind === 'order') {
    if (!Array.isArray(answer) || new Set(answer).size !== answer.length || answer.length !== question.correct.length) return false
    return question.kind === 'order' ? question.correct.every((choice, index) => answer[index] === choice)
      : question.correct.every((choice) => answer.includes(choice))
  }
  return answer === question.correct
}

export function evaluateQuiz(quiz: Quiz, answers: Answers, evidence: ReadonlySet<ExerciseId>): QuizAttempt {
  const missed = quiz.questions.filter((question) => !checkAnswer(question, answers[question.id], evidence)).map(({ id }) => id)
  const score = scoreOf(quiz.questions.length, missed.length)
  return { quiz: quiz.id, score, passed: score >= quiz.passPercent, missed }
}
