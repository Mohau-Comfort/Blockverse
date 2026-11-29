import type { GlossaryTerm, EducationalReference, LearningPath, Lesson } from './types'

export function catalogueIssues(lessons: readonly Lesson[], paths: readonly LearningPath[], references: readonly EducationalReference[],
  glossary?: readonly GlossaryTerm[]) {
  const issues: string[] = []
  function ids(entries: readonly { readonly id: string }[], collection: string) {
    const names = new Set<string>()
    for (const { id } of entries) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || names.has(id)) issues.push('Invalid or duplicate ' + collection + ' ID ' + id)
      names.add(id)
    }
    return names
  }
  const lessonIds = ids(lessons, 'lesson')
  const sourceIds = ids(references, 'reference')
  const termIds = glossary && ids(glossary, 'term')
  ids(paths, 'path')
  ids(paths.flatMap(({ courses }) => courses), 'course')
  ids(lessons.map(({ quiz }) => quiz), 'quiz')
  const assigned = paths.flatMap(({ courses }) => courses.flatMap(({ lessons: names }) => names))
  for (const id of [...assigned, ...lessonIds]) {
    if (!lessonIds.has(id) || assigned.filter((name) => name === id).length !== 1) issues.push('Course assignment for ' + id)
  }
  const stack = new Set<string>()
  const visited = new Set<string>()
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]))
  function visit(id: string) {
    if (stack.has(id)) { issues.push('Circular prerequisite at ' + id); return }
    if (visited.has(id)) return
    stack.add(id)
    for (const prerequisite of byId.get(id)?.prerequisites ?? []) {
      if (!lessonIds.has(prerequisite.lesson)) issues.push('Unknown prerequisite ' + prerequisite.lesson + ' for ' + id)
      else visit(prerequisite.lesson)
    }
    stack.delete(id)
    visited.add(id)
  }
  for (const lesson of lessons) {
    visit(lesson.id)
    if (!lesson.title.trim() || !Number.isInteger(lesson.minutes) || lesson.minutes < 1 || !lesson.objectives.length
      || !lesson.sections.length || !lesson.exercise.instructions.length || !lesson.exercise.completion.trim()
      || !lesson.quiz.questions.length || lesson.quiz.passPercent < 1 || lesson.quiz.passPercent > 100
      || lesson.references.some((id) => !sourceIds.has(id)) || lesson.terms.some((id) => termIds && !termIds.has(id))) issues.push('Incomplete lesson ' + lesson.id)
    ids(lesson.quiz.questions, lesson.quiz.id + ' question')
    for (const question of lesson.quiz.questions) {
      if (question.kind === 'practical' && question.exercise !== lesson.exercise.id) issues.push('Unmatched practical question ' + lesson.id)
      if (question.kind === 'number' && (!Number.isFinite(question.correct) || !Number.isFinite(question.tolerance) || question.tolerance < 0)) {
        issues.push('Invalid numerical question ' + lesson.id)
      }
      if ('options' in question) {
        const choices = ids(question.options, 'answer option')
        const answers = typeof question.correct === 'string' ? [question.correct] : question.correct
        if (choices.size < 2 || !answers.length || new Set(answers).size !== answers.length || answers.some((id) => !choices.has(id))
          || (question.kind === 'order' && choices.size !== answers.length)) issues.push('Invalid answers ' + lesson.id + '/' + question.id)
      }
    }
  }
  for (const source of references) if (!source.url.startsWith('https://') || !source.title.trim() || !source.publisher.trim()) issues.push('Invalid reference ' + source.id)
  for (const term of glossary ?? []) {
    if (term.related.some((id) => !termIds?.has(id)) || term.lessons.some((id) => !lessonIds.has(id))) issues.push('Invalid glossary links for ' + term.id)
  }
  return issues
}
