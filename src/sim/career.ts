import { equipped, type Style } from './styles'
import { baseGear, DT, exhibition, FIELD, FIRE_MODES, MARKERS, POINT_SECONDS, ROUTES, squad, type Gear, type MatchSpec } from './content'
import { ACTION_KEYS, defaultBinds, matchPreset, type KeyBinds, type PresetId } from './controls'
import { dailySetup } from './daily'
import { Match, type Outcome } from './match'

export interface Settings {
  volume: number
  muted: boolean
  sensitivity: number
  stick: number
  invert: boolean
  fov: number
  quality: number
  motion: boolean
  music: boolean
  preset: PresetId
  binds: KeyBinds
}
export type Fixture = { a: number; b: number; score: [number, number] }
export interface Save {
  version: 1
  name: string
  xp: number[]
  style?: Style
  gear: Gear
  settings: Settings
  tags: number[]
  games: number
  wins: number
  trophies: number
  season: number
  results: Fixture[]
  field: number
  flip: boolean
  plan: number
  race: number
  skill: number
}
export const defaultSettings = (): Settings => ({
  volume: 58,
  muted: false,
  sensitivity: 50,
  stick: 50,
  invert: false,
  fov: 72,
  quality: 1,
  motion: true,
  music: true,
  preset: 'default',
  binds: defaultBinds(),
})
export function rookie(): Save {
  return {
    version: 1,
    name: 'Rookie',
    xp: [100, 0, 0, 0, 0],
    gear: baseGear(),
    settings: defaultSettings(),
    tags: [0, 0, 0, 0, 0],
    games: 0,
    wins: 0,
    trophies: 0,
    season: 1,
    results: [],
    field: 0,
    flip: false,
    plan: 0,
    race: 2,
    skill: 0,
  }
}
export const SAVE_KEY = 'breakout.circuit.v1'
export function parseSave(raw: string | null): Save | null {
  try {
    const s = JSON.parse(raw || 'null')
    if (
      s?.version !== 1 ||
      !Array.isArray(s.results) ||
      s.results.length > 8 ||
      s.results.length % 2 ||
      typeof s.name !== 'string' ||
      ![s.xp, s.tags].every((a) => Array.isArray(a) && a.length === 5 && a.every(Number.isFinite))
    )
      return null
    const bounds = [s.skill, s.field, s.plan, s.race, s.gear.hopper, s.gear.marker, s.gear.color]
    if (
      bounds.some((v, i) => !Number.isInteger(v) || v < 0 || v > [2, FIELD.length - 1, 3, 3, 2, MARKERS.length - 1, 3][i]) ||
      !s.race ||
      ![1, -1].includes(s.gear.hand) ||
      (s.gear.fireMode !== undefined && !FIRE_MODES.includes(s.gear.fireMode)) ||
      !s.results.every(
        (r: Fixture) =>
          [r.a, r.b].every((i) => Number.isInteger(i) && i >= 0 && i < 4) &&
          Array.isArray(r.score) &&
          r.score.length === 2 &&
          r.score.every(Number.isFinite),
      )
    )
      return null
    if (
      ![s.xp, s.tags].every((a: number[]) => a.every((n) => Number.isSafeInteger(n) && n >= 0)) ||
      ['muted', 'motion', 'music', 'invert'].some(
        (k) => s.settings?.[k] !== undefined && typeof s.settings[k] !== 'boolean',
      ) ||
      !s.results.every((r: Fixture) => r.score.every((n: number) => Number.isSafeInteger(n) && n >= 0)
        && Math.max(...r.score) === 2 && r.score[0] !== r.score[1])
    )
      return null
    // Each Cup round records two distinct race-to-two matches. Validate
    // pairings against the stored results, without resimulating past games.
    for (let i = 0; i < s.results.length; i += 2) {
      const round = fixture({ ...s, results: s.results.slice(0, i) })
      const [home, other] = s.results.slice(i, i + 2)
      if (home.a !== 0 || home.b !== round.away || other.a !== round.rest[0] || other.b !== round.rest[1])
        return null
    }
    const binds = defaultBinds()
    if (s.settings?.binds !== undefined) {
      if (!s.settings.binds || typeof s.settings.binds !== 'object') return null
      for (const k of ACTION_KEYS) {
        const v = s.settings.binds[k]
        if (v !== undefined) {
          if (typeof v !== 'string' || !v || v.length > 24) return null
          binds[k] = v
        }
      }
    }
    const prefs: Settings = { ...defaultSettings(), ...s.settings, binds, preset: matchPreset(binds) }
    for (const k of ['skill', 'field', 'plan', 'race', 'season', 'games', 'wins', 'trophies']) {
      if (!Number.isSafeInteger(s[k]) || s[k] < 0) return null
    }
    for (const k of ['volume', 'sensitivity', 'stick'] as const)
      if (!Number.isFinite(prefs[k]) || prefs[k] < 0 || prefs[k] > 100) return null
    if (![0, 1, 2].includes(prefs.quality) || !Number.isFinite(prefs.fov) || prefs.fov < 58 || prefs.fov > 90)
      return null
    const gear = { ...baseGear(), ...s.gear }
    if (s.style !== undefined) s.style = equipped(s.style, s.xp[0])
    return { ...rookie(), ...s, gear, name: s.name.slice(0, 11), flip: s.flip === true, settings: prefs }
  } catch {
    return null
  }
}
export function readSave(raw: string | null): Save {
  return parseSave(raw) ?? rookie()
}
export function standings(history: Fixture[]) {
  const rows = [0, 1, 2, 3].map((id) => ({ id, won: 0, lost: 0, diff: 0, points: 0 }))
  for (const {
    a,
    b,
    score: [x, y],
  } of history.slice(0, 6)) {
    rows[a].diff += x - y
    rows[b].diff += y - x
    rows[a].points += x
    rows[b].points += y
    rows[x > y ? a : b].won++
    rows[x > y ? b : a].lost++
  }
  rows.sort((a, b) => b.won - a.won || b.diff - a.diff || b.points - a.points || a.id - b.id)
  if (history.length === 8) {
    for (const r of history.slice(6)) {
      const high = rows.findIndex((row) => row.id === (r.score[0] > r.score[1] ? r.a : r.b))
      const low = rows.findIndex((row) => row.id === (r.score[0] > r.score[1] ? r.b : r.a))
      if (low < high) [rows[high], rows[low]] = [rows[low], rows[high]]
    }
  }
  return rows
}
export function fixture(s: Save) {
  const round = Math.floor(s.results.length / 2),
    table = standings(s.results)
  const index = table.findIndex((row) => !row.id)
  const playOff = round >= 3
  const away = playOff ? table[index ^ 1].id : round + 1
  const rest = [1, 2, 3].filter((id) => id !== away)
  const name =
    round === 4
      ? 'Circuit complete'
      : playOff
        ? index < 2
          ? 'Grand final'
          : 'Third place'
        : `Qualifier ${round + 1} / 3`
  return { away, round, rest, name, table, rank: index + 1, field: round === 3 ? 0 : round % 3 }
}
export function setup(s: Save, mode: MatchSpec['mode'], seed: number): MatchSpec {
  // Daily Breakout owns its own deterministic field, rival, rules and seed.
  const look = s.style ? { style: equipped(s.style, s.xp[0]) } : {}
  if (mode === 'daily') return { ...dailySetup(s), ...look }
  const cup = mode === 'cup',
    f = fixture(s)
  return {
    ...exhibition(seed),
    ...look,
    mode,
    field: cup ? f.field : s.field,
    flip: !cup && s.flip,
    away: cup ? f.away : 1,
    race: cup ? 2 : s.race,
    plan: s.plan,
    routes: [...ROUTES[s.plan]],
    skill: cup ? 1 : s.skill,
    squad: squad(0, s.xp, s.name),
    gear: s.gear,
  }
}
export function reward(o: Outcome, i: number) {
  return 80 + (o.score[0] > o.score[1] ? 60 : 0) + 20 * o.stats[i].tags
}
/** Pure part of recording a finished match: record, tags and XP. Cup results are appended by CupResolution. */
export function applyResult(s: Save, game: Match): Save {
  const { spec } = game
  const o = game.outcome()
  if (o.phase !== 'final' || spec.watch || game.practice || game.range) return s
  if (spec.mode === 'cup') {
    const f = fixture(s)
    if (f.round >= 4 || f.away !== spec.away) return s
  }
  return {
    ...s,
    games: s.games + 1,
    wins: s.wins + +(o.winner === 0),
    tags: s.tags.map((n, i) => n + o.stats[i].tags),
    xp: s.xp.map((n, i) => n + reward(o, i)),
  }
}

