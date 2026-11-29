import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import {
  Activity, ArrowLeftRight, Box, ChartNoAxesCombined, ChevronDown, ChevronRight,
  CircleHelp, CodeXml, Globe2, GraduationCap, Landmark, LayoutGrid, Menu, Network,
  Package, Pause, RotateCcw, Scale, Terminal, X,
  type LucideIcon,
} from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router'
import { GlobePanel } from '../components/globe/GlobePanel'
import { cities, type ScenarioHub } from '../data/cities'
import { defaultLayers, demoConnections, describeGlobeEvent, type GlobeEvent, type GlobeLayer } from '../data/globe'
import { modes, type ModeId, type SimulationMode } from '../data/modes'
import type { FinancialSimulation } from '../engine/finance/simulation'
import type { LearningProgress } from '../lessons/types'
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
const ComputerScienceLab = lazy(() => import('../features/algorithms/ComputerScienceLab'))
const CryptocurrencyLab = lazy(() => import('../features/cryptocurrency/CryptocurrencyLab'))
const FinanceWorkbench = lazy(() => import('../features/finance/FinanceWorkbench'))
const EconomicsWorkbench = lazy(() => import('../features/economics/EconomicsWorkbench'))
const Academy = lazy(() => import('../features/academy/Academy'))
const ModeLearning = lazy(() => import('../features/academy/ModeLearning'))
const hubNames = Object.fromEntries(cities.map(({ id, name }) => [id, name]))

function formatCoordinate(value: number, directions: [string, string]) {
  return `${Math.abs(value).toFixed(4)}° ${directions[value < 0 ? 1 : 0]}`
}

function Overview(props: ComponentProps<typeof GlobePanel>) {
  return (
    <>
      <header className="intro">
        <p className="eyebrow"><Activity size={15} /> Economy &amp; technology lab</p>
        <h1 tabIndex={-1}>Explore the economy.<br /><span>Follow the money.</span></h1>
        <p>Understand the technology. Explore how money moves, how economies work, and how networks shape both.</p>
        <Link className="primary-button" to={modePath('money-network')}>Start simulation</Link>
        <p className="intro-note"><Link className="text-link" to="/academy">Explore BLOCKVERSE Academy</Link></p>
      </header>

      <GlobePanel {...props} />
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
        <p>Explore six hubs on the Holographic Earth or in its 2D map. Choose a mode to preview its planned mission and use the inspector to switch between plain-language and technical descriptions.</p>
        <p>Hubs and their demo connections are simulated. Hub locations use approximate coordinates for real cities.</p>
      </div>
      <Link className="text-link" to="/">Return to overview</Link>
    </article>
  )
}

