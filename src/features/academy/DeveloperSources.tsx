import payment from '../../engine/finance/payments.ts?raw'
import savings from '../../engine/finance/savings.ts?raw'
import credit from '../../engine/finance/credit.ts?raw'
import blockchain from '../../lessons/chainExercise.ts?raw'
import economy from '../../engine/economics/indicators.ts?raw'
import trade from '../../engine/economics/trade.ts?raw'
import audit from '../../engine/finance/procurement.ts?raw'
import graph from '../../engine/graph/dijkstra.ts?raw'
import grading from '../../lessons/assessment.ts?raw'
import type { InteractiveExercise } from '../../lessons/types'

const sources = { money: payment, wealth: savings, banking: credit, blockchain, economy, trade, audit, graph }
export default function DeveloperSources({ exercise }: { exercise: InteractiveExercise }) {
  return <section className="panel academy-card">
    <h2>Developer Mode</h2><p>{exercise.completion}</p>
    <details><summary>Simulation implementation</summary><pre tabIndex={0}><code>{sources[exercise.id]}</code></pre></details>
    <details><summary>Assessment evaluation source</summary><pre tabIndex={0}><code>{grading}</code></pre></details>
  </section>
}
