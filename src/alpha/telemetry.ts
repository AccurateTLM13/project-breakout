/**
 * Private-alpha telemetry. Off in the public build.
 *
 * Rules:
 * - Nothing is sent until the tester explicitly grants consent.
 * - Events describe the game, not the person. No names, emails or IPs.
 * - Failures are silent: telemetry must never break the game.
 */

import { probeWebGL, rendererFailure } from '../arena/glprobe'

const CONSENT_KEY = 'breakout.alpha.consent.v1'
const PLAYER_KEY = 'breakout.alpha.player.v1'
const SESSION_KEY = 'breakout.alpha.session.v1'
const COHORT_KEY = 'breakout.alpha.cohort.v1'

const VERSION = import.meta.env.VITE_APP_VERSION || '0.3.0-private-alpha.1'
const BUILD = import.meta.env.VITE_BUILD_ID || 'dev'
const ENDPOINT = import.meta.env.VITE_ALPHA_ENDPOINT || '/api/events'

export type Consent = 'granted' | 'declined' | 'unset'
export type EventProps = Record<string, string | number | boolean | null | undefined>

interface QueuedEvent {
  name: string
  ts: number
  props: EventProps
}

let consent: Consent = 'unset'
let queue: QueuedEvent[] = []
let timer: ReturnType<typeof setTimeout> | undefined
let sending = false
let announced = false
let installed = false
let lastPerf = 0
let sessionId = ''
let playerId = ''
let cohort = ''
let currentPath = ''
let lastPerfSample: EventProps = {}

export function alphaEnabled() {
  return import.meta.env.VITE_ALPHA === '1'
}

export function alphaBuild() {
  return { version: VERSION, build: BUILD, alpha: alphaEnabled() }
}

function read(key: string, storage: Storage) {
  try {
    return storage.getItem(key) || ''
  } catch {
    return ''
  }
}

function write(key: string, value: string, storage: Storage) {
  try {
    storage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

function id() {
  try {
    return crypto.randomUUID()
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  }
}

function ensureIds() {
  if (!sessionId) {
    sessionId = read(SESSION_KEY, sessionStorage) || id()
    write(SESSION_KEY, sessionId, sessionStorage)
  }
  if (!playerId) {
    playerId = read(PLAYER_KEY, localStorage) || id()
    write(PLAYER_KEY, playerId, localStorage)
  }
}

function readCohort() {
  try {
    const params = new URLSearchParams(location.search)
    const value = (params.get('cohort') || params.get('ref') || '').toLowerCase()
    if (/^[a-z0-9_-]{1,32}$/.test(value)) write(COHORT_KEY, value, localStorage)
    return read(COHORT_KEY, localStorage)
  } catch {
    return ''
  }
}

export function initAlphaTelemetry() {
  if (!alphaEnabled() || installed) return
  installed = true
  ensureIds()
  cohort = readCohort()
  currentPath = location.pathname
  consent = (read(CONSENT_KEY, localStorage) as Consent) || 'unset'
  window.addEventListener('error', (event) => {
    trackError(event.error || event.message, 'window.error')
  })
  window.addEventListener('unhandledrejection', (event) => {
    trackError(event.reason, 'unhandledrejection')
  })
  window.addEventListener('pagehide', () => flush(true))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true)
  })
  if (consent === 'granted') announceSession()
}

export function consentState(): Consent {
  return alphaEnabled() ? consent : 'unset'
}

export function grantConsent(granted: boolean) {
  if (!alphaEnabled()) return
  consent = granted ? 'granted' : 'declined'
  write(CONSENT_KEY, consent, localStorage)
  if (granted) {
    ensureIds()
    announceSession()
  } else {
    queue = []
    if (timer) clearTimeout(timer)
    timer = undefined
  }
}

function announceSession() {
  if (announced) return
  announced = true
  track('consent', { granted: true })
  track('session_start', sessionProps())
  flush()
}

function sessionProps(): EventProps {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    version: VERSION,
    build: BUILD,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: Math.round(devicePixelRatio * 100) / 100,
    language: nav.language,
    platform: nav.platform,
    memory: nav.deviceMemory ?? null,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    touch: (nav.maxTouchPoints ?? 0) > 0,
    webgl: webglInfo().renderer,
  }
}

function webglInfo() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return { renderer: 'none', vendor: 'none' }
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown'
    const vendor = ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) : 'unknown'
    return { renderer, vendor }
  } catch {
    return { renderer: 'unknown', vendor: 'unknown' }
  }
}

