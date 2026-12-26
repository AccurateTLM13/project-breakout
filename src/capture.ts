import { FIELD, MARKERS } from './sim/content'
import { Match } from './sim/match'

/**
 * Capture mode: filming vertical short-form video of the game.
 * Activated only by `?capture=1` AND only where filming tooling may run:
 * alpha builds (VITE_ALPHA=1), the standalone single-file build
 * (VITE_STANDALONE=1, offline/desktop filming), or local dev. Public web
 * and mirror builds are inert — capture tooling never ships active on
 * public hosts (same rule as alpha/capture.html; see DEPLOYMENT.md).
 * Every hook elsewhere is guarded on this config being non-null, so
 * normal players see zero behavior change.
 *
 * Params (all optional, garbage falls back to defaults):
 *   field=0..5   seed=<uint>   watch=1|0 (default 1: bots play, you direct)
 *   marker=0..8  skill=0..2    scenario=breakout|snap|run|pointwon
 *   hud=0|1 (default 0 clean)  cam=fp|free|orbit
 */
export type CaptureScenario = 'breakout' | 'snap' | 'run' | 'pointwon'
export type CaptureCamMode = 'fp' | 'free' | 'orbit'

export interface CaptureConfig {
  field: number
  seed: number
  watch: boolean
  marker: number | null
  skill: number
  scenario: CaptureScenario
  hud: boolean
  cam: CaptureCamMode
}

export const CAPTURE_DEFAULT_SEED = 20261218
export const SCENARIOS: { id: CaptureScenario; key: string; label: string }[] = [
  { id: 'breakout', key: '1', label: 'Breakout run' },
  { id: 'snap', key: '2', label: 'Snap battle' },
  { id: 'run', key: '3', label: 'Run-through' },
  { id: 'pointwon', key: '4', label: 'Point won' },
]

const intIn = (raw: string | null, lo: number, hi: number, fallback: number) => {
  if (raw === null) return fallback
  const n = Number(raw)
  return Number.isInteger(n) && n >= lo && n <= hi ? n : fallback
}

export interface CaptureEnv {
  VITE_ALPHA?: string
  VITE_STANDALONE?: string
  DEV?: boolean
}

/** Where capture mode may activate. Public/mirror builds: never. */
export function captureAllowed(env: CaptureEnv): boolean {
  return env.VITE_ALPHA === '1' || env.VITE_STANDALONE === '1' || env.DEV === true
}

export function parseCapture(search: string, allowed = true): CaptureConfig | null {
  if (!allowed) return null
  const q = new URLSearchParams(search)
  if (q.get('capture') !== '1') return null
  const watch = q.get('watch') !== '0'
  const scenario = SCENARIOS.some((s) => s.id === q.get('scenario'))
    ? (q.get('scenario') as CaptureScenario)
    : 'breakout'
  const camRaw = q.get('cam')
  const cam: CaptureCamMode =
    camRaw === 'fp' || camRaw === 'free' || camRaw === 'orbit' ? camRaw : watch ? 'orbit' : 'fp'
  const markerRaw = q.get('marker')
  return {
    field: intIn(q.get('field'), 0, FIELD.length - 1, 0),
    seed: intIn(q.get('seed'), 0, 0xffffffff, CAPTURE_DEFAULT_SEED) >>> 0,
    watch,
    marker: markerRaw === null ? null : intIn(markerRaw, 0, MARKERS.length - 1, 0),
    skill: intIn(q.get('skill'), 0, 2, 1),
    scenario,
    hud: q.get('hud') === '1',
    cam,
  }
}

/**
 * Stage a deterministic moment: find the tick where the moment happens on a
 * scratch match (same spec/seed, all bots), then restart the real match with
 * that seed and fast-forward to the same tick. Same seed + same steps = the
 * same take, every time. Returns the seed actually used.
 */
export function stageScenario(game: Match, scenario: CaptureScenario, seed: number): number {
  const tries = scenario === 'snap' || scenario === 'run' ? 12 : 1
  for (let attempt = 0; attempt < tries; attempt++) {
    const s = (seed + attempt) >>> 0
    const target = findTick(game, scenario, s)
    if (target === null) continue
    game.restart(s)
    for (let i = 0; i < target; i++) game.step()
    game.effects.length = 0
    return s
  }
  // Fallback: plain breakout on the requested seed. Always stageable.
  const target = findTick(game, 'breakout', seed) ?? 0
  game.restart(seed)
  for (let i = 0; i < target; i++) game.step()
  game.effects.length = 0
  return seed
}

function findTick(game: Match, scenario: CaptureScenario, seed: number): number | null {
  const scratch = new Match({ ...game.spec, seed, watch: true })
  let ticks = 0
  let liveTick = -1
  const cap = 60 * 90 // countdown + full point + slack
  while (ticks < cap) {
    scratch.step()
    ticks++
    if (scratch.phase === 'live' && liveTick < 0) liveTick = ticks
    if (scenario === 'breakout' && scratch.phase === 'live') return ticks
    if (scenario === 'snap' && scratch.phase === 'live' && scratch.seconds >= 10) return ticks
    if (
      scenario === 'run' &&
      scratch.phase === 'live' &&
      scratch.seconds >= 8 &&
      scratch.live[0] + scratch.live[1] <= 4
    )
      return ticks
    if (scratch.phase === 'point' || scratch.phase === 'final') {
      // Point-won: land 1.5s before the end so the finish plays on camera.
      if (scenario === 'pointwon') return Math.max(liveTick, ticks - 90)
      return null
    }
  }
  return null
}
