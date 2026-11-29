import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import App from './App'
import { faviconUrl, prepareWorkspace } from './preload'
import { Welcome } from './Welcome'

type Status = 'loading' | 'slow' | 'ready' | 'failed'

function StartupScreen({ status }: { status: Exclude<Status, 'ready'> }) {
  return <main className="startup-screen">
    <div className="startup-mark" aria-hidden="true"><img src={faviconUrl} alt="" width="76" height="76" /></div>
    <p className="startup-name">BLOCK<span>VERSE</span></p>
    <p className="startup-copy" role={status === 'failed' ? 'alert' : 'status'}>
      {status === 'failed' ? 'The simulator couldn’t load.' : status === 'slow' ? 'Loading is taking longer than expected.' : 'Preparing the simulator…'}
    </p>
    {status !== 'loading' && <button className="startup-retry" type="button" onClick={() => window.location.reload()}>Reload page</button>}
  </main>
}

export function Startup() {
  const [status, setStatus] = useState<Status>('loading')
  const { pathname } = useLocation()
  const isWelcome = pathname === '/'
  const [initialWelcome] = useState(isWelcome)
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => setStatus('slow'), 10_000)
    prepareWorkspace(initialWelcome).then(
      () => { if (active) setStatus('ready') },
      () => { if (active) setStatus('failed') },
    ).finally(() => window.clearTimeout(timer))
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [initialWelcome])

  if (status !== 'ready') return <StartupScreen status={status} />
  return isWelcome ? <Welcome /> : <App />
}
