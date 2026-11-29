import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { Startup } from './app/Startup'
import './styles/app.css'

const root = document.getElementById('root')
if (!root) throw new Error('Application root is missing')

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <Startup />
    </HashRouter>
  </StrictMode>,
)
