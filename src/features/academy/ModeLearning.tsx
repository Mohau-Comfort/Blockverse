import { useEffect, useRef, useState } from 'react'
import type { ModeId } from '../../data/modes'
import { modeLesson } from '../../lessons/catalogue'
import { explainRecentEvent } from '../../lessons/context'
import { readProgress, recordAttempt, saveProgress } from '../../lessons/progress'
import type { LearningProgress } from '../../lessons/types'
import Lesson from './Lesson'
import './academy.css'

export default function ModeLearning({ mode, event, session, onChange, close }: {
  mode: ModeId; event: string; session: LearningProgress | null; onChange: (progress: LearningProgress) => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [opening] = useState(readProgress)
  const progress = session ?? opening
  const lesson = modeLesson.get(mode)
  const explanation = explainRecentEvent(mode, event)
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])
  useEffect(() => {
    if (lesson && progress.lastLesson !== lesson.id) {
      const updated = { ...progress, lastLesson: lesson.id }
      onChange(updated)
      saveProgress(updated)
    }
  }, [lesson, progress, onChange])
  if (!lesson) return null
  return <dialog ref={dialog} className="academy-dialog" aria-labelledby="context-lesson-title" onCancel={(e) => { e.preventDefault(); close() }}>
    <div className="academy-dialog-layout">
      <header>
        <div><p className="academy-meta">BLOCKVERSE Academy</p><h2 id="context-lesson-title">{lesson.title}</h2></div>
        <button type="button" className="academy-button" onClick={close}>Close lesson</button>
      </header>
      {explanation && <section className="panel academy-card"><h2>What just happened</h2><p>{event}</p><p>{explanation}</p></section>}
      <Lesson lesson={lesson} depth={progress.preference} attempts={progress.attempts.filter(({ quiz }) => quiz === lesson.quiz.id)} contextual
        onAttempt={(attempt) => { const updated = recordAttempt(progress, attempt); onChange(updated); saveProgress(updated) }} />
    </div>
  </dialog>
}
