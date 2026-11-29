import { Link } from 'react-router'
import { references } from '../../lessons/catalogue'
import { histories } from '../../lessons/history'

export default function HistoricalScenarios() {
  return <>
    {histories.map((item) => {
      const source = references.find(({ id }) => id === item.reference)
      return <section className="panel academy-card" key={item.id}>
        <h2>{item.title}</h2>
        <h3>{source ? 'Historical context' : 'Fictional context'}</h3><p>{item.context}</p>
        {source && <p><a className="text-link" href={source.url}>{source.title}</a> · {source.publisher}</p>}
        <h3>Simulation assumptions</h3><p>{item.assumptions}</p>
        <Link className="text-link" to={item.launch.path}>{item.launch.label}</Link>
      </section>
    })}
  </>
}