export function track(name: string, props: EventProps = {}) {
  if (!alphaEnabled() || consent !== 'granted') return
  ensureIds()
  queue.push({ name, ts: Date.now(), props })
  if (queue.length > 200) queue = queue.slice(-200)
  if (queue.length >= 20) flush()
  else if (!timer) timer = setTimeout(flush, 5000)
}

export function trackPerf(sample: EventProps) {
  const now = Date.now()
  if (now - lastPerf < 20_000) return
  lastPerf = now
  lastPerfSample = sample
  track('perf', sample)
}

export function trackError(error: unknown, source: string) {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : JSON.stringify(error ?? '')
  const stack = error instanceof Error && error.stack ? error.stack.slice(0, 1500) : ''
  track('client_error', {
    message: String(message).slice(0, 500),
    stack,
    source,
    path: location.pathname,
  })
}

export function flush(beacon = false) {
  if (!alphaEnabled() || consent !== 'granted' || sending || !queue.length) return
  const events = queue
  queue = []
  if (timer) clearTimeout(timer)
  timer = undefined
  const payload = JSON.stringify({
    sessionId,
    playerId,
    cohort,
    appVersion: VERSION,
    buildId: BUILD,
    path: currentPath,
    events,
  })
  const fail = () => {
    queue = [...events, ...queue].slice(-200)
  }
  if (beacon && navigator.sendBeacon) {
    try {
      if (navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: 'application/json' }))) return
      fail()
      return
    } catch {
      fail()
      return
    }
  }
  sending = true
  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: payload,
    keepalive: true,
  })
    .then((response) => {
      if (!response.ok) fail()
    })
    .catch(fail)
    .finally(() => {
      sending = false
      if (queue.length) timer = setTimeout(flush, 10_000)
    })
}

export function diagnostics() {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas')
  const data = canvas?.dataset ?? {}
  let save: EventProps = { present: false }
  try {
    const raw = localStorage.getItem('breakout.circuit.v1')
    const parsed = raw ? JSON.parse(raw) : null
    if (parsed && parsed.version === 1) {
      save = {
        present: true,
        games: Number(parsed.games) || 0,
        wins: Number(parsed.wins) || 0,
        level: Array.isArray(parsed.xp) ? Math.max(0, ...parsed.xp) : 0,
        hasCup: Array.isArray(parsed.results) && parsed.results.length > 0,
      }
    }
  } catch {
    save = { present: false }
  }
  let daily: EventProps = { present: false }
  try {
    const raw = localStorage.getItem('breakout.daily.v1')
    const parsed = raw ? JSON.parse(raw) : null
    if (parsed && parsed.version === 1) {
      daily = {
        present: true,
        streak: Number(parsed.streak) || 0,
        bestStreak: Number(parsed.bestStreak) || 0,
        days: parsed.days && typeof parsed.days === 'object' ? Object.keys(parsed.days).length : 0,
      }
    }
  } catch {
    daily = { present: false }
  }
  return {
    capturedAt: new Date().toISOString(),
    version: VERSION,
    build: BUILD,
    alpha: alphaEnabled(),
    consent,
    sessionId,
    playerId,
    cohort,
    path: location.pathname,
    url: location.href,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: devicePixelRatio,
    language: navigator.language,
    platform: navigator.platform,
    userAgent: navigator.userAgent,
    webgl: webglInfo(),
    renderer: { failure: rendererFailure(), probe: probeWebGL() },
    page: {
      phase: data.phase ?? null,
      time: data.time ?? null,
      buildMs: data.build ?? null,
      drawCalls: data.calls ?? null,
      triangles: data.triangles ?? null,
    },
    perf: lastPerfSample,
    save,
    daily,
  }
}

export async function copyDiagnostics() {
  const text = JSON.stringify(diagnostics(), null, 2)
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(area)
      return ok
    } catch {
      return false
    }
  }
}

export function sendFeedback(body: Record<string, unknown>, includeDiagnostics = true) {
  ensureIds()
  return fetch(import.meta.env.VITE_ALPHA_FEEDBACK || '/api/feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...body,
      sessionId,
      playerId,
      cohort,
      buildId: BUILD,
      ...(includeDiagnostics ? { diagnostics: diagnostics() } : {}),
    }),
  })
}
