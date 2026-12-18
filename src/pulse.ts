/**
 * Lightweight public traffic pulse (no cookies, no identifiers).
 *
 * Distinguishes page visits, started matches and finished matches so bandwidth
 * is never confused with player count. Only `{ kind, returning }` is sent: the
 * "returning" bit comes from a local one-bit marker stored on this device; no
 * device or player id ever leaves the browser. Disabled on the private-alpha
 * build (which has consent-gated telemetry) and when Do Not Track is set.
 */
const SEEN_KEY = 'breakout.seen.v1'
const ENDPOINT = '/api/pulse'

export type PulseKind = 'visit' | 'match_start' | 'match_end'

let returning = false
let installed = false

function allowed() {
  if (import.meta.env.VITE_ALPHA === '1' || import.meta.env.VITE_PULSE === '0') return false
  try {
    if (navigator.doNotTrack === '1') return false
  } catch {
    return false
  }
  if (location.protocol === 'file:') return false
  return location.protocol === 'https:' || /^https?:$/.test(location.protocol)
}

export function installPulse() {
  if (installed || !allowed()) return
  installed = true
  try {
    returning = localStorage.getItem(SEEN_KEY) === '1'
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    returning = false
  }
  send('visit')
}

/** Count a game event. Safe to call unconditionally: no-ops when disabled. */
export function pulse(kind: PulseKind) {
  if (!allowed()) return
  send(kind)
}

function send(kind: PulseKind) {
  try {
    const body = JSON.stringify({ kind, returning })
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' })
      if (navigator.sendBeacon(ENDPOINT, blob)) return
    }
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    /* analytics must never break the game */
  }
}
