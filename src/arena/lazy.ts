import type { Arena } from './Arena'

type ArenaCtor = typeof Arena

let pending: Promise<ArenaCtor> | null = null

/** Load the 3D match engine on demand. One promise per page session; a failed
 *  load is forgotten so Retry can try again (e.g. after a network hiccup). */
export function loadArena(): Promise<ArenaCtor> {
  if (!pending) {
    pending = import('./Arena').then(
      (m) => m.Arena,
      (error) => {
        pending = null
        throw error
      },
    )
  }
  return pending
}

/** Warm the match chunk when the player is clearly heading into a match
 *  (setup screen). Never called from the home menu, so reaching the menu
 *  does not download the 3D engine. */
export function preloadArena() {
  loadArena().catch(() => {})
}

const RELOAD_KEY = 'breakout.chunk-reload.v1'
const RELOAD_COOLDOWN_MS = 10_000

/** Recover from a deploy that replaced content-hashed chunks mid-session.
 *  Vite fires `vite:preloadError` when a dynamic import cannot be fetched; we
 *  reload once to pick up the new HTML. The timestamp guard stops a real
 *  outage from becoming a reload loop (the match screen then shows Retry). */
export function installChunkRecovery() {
  if (typeof window === 'undefined') return
  window.addEventListener('vite:preloadError', (event) => {
    const now = Date.now()
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || '0')
      if (Number.isFinite(last) && now - last < RELOAD_COOLDOWN_MS) {
        // Already reloaded for this outage: let the error reach the match
        // screen, which shows Retry instead of looping.
        return
      }
      sessionStorage.setItem(RELOAD_KEY, String(now))
    } catch {
      return
    }
    event.preventDefault()
    location.reload()
  })
}