/** The other fixture of the round, resolved in slices so the final whistle never blocks on a whole match. */
export class CupResolution {
  done = false
  private game: Match
  private limit: number
  private ticks = 0
  private constructor(
    private fixture: Match,
    private away: number,
    private rest: [number, number],
    spec: MatchSpec,
  ) {
    this.game = new Match({ ...spec, watch: true })
    this.limit = Math.ceil((POINT_SECONDS + 4) / DT) * (spec.race * 2 - 1)
  }
  static begin(s: Save, game: Match): CupResolution | null {
    return game.phase === 'final' ? CupResolution.schedule(s, game) : null
  }
  static schedule(s: Save, game: Match): CupResolution | null {
    const { spec } = game
    if (spec.watch || game.practice || game.range || spec.mode !== 'cup') return null
    const f = fixture(s)
    if (f.round >= 4 || f.away !== spec.away) return null
    const [a, b] = f.rest
    // The other fixture runs on the same field under the exact same rules.
    return new CupResolution(game, f.away, f.rest as [number, number], {
      ...exhibition(spec.seed ^ 0x72ac),
      home: a,
      away: b,
      squad: squad(a),
      field: spec.field,
      routes: ROUTES[a],
      plan: a,
      race: spec.race,
      skill: spec.skill,
    })
  }
  /** Advance the other fixture for up to budgetMs; returns true when it has finished. */
  step(budgetMs: number): boolean {
    if (this.done) return true
    const until = performance.now() + budgetMs
    while (performance.now() < until) {
      if (this.game.phase === 'final') {
        this.done = true
        break
      }
      if (++this.ticks > this.limit) throw new Error(`Match ${this.game.spec.seed} exceeded format bound`)
      if (this.game.phase === 'point') this.game.prepare()
      this.game.step()
    }
    if (this.game.phase === 'final') this.done = true
    return this.done
  }
  finish(applied: Save): Save {
    if (this.fixture.phase !== 'final' || !this.done) throw new Error('Both Cup matches must finish')
    const [a, b] = this.rest
    const next = {
      ...applied,
      results: [
        ...applied.results,
        { a: 0, b: this.away, score: this.fixture.outcome().score },
        { a, b, score: [this.game.score[0], this.game.score[1]] as [number, number] },
      ],
    }
    if (next.results.length === 8 && !standings(next.results)[0].id) next.trophies++
    return next
  }
}

export function complete(s: Save, game: Match) {
  const res = CupResolution.begin(s, game)
  const applied = applyResult(s, game)
  if (!res) return applied
  while (!res.step(Infinity)) {
    // synchronous equivalent, used by tests and the league harness
  }
  return res.finish(applied)
}
