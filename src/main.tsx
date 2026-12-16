import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initAlphaTelemetry } from './alpha/telemetry'
import App from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'

initAlphaTelemetry()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
