import { prepareVanguard } from './markerAssets'
import type { Arena } from './Arena'

type ArenaCtor = typeof Arena
type ReplayCtor = typeof import('../ui/Replay').Replay
type KitPreviewCtor = typeof import('./Marker').KitPreview

let pending: Promise<ArenaCtor> | null = null
let replayPending: Promise<ReplayCtor> | null = null
let kitPending: Promise<KitPreviewCtor> | null = null

export const RELOAD_KEY = 'breakout.chunk-reload.v1'
export const RELOAD_COOLDOWN_MS = 10_000

let reloading = false
let recovery: Promise<boolean> | null = null

function embeddedBuild() {
  if (typeof document === 'undefined') return ''
  return document.querySelector<HTMLMetaElement>('meta[name="pb-build"]')?.content ?? ''
}

async function versionMismatch(): Promise<boolean> {
  if (typeof fetch !== 'function' || typeof location === 'undefined') return false
  const embedded = embeddedBuild()
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), 3000) : undefined
  try {
    const response = await fetch(new URL('version.json', location.href), {
      cache: 'no-store',
      signal: controller?.signal,
    })
    if (!response.ok) return false
    const data = (await response.json()) as { build?: unknown }
    const live = typeof data.build === 'string' ? data.build : ''
    if (!live) return false
    // An old shell without `pb-build` is also stale relative to a live version.json.
    return !embedded || live !== embedded
  } catch {
    return false
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Decide what to do after a lazy chunk import fails.
 *
 * - Confirmed deployment mismatch (HTML build id != live version.json): reload
 *   once into the new HTML, guarded by a 10 s sessionStorage cooldown.
 * - Transient failure (5xx/offline, same build): return false so the caller
 *   keeps its error UI and offers an in-place Retry.
 */
export function recoverChunkFailure(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (reloading) return Promise.resolve(true)
  if (recovery) return recovery
  recovery = (async () => {
    try {
      let last = 0
      try {
        last = Number(sessionStorage.getItem(RELOAD_KEY) || '0')
      } catch {
        return false
      }
      if (Number.isFinite(last) && Date.now() - last < RELOAD_COOLDOWN_MS) return false
      if (!(await versionMismatch())) return false
      try {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
      } catch {
        return false
      }
      reloading = true
      location.reload()
      return true
    } finally {
      if (!reloading) recovery = null
    }
  })()
  return recovery
}

export async function importWithRecovery<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load()
  } catch (error) {
    await recoverChunkFailure()
    throw error
  }
}

/** Load the 3D match engine on demand. One promise per page session; a failed
 *  load is forgotten so Retry can try again without reloading the page. */
export function loadArena(withVanguard = false): Promise<ArenaCtor> {
  if (!pending) {
    pending = importWithRecovery(() => import('./Arena').then(async (m) => {
      await m.prepareCharacter()
      return m.Arena
    })).catch((error) => {
      pending = null
      throw error
    })
  }
  if (withVanguard) return Promise.all([pending, importWithRecovery(prepareVanguard)]).then(([ctor]) => ctor)
  return pending
}

/** Warm the match chunk when the player is clearly heading into a match
 *  (setup screen). Never called from the home menu, so reaching the menu
 *  does not download the 3D engine. */
export function preloadArena() {
  loadArena().catch(() => {})
}

export function loadReplay(): Promise<ReplayCtor> {
  if (!replayPending) {
    replayPending = importWithRecovery(() => import('../ui/Replay').then((m) => m.Replay)).catch(
      (error) => {
        replayPending = null
        throw error
      },
    )
  }
  return replayPending
}

export function loadKitPreview(): Promise<KitPreviewCtor> {
  if (!kitPending) {
    kitPending = importWithRecovery(async () => {
      const [visuals] = await Promise.all([import('./Marker'), prepareVanguard()])
      return visuals.KitPreview
    }).catch(
      (error) => {
        kitPending = null
        throw error
      },
    )
  }
  return kitPending
}
