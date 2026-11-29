import { Suspense, useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react'
import { BookOpen, GraduationCap } from 'lucide-react'
import { Link } from 'react-router'
import { workspaceModules } from '../../app/preload'
import { lessonById, lessons, paths } from '../../lessons/catalogue'
import { courseProgress, decodeProgress, freshProgress, readProgress, recommendedLesson, recordAttempt, recordChallenge, saveProgress, serializeProgress } from '../../lessons/progress'
import { achievements, challengeById } from '../../lessons/challengeRegistry'
import { termById } from '../../lessons/glossary'
import type { LearningProgress } from '../../lessons/types'
import Lesson, { lessonPath } from './Lesson'
import Orientation from './Orientation'
import Glossary from './Glossary'
import HistoricalScenarios from './HistoricalScenarios'
import './academy.css'

const Challenges = workspaceModules.challenges.Component
const Comparisons = workspaceModules.comparisons.Component

export default function Academy({ pathname, mainRef, session, onChange }: {
  pathname: string; mainRef: RefObject<HTMLElement | null>; session: LearningProgress | null; onChange: (next: LearningProgress) => void
}) {
  const [opening] = useState(readProgress)
  const progress = session ?? opening
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const requested = pathname.startsWith('/academy/lesson/') ? pathname.slice('/academy/lesson/'.length) : ''
  const lesson = lessonById.get(requested)
  const isGlossary = pathname === '/academy/glossary'
  const isChallenges = pathname === '/academy/challenges' || pathname.startsWith('/academy/challenges/')
  const isComparisons = pathname === '/academy/compare' || pathname.startsWith('/academy/compare/')
  const isHistory = pathname === '/academy/history'
  const isHome = !requested && !isGlossary && !isChallenges && !isComparisons && !isHistory
  const next = recommendedLesson(progress)
  const resume = progress.lastLesson && !progress.completed.includes(progress.lastLesson) ? lessonById.get(progress.lastLesson) : next
  const recentlyExplored = progress.lastLesson ? lessonById.get(progress.lastLesson) : null
  const latestAttempts = lessons.flatMap((entry) => {
    const attempt = progress.attempts.filter(({ quiz }) => quiz === entry.quiz.id).at(-1)
    return attempt ? [{ lesson: entry, attempt }] : []
  })
  const query = search.trim().toLowerCase()
  const matches = paths.filter((path) => [path.title, path.description,
    ...path.courses.flatMap((course) => course.lessons.flatMap((id) => {
      const entry = lessonById.get(id)!
      return [entry.title, ...entry.terms, ...entry.sections.map(({ body }) => body)]
    })),
  ].join(' ').toLowerCase().includes(query))

  useEffect(() => { heading.current?.focus() }, [pathname])
  useEffect(() => {
    if (lesson && progress.lastLesson !== lesson.id) {
      const value = { ...progress, lastLesson: lesson.id }
      onChange(value)
      saveProgress(value)
    }
  }, [lesson, progress, onChange])

  function update(value: LearningProgress) {
    onChange(value)
    saveProgress(value)
  }

  function exportProgress() {
    const file = new Blob([serializeProgress(progress)], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'blockverse-learning-progress.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    setNotice('Learning progress exported.')
  }

  async function importProgress(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    try {
      if (file.size > 256_000) throw new Error('Choose a progress file smaller than 256 KB.')
      update(decodeProgress(await file.text()))
      setNotice('Learning progress imported.')
    } catch {
      setError('This file is too large or does not contain supported BLOCKVERSE progress.')
    }
  }

  return <>
    <main ref={mainRef} id="workspace" tabIndex={-1} className="workspace academy-main">
      <header className="academy-heading">
        <p className="eyebrow"><GraduationCap size={17} aria-hidden="true" /> BLOCKVERSE Academy</p>
        <h1 ref={heading} tabIndex={-1}>{lesson?.title ?? (requested ? 'Lesson unavailable' : isGlossary ? 'Glossary' : isChallenges ? 'Role challenges'
          : isComparisons ? 'Scenario comparison' : isHistory ? 'Historical scenarios' : 'Learn by experimenting')}</h1>
        {isHome && <p>Follow a learning path or choose a lesson. Exercises run in fictional scenarios.</p>}
        <div className="academy-actions">
          {!isHome && <Link to="/academy" className="text-link">Back to Academy</Link>}
          {!isGlossary && <Link to="/academy/glossary" className="text-link">Open glossary</Link>}
          {!isChallenges && <Link to="/academy/challenges" className="text-link">Role challenges</Link>}
          {!isComparisons && <Link to="/academy/compare" className="text-link">Compare scenarios</Link>}
          {!isHistory && <Link to="/academy/history" className="text-link">Historical scenarios</Link>}
        </div>
      </header>
      {lesson ? <Lesson key={lesson.id} lesson={lesson} depth={progress.preference} attempts={progress.attempts.filter(({ quiz }) => quiz === lesson.quiz.id)}
        onAttempt={(attempt) => update(recordAttempt(progress, attempt))} />
        : isGlossary ? <Glossary depth={progress.preference} /> : isChallenges ? <Suspense fallback={<p role="status">Loading challenges…</p>}>
          <Challenges key={pathname} starting={pathname.slice('/academy/challenges/'.length)} history={progress.challenges}
            onResult={(result) => update(recordChallenge(progress, result))} depth={progress.preference} />
        </Suspense> : isComparisons ? <Suspense fallback={<p role="status">Loading comparisons…</p>}>
          <Comparisons key={pathname} selected={pathname.slice('/academy/compare/'.length)} />
        </Suspense> : isHistory ? <HistoricalScenarios /> : isHome && <>
        <Orientation progress={progress} update={update} />
        <section className="panel academy-card academy-start">
          <div><h2>{resume ? progress.lastLesson === resume.id ? 'Continue learning' : 'Recommended starting lesson' : 'Catalogue completed'}</h2>
            <p>{resume?.title ?? 'Revisit any lesson from the catalogue.'}</p></div>
          {resume && <Link className="primary-button" to={lessonPath(resume.id)}>Open lesson</Link>}
        </section>
        <label className="academy-label">Search lessons and topics<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <div className="academy-catalogue">
          {matches.map((path) => <section className="panel academy-card" key={path.id}>
            <h2><BookOpen size={17} aria-hidden="true" /> {path.title}</h2>
            <p>{path.description}</p>
            {path.courses.map((course) => {
              const completion = courseProgress(course, progress)
              return <div className="academy-course" key={course.id}>
                <p className="academy-meta">{completion.completed} of {completion.total} complete · {completion.percent}%</p>
                <ul>{course.lessons.map((id) => {
                  const entry = lessonById.get(id)!
                  return <li key={id}><Link className="text-link" to={lessonPath(id)}>{entry.title}</Link>
                    <span className="academy-meta">{entry.minutes} min · {entry.difficulty}</span></li>
                })}</ul>
              </div>
            })}
          </section>)}
        </div>
        {!matches.length && <p role="status">No learning paths match that search.</p>}
      </>}
    </main>
    <aside className="inspector" aria-label="Academy dashboard">
      <section className="panel academy-card">
        <h2>Your learning progress</h2>
        <p>{progress.completed.length} of {lessons.length} published lessons completed</p>
        <p className="academy-meta">{progress.attempts.length} assessment attempts</p>
        {!progress.completed.length ? <p>Passing a lesson assessment updates your progress.</p> : <ul>
          {progress.completed.map((id) => <li key={id}><Link className="text-link" to={lessonPath(id)}>{lessonById.get(id)?.title}</Link></li>)}
        </ul>}
        <label className="academy-label">Learning depth
          <select value={progress.preference} onChange={(event) => update({ ...progress, preference: event.target.value as LearningProgress['preference'] })}>
            <option value="beginner">Beginner</option><option value="advanced">Advanced</option><option value="developer">Developer</option>
          </select>
        </label>
      </section>
      <section className="panel academy-card">
        <h2>Learning record</h2>
        {latestAttempts.length > 0 && <ul>{latestAttempts.map(({ lesson: entry, attempt }) =>
          <li key={entry.id}><Link className="text-link" to={lessonPath(entry.id)}>{entry.title}</Link>{' · '}{attempt.score}%
            {!attempt.passed && ' · Review recommended'}</li>)}</ul>}
        {progress.challenges.length > 0 && <div><h3>Recent challenges</h3><ul>{progress.challenges.slice(-3).reverse().map((result, index) =>
          <li key={index}>{challengeById.get(result.challenge)?.title} · {result.score}/100</li>)}</ul></div>}
        {recentlyExplored && <p>Recently explored {recentlyExplored.terms.map((term) => termById.get(term)?.term).join(' · ')}</p>}
        {!latestAttempts.length && !progress.challenges.length && <p>Your results appear here after your first assessment or challenge.</p>}
      </section>
      <section className="panel academy-card">
        <h2>Achievements</h2>
        <p>Informal milestones earned through assessments with verified practical work.</p>
        {!progress.achievements.length ? <p>No achievements earned yet.</p> : <ul>
          {achievements.filter(({ id }) => progress.achievements.includes(id)).map(({ id, title }) => <li key={id}>{title}</li>)}
        </ul>}
      </section>
      <section className="panel academy-card">
        <h2>Progress on this device</h2>
        <p>Learning progress stays in this browser. Use a JSON export to carry it to another device.</p>
        <button className="academy-button" onClick={exportProgress} type="button">Export progress</button>
        <label className="academy-label">Import and replace progress<input type="file" accept=".json,application/json" onChange={(event) => void importProgress(event)} /></label>
        {confirmReset ? <div className="academy-actions">
          <button className="academy-button" type="button" onClick={() => {
            update(freshProgress()); setConfirmReset(false); setError(''); setNotice('Learning progress reset.')
          }}>Confirm reset</button>
          <button className="academy-button" type="button" onClick={() => setConfirmReset(false)}>Cancel</button>
        </div> : <button className="academy-button" type="button" onClick={() => setConfirmReset(true)}>Reset progress</button>}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </section>
    </aside>
  </>
}
