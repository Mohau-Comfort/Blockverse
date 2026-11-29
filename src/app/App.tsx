import { useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowLeftRight, Box, ChartNoAxesCombined, ChevronDown, ChevronRight,
  CircleHelp, CodeXml, Globe2, Landmark, LayoutGrid, Menu, Network,
  Package, Pause, RotateCcw, Scale, Terminal, X,
  type LucideIcon,
} from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router'
import { cities, type SimulationCity } from '../data/cities'
import { modes, type ModeId, type SimulationMode } from '../data/modes'
import earthPreview from '../assets/earth-preview.jpg'
import {
  defaultLevel, learningLevels, readLearningLevel, resetSettings, saveLearningLevel,
  type LearningLevel,
} from './settings'

const modeIcons: Record<ModeId, LucideIcon> = {
  'money-network': ArrowLeftRight,
  banking: Landmark,
  inflation: ChartNoAxesCombined,
  blockchain: Box,
  transparency: Scale,
  'global-trade': Globe2,
  'supply-chain': Package,
  'computer-science': CodeXml,
}

const modePath = (id: ModeId) => `/modes/${id}`

function formatCoordinate(value: number, directions: [string, string]) {
  return `${Math.abs(value).toFixed(4)}° ${directions[value < 0 ? 1 : 0]}`
}

function Overview() {
  return (
    <>
      <header className="intro">
        <p className="eyebrow"><Activity size={15} /> Economy &amp; technology lab</p>
        <h1 tabIndex={-1}>Explore the economy.<br /><span>Follow the money.</span></h1>
        <p>Understand the technology. Explore how money moves, how economies work, and how networks shape both.</p>
        <Link className="primary-button" to={modePath('money-network')}>Start simulation</Link>
        <p className="intro-note">Preview the Global Money Network mission.</p>
      </header>

      <figure className="earth-frame panel">
        <div className="figure-heading">
          <span><Globe2 size={16} /> World overview</span>
          <span className="mono figure-status">Static preview</span>
        </div>
        <div className="earth-art">
          <img src={earthPreview} alt="" width={1536} height={1024} />
        </div>
        <figcaption>Illustrative Earth preview · {cities.length} scenario hubs in the city inspector</figcaption>
      </figure>
    </>
  )
}

function ModePreview({ mode, level }: { mode: SimulationMode; level: LearningLevel }) {
  return (
    <section className="content-page panel">
      <p className="eyebrow">Coming soon</p>
      <h1 tabIndex={-1}>{mode.title}</h1>
      <p>{level === 'advanced' ? mode.advanced : mode.description}</p>
      <div className="mission">
        <h2>Planned mission</h2>
        <p>{mode.mission}</p>
      </div>
      <Link className="text-link" to="/">Return to overview</Link>
    </section>
  )
}

function About() {
  return (
    <article className="content-page panel">
      <p className="eyebrow">About the project</p>
      <h1 tabIndex={-1}>The BLOCKVERSE lab</h1>
      <p>BLOCKVERSE grew out of a university Computer Science 3A project that used Java and JavaFX to explore supply chain management, weighted networks, and hash-linked records.</p>
      <p>The browser lab develops those ideas into hands-on lessons about money, economies, and computing, with South African and international examples.</p>
      <div className="mission">
        <h2>Using the lab</h2>
        <p>Choose a mode to preview its planned mission. Use the inspector to switch between plain-language and technical descriptions or explore the sample city dataset.</p>
        <p>Scenario hubs are fictional. Their locations use approximate coordinates for real cities.</p>
      </div>
      <Link className="text-link" to="/">Return to overview</Link>
    </article>
  )
}

