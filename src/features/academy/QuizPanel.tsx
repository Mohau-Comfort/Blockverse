import { useState } from 'react'
import { evaluateQuiz, type Answer, type Answers } from '../../lessons/assessment'
import type { ExerciseId, Quiz, QuizAttempt, QuizQuestion } from '../../lessons/types'

function QuestionInput({ question, answer, change, practical }: {
  question: QuizQuestion; answer?: Answer; change: (answer: Answer) => void; practical: boolean
}) {
  if (question.kind === 'practical') return <p>{practical ? 'Verified by the simulation.' : 'Complete the simulation objective to satisfy this item.'}</p>
  if (question.kind === 'number') return <label className="academy-label">Your numerical answer
    <input inputMode="decimal" autoComplete="off" value={typeof answer === 'string' ? answer : ''} onChange={(event) => change(event.target.value)} />
  </label>
  if (question.kind === 'order') {
    const values = Array.isArray(answer) ? [...answer] : question.options.map(() => '')
    return <div className="academy-sequence">{question.options.map((_, index) =>
      <label className="academy-label" key={index}>Position {index + 1}
        <select value={values[index]} onChange={(event) => {
          values[index] = event.target.value
          change(values)
        }}>
          <option value="">Select a step</option>
          {question.options.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
        </select>
      </label>)}</div>
  }
  return <div className="academy-choices">{question.options.map(({ id, label }) => {
    const multiple = question.kind === 'multiple'
    const selected = Array.isArray(answer) ? answer : []
    const checked = multiple ? selected.includes(id) : answer === id
    return <label key={id}><input type={multiple ? 'checkbox' : 'radio'} name={question.id} checked={checked} onChange={(event) => {
      change(multiple ? event.target.checked ? [...selected, id] : selected.filter((item) => item !== id) : id)
    }} /> {label}</label>
  })}</div>
}

export default function QuizPanel({ quiz, practical, attempts, onAttempt }: {
  quiz: Quiz; practical: ExerciseId | null; attempts: readonly QuizAttempt[]; onAttempt: (attempt: QuizAttempt) => void
}) {
  const [answers, setAnswers] = useState<Answers>({})
  const [result, setResult] = useState<QuizAttempt | null>(null)
  return <section className="panel academy-card academy-assessment">
    <h2>Knowledge assessment</h2>
    <p>Passing score {quiz.passPercent}%. You can revise and retry.</p>
    <form onSubmit={(event) => {
      event.preventDefault()
      const attempt = evaluateQuiz(quiz, answers, new Set(practical ? [practical] : []))
      setResult(attempt)
      onAttempt(attempt)
    }}>
      {quiz.questions.map((question) => <fieldset key={question.id}>
        <legend>{question.prompt}</legend>
        <QuestionInput question={question} answer={answers[question.id]} practical={practical === (question.kind === 'practical' ? question.exercise : null)}
          change={(answer) => setAnswers((previous) => ({ ...previous, [question.id]: answer }))} />
        {result && <p className={result.missed.includes(question.id) ? 'academy-review' : 'academy-success'}>
          <strong>{result.missed.includes(question.id) ? 'Review. ' : 'Correct. '}</strong>{question.explanation}
        </p>}
      </fieldset>)}
      <div className="academy-actions">
        <button className="academy-button" type="submit">{result ? 'Submit another attempt' : 'Check answers'}</button>
        {result && <button className="academy-button" type="button" onClick={() => { setAnswers({}); setResult(null) }}>Clear answers</button>}
      </div>
    </form>
    {result && <p role="status" aria-live="polite">Score {result.score}%. {result.passed ? 'Passed. Lesson completed.' : 'Review the marked topics and retry.'}</p>}
    {attempts.length > 0 && <details><summary>Attempt history ({attempts.length})</summary>
      <ol reversed>{[...attempts].reverse().map((entry, index) => <li key={index}>{entry.score}% · {entry.passed ? 'Passed' : 'Review recommended'}</li>)}</ol>
    </details>}
  </section>
}
