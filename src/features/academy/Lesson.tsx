import { Suspense, useState } from 'react'
import { Link } from 'react-router'
import { workspaceModules } from '../../app/preload'
import { lessonById, references } from '../../lessons/catalogue'
import { termById } from '../../lessons/glossary'
import type { ExerciseId, LearningPreference, Lesson as LessonData, QuizAttempt } from '../../lessons/types'
import QuizPanel from './QuizPanel'

const LessonActivity = workspaceModules.activity.Component
const DeveloperSources = workspaceModules.developerSources.Component
export const lessonPath = (id: string) => '/academy/lesson/' + id

export function Term({ id, depth }: { id: string; depth: LearningPreference }) {
  const term = termById.get(id)
  return term && <details id={'term-' + id} className="academy-term">
    <summary>{term.term}</summary>
    <p>{term.definition}</p>
    <p><strong>Example. </strong>{term.example}</p>
    {depth !== 'beginner' && term.technical && <p>{term.technical}</p>}
  </details>
}

export default function Lesson({ lesson, depth, attempts, onAttempt, contextual = false }: {
  lesson: LessonData; depth: LearningPreference; attempts: readonly QuizAttempt[]; onAttempt: (attempt: QuizAttempt) => void; contextual?: boolean
}) {
  const [evidence, setEvidence] = useState<ExerciseId | null>(null)
  return <>
    <section className="panel academy-card">
      <p className="academy-meta">{lesson.minutes} min · {lesson.difficulty}</p>
      <h2>Learning objective</h2>
      {lesson.objectives.map((objective) => <p key={objective.id}>{objective.description}</p>)}
      {!contextual && lesson.prerequisites.map(({ lesson: prerequisite }) => <p key={prerequisite}>Recommended first lesson{' '}
        <Link className="text-link" to={lessonPath(prerequisite)}>{lessonById.get(prerequisite)?.title}</Link>
      </p>)}
    </section>
    {lesson.sections.filter(({ title }) => title !== 'Summary' && (title !== 'Advanced explanation' || depth !== 'beginner')).map(({ title, body }) =>
      <section className="panel academy-card" key={title}><h2>{title}</h2><p>{body}</p></section>)}
    <section className="panel academy-card"><h2>Key terms</h2>{lesson.terms.map((id) => <Term id={id} depth={depth} key={id} />)}</section>
    <Suspense fallback={<p role="status">Loading the simulation…</p>}>
      <LessonActivity exercise={lesson.exercise} depth={depth} onEvidence={setEvidence} />
    </Suspense>
    <QuizPanel quiz={lesson.quiz} practical={evidence} attempts={attempts} onAttempt={onAttempt} />
    {depth === 'developer' && <Suspense fallback={<p role="status">Loading implementation…</p>}>
      <DeveloperSources exercise={lesson.exercise} />
    </Suspense>}
    <section className="panel academy-card">
      <h2>Summary and references</h2>
      <p>{lesson.sections.find(({ title }) => title === 'Summary')?.body}</p>
      <p className="academy-meta">Examples and scenario outputs are fictional and for education.</p>
      <ul>{references.filter(({ id }) => lesson.references.includes(id)).map(({ id, title, publisher, url }) =>
        <li key={id}><a className="text-link" href={url}>{title}</a> · {publisher}</li>)}</ul>
    </section>
  </>
}
