import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initAlphaTelemetry } from './alpha/telemetry'
import { installChunkRecovery } from './arena/lazy'
import { installPulse } from './pulse'
import App from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'

initAlphaTelemetry()
installChunkRecovery()
installPulse()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
