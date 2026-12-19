import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initAlphaTelemetry } from './alpha/telemetry'
import { installPulse } from './pulse'
import App from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'

function BootReady() {
  useEffect(() => {
    window.__PB_BOOT_READY__?.()
  }, [])
  return null
}

// A shell-level Retry can re-request the entry module after a timeout. Only
// boot once even if the original request finishes late.
if (!window.__PB_APP_BOOTED__) {
  window.__PB_APP_BOOTED__ = true
  initAlphaTelemetry()
  installPulse()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BootReady />
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}
