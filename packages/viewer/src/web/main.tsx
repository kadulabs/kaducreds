import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Viewer } from '../api.ts'
import { App } from './app.tsx'
import './viewer.css'

/** Without it, the page is of nobody, and works the same. */
const viewer = await fetch('./api/viewer').then(
  (answer) => (answer.ok ? (answer.json() as Promise<Viewer>) : {}),
  () => ({}),
)
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App viewer={viewer} />
  </StrictMode>,
)
