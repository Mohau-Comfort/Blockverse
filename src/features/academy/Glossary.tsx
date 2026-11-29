import { useState } from 'react'
import { Link } from 'react-router'
import { lessonById } from '../../lessons/catalogue'
import { glossary, termById } from '../../lessons/glossary'
import { modes } from '../../data/modes'
import type { LearningPreference } from '../../lessons/types'
import { lessonPath } from './Lesson'

export default function Glossary({ depth }: { depth: LearningPreference }) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const matches = glossary.filter((term) => [term.term, term.definition, term.example].join(' ').toLowerCase().includes(query))
  return <>
    <label className="academy-label">Search glossary<input value={search} type="search" onChange={(event) => setSearch(event.target.value)} /></label>
    {!matches.length && <p role="status">No glossary terms found.</p>}
    {matches.map((entry) => <section className="panel academy-card" key={entry.id}>
      <h2>{entry.term}</h2><p>{entry.definition}</p>
      <p><strong>Example. </strong>{entry.example}</p>
      {depth !== 'beginner' && entry.technical && <p>{entry.technical}</p>}
      <p className="academy-meta">Related terms · {entry.related.map((id) => termById.get(id)?.term).join(' · ')}</p>
      <div className="academy-actions">
        {entry.lessons.map((id) => <Link className="text-link" key={id} to={lessonPath(id)}>{lessonById.get(id)?.title}</Link>)}
        <Link className="text-link" to={'/modes/' + entry.mode}>{modes.find(({ id }) => id === entry.mode)?.shortTitle}</Link>
      </div>
    </section>)}
  </>
}