function Inspector({
  city, onCityChange, level, onLevelChange,
}: {
  city: SimulationCity
  onCityChange: (city: SimulationCity) => void
  level: LearningLevel
  onLevelChange: (level: LearningLevel) => void
}) {
  return (
    <aside className="inspector" aria-label="Inspector">
      <section className="panel inspector-panel">
        <header className="section-heading">
          <div className="heading-icon"><Network size={19} /></div>
          <div><h2>Scenario hubs</h2><p>Fictional network dataset</p></div>
        </header>
        <fieldset className="city-list">
          <legend className="sr-only">Select a scenario hub</legend>
          {cities.map((hub) => (
            <label className="city" key={hub.id}>
              <input type="radio" name="hub" checked={city.id === hub.id} onChange={() => onCityChange(hub)} />
              <span className="city-indicator" aria-hidden="true" />
              <span className="city-name">{hub.name}</span>
              <span className="city-currency mono">{hub.currency}</span>
            </label>
          ))}
        </fieldset>
        <div className="city-detail" aria-live="polite" aria-atomic="true">
          <span>{city.country}</span>
          <span className="mono">{formatCoordinate(city.latitude, ['N', 'S'])}, {formatCoordinate(city.longitude, ['E', 'W'])}</span>
        </div>
      </section>

      <section className="panel inspector-panel learning-panel">
        <h2>Learning level</h2>
        <fieldset className="segmented">
          <legend className="sr-only">Learning level</legend>
          {learningLevels.map((option) => (
            <label key={option}>
              <input type="radio" name="level" checked={level === option} onChange={() => onLevelChange(option)} />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
        <p>{level === 'advanced' ? 'Technical details and model assumptions.' : 'Plain-language explanations and guided missions.'}</p>
      </section>
    </aside>
  )
}

export function App() {
  const [level, setLevel] = useState(readLearningLevel)
  const [city, setCity] = useState<SimulationCity>(cities[0])
  const [consoleOpen, setConsoleOpen] = useState(true)
  const [navOpen, setNavOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const main = useRef<HTMLElement>(null)
  const navToggle = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const priorPath = useRef(pathname)
  const mode = modes.find(({ id }) => pathname === modePath(id))
  const isOverview = pathname === '/'
  const isAbout = pathname === '/about'
  const pageTitle = mode?.title ?? (isOverview ? 'Overview' : isAbout ? 'About' : 'Page not found')

  useEffect(() => {
    document.title = `${pageTitle} | BLOCKVERSE`
    if (priorPath.current !== pathname) {
      priorPath.current = pathname
      main.current?.querySelector('h1')?.focus()
    }
  }, [pageTitle, pathname])

  function changeLevel(nextLevel: LearningLevel) {
    setLevel(nextLevel)
    saveLearningLevel(nextLevel)
    setAnnouncement('')
  }

  function reset() {
    resetSettings()
    setLevel(defaultLevel)
    setCity(cities[0])
    setConsoleOpen(true)
    setNavOpen(false)
    setAnnouncement('Session settings reset.')
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace" onClick={(event) => {
        event.preventDefault()
        main.current?.focus()
      }}>Skip to main content</a>
      <header className="topbar">
        <Link className="brand" to="/" onClick={() => setNavOpen(false)}>
          <span className="brand-icon"><Box size={23} strokeWidth={1.7} /></span>
          <span>BLOCK<span className="accent">VERSE</span></span>
        </Link>
        <div className="current-page">{pageTitle}</div>
        <div className="top-controls">
          <span className="status"><span aria-hidden="true" /> Simulation inactive</span>
          <div className="transport" aria-label="Simulation playback" role="group">
            <button type="button" disabled title="Playback coming soon" aria-label="Play or pause, coming soon"><Pause size={16} /></button>
            <button type="button" disabled title="Playback speed coming soon" aria-label="Speed 1 times, coming soon" className="mono">1×</button>
          </div>
          <button className="icon-button" type="button" onClick={reset} title="Reset session settings" aria-label="Reset session settings">
            <RotateCcw size={17} />
          </button>
          <Link className="icon-button help-link" to="/about" title="Help and about" aria-label="Help and about" onClick={() => setNavOpen(false)}>
            <CircleHelp size={18} />
          </Link>
          <button className="icon-button menu-toggle" type="button" ref={navToggle} onClick={() => setNavOpen(!navOpen)} aria-label={navOpen ? 'Close navigation' : 'Open navigation'} aria-controls="navigation" aria-expanded={navOpen}>
            {navOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>
      <div className="workspace-layout">
        <aside id="navigation" className={navOpen ? 'sidebar is-open' : 'sidebar'} onKeyDown={(event) => {
          if (event.key === 'Escape' && navOpen) {
            setNavOpen(false)
            navToggle.current?.focus()
          }
        }}>
          <nav aria-label="Simulation modes" onClick={(event) => {
            const link = event.target instanceof Element ? event.target.closest('a') : null
            if (link) {
              if (navOpen && link.getAttribute('aria-current') === 'page') navToggle.current?.focus()
              setNavOpen(false)
            }
          }}>
            <NavLink className="nav-item overview-nav" to="/" end><LayoutGrid size={18} /> Overview</NavLink>
            <h2 className="nav-heading">Simulation modes</h2>
            <ul>
              {modes.map(({ id, shortTitle }) => {
                const Icon = modeIcons[id]
                return (
                  <li key={id}>
                    <NavLink className="nav-item" to={modePath(id)}><Icon size={17} /> {shortTitle}</NavLink>
                  </li>
                )
              })}
            </ul>
            <NavLink className="nav-item about-nav" to="/about"><CircleHelp size={17} /> About BLOCKVERSE</NavLink>
          </nav>
          <p className="sidebar-footer mono"><span aria-hidden="true" /> Browser sandbox</p>
        </aside>

        <main className="workspace" id="workspace" ref={main} tabIndex={-1}>
          {isOverview ? <Overview /> : isAbout ? <About /> : mode ? <ModePreview mode={mode} level={level} /> : (
            <section className="content-page panel">
              <h1 tabIndex={-1}>Page not found</h1>
              <p>Choose a mode from the navigation or return to the overview.</p>
              <Link className="text-link" to="/">Return to overview</Link>
            </section>
          )}
        </main>

        <Inspector city={city} onCityChange={setCity} level={level} onLevelChange={changeLevel} />

        <section className="panel console" aria-labelledby="console-title">
          <h2 id="console-title">
            <button type="button" aria-controls="console-content" aria-expanded={consoleOpen} onClick={() => setConsoleOpen(!consoleOpen)}>
              <Terminal size={17} /> Event console
              <span className="console-count mono">0 events</span>
              {consoleOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
            </button>
          </h2>
          <div id="console-content" hidden={!consoleOpen}>
            <p className="mono">Simulation events will appear here when a mode is available.</p>
          </div>
        </section>
      </div>
      <div className="sr-only" role="status">{announcement}</div>
    </div>
  )
}
