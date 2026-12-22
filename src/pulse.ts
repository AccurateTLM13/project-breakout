/**
 * Lightweight public traffic pulse (no cookies, no identifiers).
 *
 * Counts page visits and competitive match starts/finishes so bandwidth is
 * never confused with player count. Only `{ kind, returning }` is sent. The
 * `returning` bit is read from a local one-bit marker and is set only after the
 * endpoint confirms `{ ok: true, stored: true }` for a visit, so failed,
 * rejected or unstored visits (including HTTP 202 with `stored: false`) are not
 * misreported as returning on the next load. It means "this browser previously
 * stored a visit beacon", not a person identity. Disabled on standalone, mirror
 * and private-alpha builds, for file:// and when Do Not Track is set.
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
      // Confirm the server actually stored the visit before setting the local
      // returning bit; 202 with stored:false and rejected requests do not mark.
      // keepalive survives unload.
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
      })
        .then(async (response) => {
          if (kind !== 'visit' || !response.ok) return
          const result = (await response.json().catch(() => null)) as { ok?: unknown; stored?: unknown } | null
          if (result?.ok === true && result?.stored === true) markSeen()
        })
        .catch(() => {})
      return
    }
    if (navigator.sendBeacon) {
      // sendBeacon cannot confirm server-side storage, so do not mark returning.
      const blob = new Blob([body], { type: 'application/json' })
      navigator.sendBeacon(ENDPOINT, blob)
    }
  } catch {
    /* analytics must never break the game */
  }
}