function Inspector({
  city, onCityChange, level, onLevelChange, showConnections,
}: {
  city: ScenarioHub
  onCityChange: (city: ScenarioHub) => void
  level: LearningLevel
  onLevelChange: (level: LearningLevel) => void
  showConnections: boolean
}) {
  const inbound = demoConnections.filter(({ to }) => to === city.id).map(({ from }) => hubNames[from])
  const outbound = demoConnections.filter(({ from }) => from === city.id).map(({ to }) => hubNames[to])

  return (
    <aside className="inspector" aria-label="Inspector">
      <section className="panel inspector-panel">
        <header className="section-heading">
          <div className="heading-icon"><Network size={19} /></div>
          <div><h2>Scenario hubs</h2><p>Simulated network</p></div>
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
          <span>{city.country} <span className="mono">· {city.currency}</span></span>
          <span className="mono">{formatCoordinate(city.latitude, ['N', 'S'])}, {formatCoordinate(city.longitude, ['E', 'W'])}</span>
          {showConnections && (
            <dl className="hub-links">
              <dt>Demo links from</dt><dd>{inbound.join(', ') || 'None'}</dd>
              <dt>Demo links to</dt><dd>{outbound.join(', ') || 'None'}</dd>
            </dl>
          )}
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
  const [financialSession, setFinancialSession] = useState<FinancialSimulation | null>(null)
  const [academySession, setAcademySession] = useState<LearningProgress | null>(null)
  const [learningRoute, setLearningRoute] = useState<string | null>(null)
  const [economicSession, setEconomicSession] = useState<import('../engine/economics/types').WorldSimulationState | null>(null)
  const [level, setLevel] = useState(readLearningLevel)
  const [city, setCity] = useState<ScenarioHub>(cities[0])
  const [layers, setLayers] = useState(defaultLayers)
  const [globeSession, setGlobeSession] = useState(0)
  const [events, setEvents] = useState<{ id: number; text: string; mode?: ModeId }[]>([])
  const eventId = useRef(0)
  const [consoleOpen, setConsoleOpen] = useState(true)
  const [navOpen, setNavOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const main = useRef<HTMLElement>(null)
  const navToggle = useRef<HTMLButtonElement>(null)
  const { pathname, key: routeKey } = useLocation()
  const priorPath = useRef(pathname)
  const mode = modes.find(({ id }) => pathname === modePath(id))
  const learningMode = learningRoute === routeKey ? mode?.id : null
  const isOverview = pathname === '/'
  const isAbout = pathname === '/about'
  const isAcademy = pathname === '/academy' || pathname.startsWith('/academy/')
  const isLab = mode?.id === 'computer-science'
  const isCrypto = mode?.id === 'blockchain'
  const isEconomics = mode?.id === 'global-trade'
  const financeMode = mode?.id === 'money-network' || mode?.id === 'banking' || mode?.id === 'inflation' ? mode.id : null
  const Workbench = isLab ? ComputerScienceLab : isCrypto ? CryptocurrencyLab : null
  const pageTitle = mode?.title ?? (isAcademy ? 'Academy' : isOverview ? 'Overview' : isAbout ? 'About' : 'Page not found')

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

  const logEvent = useCallback((text: string) => {
    const entry = { id: ++eventId.current, text, mode: mode?.id }
    setEvents((previous) => [...previous.slice(-23), entry])
  }, [mode?.id])

  const logGlobeEvent = useCallback((event: GlobeEvent) => logEvent(describeGlobeEvent(event)), [logEvent])

  function selectCity(hub: ScenarioHub) {
    if (hub.id === city.id) return
    setCity(hub)
    if (isOverview) logGlobeEvent({ type: 'city-selected', name: hub.name })
  }

  function toggleLayer(layer: GlobeLayer) {
    const enabled = !layers[layer]
    setLayers({ ...layers, [layer]: enabled })
    logGlobeEvent({ type: 'layer-changed', layer, enabled })
  }

  function reset() {
    setLearningRoute(null)
    setFinancialSession(null)
    setEconomicSession(null)
    resetSettings()
    setLevel(defaultLevel)
    setCity(cities[0])
    setLayers(defaultLayers)
    setEvents([])
    setGlobeSession((session) => session + 1)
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
          <span className={Workbench || financeMode || isEconomics ? 'status status-lab' : 'status'}><span aria-hidden="true" /> {isEconomics ? 'World sandbox' : financeMode ? 'Finance sandbox' : isCrypto ? 'BLOCK sandbox' : isLab ? 'Graph sandbox' : 'Simulation inactive'}</span>
          {!Workbench && !financeMode && !isEconomics && !isAcademy && <div className="transport" aria-label="Simulation playback" role="group">
            <button type="button" disabled title="Playback coming soon" aria-label="Play or pause, coming soon"><Pause size={16} /></button>
            <button type="button" disabled title="Playback speed coming soon" aria-label="Speed 1 times, coming soon" className="mono">1×</button>
          </div>}
          {mode && <button className="icon-button" type="button" aria-label="Learn about this simulation" title="Learn about this simulation"
            aria-haspopup="dialog" onClick={() => setLearningRoute(routeKey)}><GraduationCap size={18} /></button>}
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
            <NavLink className="nav-item" to="/academy"><GraduationCap size={18} /> Academy</NavLink>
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

        {isAcademy ? (
          <Suspense fallback={<main className="workspace" id="workspace" ref={main} tabIndex={-1}><p role="status">Loading Academy…</p></main>}>
            <Academy pathname={pathname} mainRef={main} session={academySession} onChange={setAcademySession} />
          </Suspense>
        ) : isEconomics ? (
          <Suspense fallback={<main className="workspace" id="workspace" ref={main} tabIndex={-1}><p role="status">Loading the world economy…</p></main>}>
            <EconomicsWorkbench key={globeSession} mainRef={main} onEvent={logEvent} session={economicSession}
              onChange={setEconomicSession} advanced={level === 'advanced'} />
          </Suspense>
        ) : financeMode ? (
          <Suspense fallback={<main className="workspace" id="workspace" ref={main} tabIndex={-1}><p role="status">Loading the financial simulation…</p></main>}>
            <FinanceWorkbench key={`${financeMode}-${globeSession}`} mode={financeMode} mainRef={main} onEvent={logEvent}
              session={financialSession} onChange={setFinancialSession} advanced={level === 'advanced'} paused={!!learningMode} />
          </Suspense>
        ) : Workbench ? (
          <Suspense fallback={<main className="workspace" id="workspace" ref={main} tabIndex={-1}><p role="status">Loading the laboratory…</p></main>}>
            <Workbench key={`${mode?.id}-${globeSession}`} mainRef={main} onEvent={logEvent} advanced={level === 'advanced'} paused={!!learningMode} />
          </Suspense>
        ) : (
          <>
            <main className="workspace" id="workspace" ref={main} tabIndex={-1}>
              {isOverview ? (
                <Overview key={globeSession} city={city} layers={layers} onSelect={selectCity} onToggle={toggleLayer} onEvent={logGlobeEvent} />
              ) : isAbout ? <About /> : mode ? <ModePreview mode={mode} level={level} /> : (
                <section className="content-page panel">
                  <h1 tabIndex={-1}>Page not found</h1>
                  <p>Choose a mode from the navigation or return to the overview.</p>
                  <Link className="text-link" to="/">Return to overview</Link>
                </section>
              )}
            </main>
            <Inspector city={city} onCityChange={selectCity} level={level} onLevelChange={changeLevel} showConnections={isOverview} />
          </>
        )}

        <section className="panel console" aria-labelledby="console-title">
          <h2 id="console-title">
            <button type="button" aria-controls="console-content" aria-expanded={consoleOpen} onClick={() => setConsoleOpen(!consoleOpen)}>
              <Terminal size={17} /> Event console
              <span className="console-count mono">{events.length} {events.length === 1 ? 'event' : 'events'}</span>
              {consoleOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
            </button>
          </h2>
          <div id="console-content" hidden={!consoleOpen}>
            <div role="log" aria-label={financeMode ? 'Financial activity' : isCrypto ? 'Blockchain activity' : isLab ? 'Laboratory activity' : 'Globe activity'}>
              {events.length > 0 ? (
                <ol className="console-events mono" reversed>
                  {[...events].reverse().map(({ id, text }) => <li key={id}>{text}</li>)}
                </ol>
              ) : (
                <p className="mono">{financeMode ? 'Financial postings and settlement events will appear here.' : isCrypto ? 'Blockchain validation and consensus events will appear here.' : isLab ? 'Graph edits and algorithm steps will appear here.' : 'Globe interactions will appear here.'}</p>
              )}
            </div>
          </div>
        </section>
      </div>
      {learningMode && mode?.id === learningMode && <Suspense fallback={<p className="sr-only" role="status">Loading lesson…</p>}>
        <ModeLearning mode={learningMode} event={events.filter(({ mode }) => mode === learningMode).at(-1)?.text ?? ''} session={academySession} onChange={setAcademySession} close={() => setLearningRoute(null)} />
      </Suspense>}
      <div className="sr-only" role="status">{announcement}</div>
    </div>
  )
}
