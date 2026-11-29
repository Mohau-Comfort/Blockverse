import { Link } from 'react-router'
import { overviewPath } from '../../app/preload'
import { onboardingAction } from '../../lessons/progress'
import type { LearningProgress } from '../../lessons/types'

const tour = [
  ['Explore, test, then compare', 'BLOCKVERSE is a local learning lab. Start in Academy whenever you want a guided activity. You can open any simulation mode directly from the main navigation.'],
  ['Use the map', 'On Overview, drag the holographic Earth or focus the viewer and use the arrow keys. The 2D map and inspector provide alternative ways to choose a city. The world sandbox lets you select whole economies.'],
  ['Move simulated time', 'Use each workspace’s controls to advance the simulation. Try stepping a month in the world sandbox or playing a trace in the Computer Science Lab. Speed changes how quickly steps appear.'],
  ['Read a result', 'The inspector explains the selected city or simulation. The event console lists actions and outcomes in order. An in-transit shipment and a settled payment are different states.'],
  ['Choose your learning depth', 'Beginner guides the exercise. Advanced adds model details and formulas. Developer shows the relevant source and engine traces. Open Learn in any simulation to study without losing that workspace.'],
] as const

export default function Orientation({ progress, update }: { progress: LearningProgress; update: (value: LearningProgress) => void }) {
  const { status, step } = progress.onboarding
  if (status === 'complete' || status === 'skipped') {
    return <button type="button" className="academy-button" onClick={() => update(onboardingAction(progress, 'start'))}>Restart guided tour</button>
  }
  if (status === 'new') return <section className="panel academy-card">
    <h2>New to BLOCKVERSE?</h2><p>Take the optional guided tour.</p>
    <div className="academy-actions">
      <button type="button" className="academy-button" onClick={() => update(onboardingAction(progress, 'start'))}>Start guided tour</button>
      <button type="button" className="academy-button" onClick={() => update(onboardingAction(progress, 'skip'))}>Skip guided tour</button>
    </div>
  </section>
  const [title, description] = tour[step]!
  return <section className="panel academy-card" aria-label="Guided tour">
    <p className="academy-meta">Tour step {step + 1} of {tour.length}</p>
    <div aria-live="polite"><h2>{title}</h2><p>{description}</p></div>
    {step === 1 && <Link to={overviewPath} className="text-link">Explore the globe on Overview</Link>}
    <div className="academy-actions">
      <button type="button" className="academy-button" disabled={step === 0} onClick={() => update(onboardingAction(progress, 'back'))}>Back</button>
      <button type="button" className="academy-button" onClick={() => update(onboardingAction(progress, 'next'))}>{step === tour.length - 1 ? 'Finish guided tour' : 'Next step'}</button>
      <button type="button" className="academy-button" onClick={() => update(onboardingAction(progress, 'skip'))}>Skip guided tour</button>
    </div>
  </section>
}
