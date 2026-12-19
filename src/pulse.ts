/**
 * Lightweight public traffic pulse (no cookies, no identifiers).
 *
 * Counts page visits and competitive match starts/finishes so bandwidth is
 * never confused with player count. Only `{ kind, returning }` is sent. The
 * `returning` bit is read from a local one-bit marker and is set only after the
 * endpoint accepts a visit beacon, so a failed first visit is not misreported
 * as returning on the next load. It means "this browser previously delivered a
 * visit beacon", not a person identity. Disabled on standalone, mirror and
 * private-alpha builds, for file:// and when Do Not Track is set.
 */
const SEEN_KEY = 'breakout.seen.v1'
const ENDPOINT = '/api/pulse'
const DISABLED = import.meta.env.VITE_ALPHA === '1' || import.meta.env.VITE_PULSE === '0'

export type PulseKind = 'visit' | 'match_start' | 'match_end'

let returning = false
let installed = false
let marked = false

function allowed() {
  if (DISABLED) return false
  try {
    if (navigator.doNotTrack === '1') return false
  } catch {
    return false
  }
  return /^https?:$/.test(location.protocol)
}

function markSeen() {
  if (marked) return
  marked = true
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* private mode or storage disabled: stay on returning=false */
  }
}

export function installPulse() {
  if (installed || !allowed()) return
  installed = true
  try {
    returning = localStorage.getItem(SEEN_KEY) === '1'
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
  const body = JSON.stringify({ kind, returning })
  try {
    if (typeof fetch === 'function') {
      // Confirming the response lets the returning bit represent a delivered
      // visit rather than merely a page load attempt. keepalive survives unload.
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
      })
        .then((response) => {
          if (kind === 'visit' && response.ok) markSeen()
        })
        .catch(() => {})
      return
    }
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' })
      if (navigator.sendBeacon(ENDPOINT, blob) && kind === 'visit') markSeen()
    }
  } catch {
    /* analytics must never break the game */
  }
}
