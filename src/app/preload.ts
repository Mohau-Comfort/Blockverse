import { createElement, lazy, type ComponentType } from 'react'
import land from '../assets/geography/natural-earth-land.png'
import boundaries from '../assets/geography/natural-earth-boundaries.png'

function preloadable<Props extends object>(load: () => Promise<{ default: ComponentType<Props> }>) {
  let pending: ReturnType<typeof load> | undefined
  let ready: ComponentType<Props> | undefined
  function preload() {
    return pending ??= load().then((module) => {
      ready = module.default
      return module
    })
  }
  const LazyComponent = lazy(preload)
  return { Component: (props: Props) => createElement(ready ?? LazyComponent, props), preload }
}

export const overviewPath = '/overview'
export const faviconUrl = import.meta.env.BASE_URL + 'favicon.png'
export const welcomeArtworkUrl = import.meta.env.BASE_URL + 'welcome-earth.webp'

export const workspaceModules = {
  algorithms: preloadable(() => import('../features/algorithms/ComputerScienceLab')),
  blockchain: preloadable(() => import('../features/cryptocurrency/CryptocurrencyLab')),
  finance: preloadable(() => import('../features/finance/FinanceWorkbench')),
  economics: preloadable(() => import('../features/economics/EconomicsWorkbench')),
  academy: preloadable(() => import('../features/academy/Academy')),
  modeLearning: preloadable(() => import('../features/academy/ModeLearning')),
  challenges: preloadable(() => import('../features/academy/Challenges')),
  comparisons: preloadable(() => import('../features/academy/Comparisons')),
  activity: preloadable(() => import('../features/academy/LessonActivity')),
  developerSources: preloadable(() => import('../features/academy/DeveloperSources')),
  globe: preloadable(() => import('../components/globe/GlobeScene')),
}

function decodeImage(url: string) {
  const image = new Image()
  image.src = url
  return image.decode()
}

let preparation: Promise<void> | undefined
let artwork: Promise<void> | undefined
export function prepareWorkspace(includeArtwork: boolean) {
  preparation ??= Promise.all([
    ...Object.values(workspaceModules).map(({ preload }) => preload()),
    decodeImage(land),
    decodeImage(boundaries),
  ]).then(() => undefined)
  if (!includeArtwork) return preparation
  artwork ??= decodeImage(welcomeArtworkUrl).catch(() => undefined)
  return Promise.all([preparation, artwork])
}
