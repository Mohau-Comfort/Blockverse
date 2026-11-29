import { useEffect, useRef } from 'react'
import { ArrowDownRight, ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { faviconUrl, overviewPath, welcomeArtworkUrl } from './preload'
import './welcome.css'

export function Welcome() {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = 'BLOCKVERSE | Explore the Economy'
    heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="welcome">
      <img className="welcome-art" src={welcomeArtworkUrl} alt="" fetchPriority="high" onError={(event) => { event.currentTarget.hidden = true }} />
      <header className="welcome-header">
        <div className="welcome-brand">
          <img src={faviconUrl} width="42" height="42" alt="" />
          <span>BLOCK<span>VERSE</span></span>
        </div>
        <Link className="welcome-about" to="/about">About <ArrowDownRight size={15} aria-hidden="true" /></Link>
      </header>

      <main className="welcome-main" aria-labelledby="welcome-title">
        <div className="welcome-content">
          <p className="welcome-kicker">Welcome to BLOCKVERSE</p>
          <h1 id="welcome-title" tabIndex={-1} ref={heading}>Explore the economy.<br /><span>Follow the money.</span></h1>
          <p className="welcome-description">Trace where money goes, see how networks respond, and test what happens when the rules change.</p>
          <div className="welcome-actions">
            <Link className="welcome-enter" to={overviewPath}>Enter the simulator <ArrowRight size={19} aria-hidden="true" /></Link>
            <Link className="welcome-academy" to="/academy">Explore the Academy</Link>
          </div>
        </div>
      </main>

      <footer className="welcome-footer">
        <span><i aria-hidden="true" /> Fictional simulations</span>
        <span>Runs in your browser</span>
      </footer>
    </div>
  )
}
