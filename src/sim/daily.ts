import { exhibition, FIELD, ROUTES, squad, VARIANTS, type Gear, type MatchSpec } from './content'

/**
 * Daily Breakout: one deterministic fixture per local calendar day.
 * No account and no server. The day string is the only shared input, so every
 * player can compare the same field, rival and rules without matchmaking.
 */
export const DAILY_KEY = 'breakout.daily.v1'
const KEEP_DAYS = 30
const DAY = /^\d{4}-\d{2}-\d{2}$/

export interface DailyResult {
  day: string
  win: boolean
  score: [number, number]
  tags: number
  shots: number
  attempts: number
}
export interface DailyState {
  version: 1
  lastDay: string
  streak: number
  bestStreak: number
  /** Run entering a lost day, including wins outside the retained history. */
  priorStreak?: number
  days: Record<string, DailyResult>
}
export interface DailyPlan {
  day: string
  seed: number
  field: number
  away: number
  variant: number
  skill: number
  plan: number
  race: number
}
export interface CareerInput {
  xp: number[]
  name: string
  gear: Gear
}

const blank = (): DailyState => ({ version: 1, lastDay: '', streak: 0, bestStreak: 0, days: {} })

export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
export function dayIndex(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}
function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Pure, stable, and intentionally independent of the saved profile. */
export function dailyPlan(day = dayKey()): DailyPlan {
  const h = hash('breakout:' + day)
  const n = dayIndex(day)
  return {
    day,
    seed: h,
    field: h % FIELD.length,
    away: 1 + ((h >>> 7) % 3),
    // Mostly open play; limited paint and pumps rotate in as change of pace.
    variant: [0, 0, 0, 0, 3, 2][((n % 6) + 6) % 6],
    // Sunday is the pro test.
    skill: ((n % 7) + 7) % 7 === 5 ? 2 : 1,
    plan: (h >>> 13) % ROUTES.length,
    race: 2,
  }
}
export function dailySetup(s: CareerInput, day = dayKey()): MatchSpec {
  const d = dailyPlan(day)
  return {
    ...exhibition(d.seed),
    mode: 'daily',
    daily: d.day,
    field: d.field,
    away: d.away,
    variant: d.variant,
    skill: d.skill,
    race: d.race,
    plan: d.plan,
    routes: [...ROUTES[d.plan]],
    squad: squad(0, s.xp, s.name),
    gear: s.gear,
    flip: false,
  }
}
export function dailyName(plan: DailyPlan) {
  return `${VARIANTS[plan.variant].name} · ${FIELD[plan.field]}`
}

export function readDaily(raw?: string | null): DailyState {
  try {
    const s = JSON.parse(raw || 'null')
    if (s?.version !== 1 || !s.days || typeof s.days !== 'object') return blank()
    const days: Record<string, DailyResult> = {}
    for (const [day, value] of Object.entries(s.days)) {
      if (!DAY.test(day) || !value || typeof value !== 'object') continue
      const r = value as DailyResult
      if (
        typeof r.win !== 'boolean' ||
        !Array.isArray(r.score) ||
        r.score.length !== 2 ||
        !r.score.every((n) => Number.isSafeInteger(n) && n >= 0) ||
        !Number.isSafeInteger(r.tags) ||
        r.tags < 0 ||
        !Number.isSafeInteger(r.shots) ||
        r.shots < 0
      )
        continue
      days[day] = {
        day,
        win: r.win,
        score: [r.score[0], r.score[1]],
        tags: r.tags,
        shots: r.shots,
        attempts: Number.isSafeInteger(r.attempts) && r.attempts > 0 ? r.attempts : 1,
      }
    }
    const kept = Object.keys(days).sort().slice(-KEEP_DAYS)
    const lastDay = typeof s.lastDay === 'string' && days[s.lastDay] ? s.lastDay : ''
    const best = kept.length && Number.isSafeInteger(s.bestStreak) && s.bestStreak >= 0 ? s.bestStreak : 0
    const won = days[lastDay]?.win
    // Older saves could have a winning replay but still report a zero streak.
    const streak = won ? Math.max(Number.isSafeInteger(s.streak) ? s.streak : 0, winsBefore(days, lastDay) + 1) : 0
    const prior = !won && lastDay && Number.isSafeInteger(s.priorStreak) && s.priorStreak <= best ? s.priorStreak : 0
    return {
      version: 1,
      lastDay,
      streak,
      bestStreak: Math.max(best, streak),
      ...(prior > 0 ? { priorStreak: prior } : {}),
      days: Object.fromEntries(kept.map((day) => [day, days[day]])),
    }
  } catch {
    return blank()
  }
}

function better(a: DailyResult, b: DailyResult) {
  if (a.win !== b.win) return a.win
  const diff = (r: DailyResult) => r.score[0] - r.score[1]
  return diff(a) !== diff(b) ? diff(a) > diff(b) : a.tags >= b.tags
}

function dayFromIndex(index: number) {
  const date = new Date(index * 86_400_000)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

/** Consecutive winning days immediately before `day`, bounded by the kept window. */
function winsBefore(days: Record<string, DailyResult>, day: string) {
  let n = 0
  for (let i = dayIndex(day) - 1; n < KEEP_DAYS && days[dayFromIndex(i)]?.win; i--) n++
  return n
}

/** Pure reducer. Replaying the same day overwrites only when the new run is better. */
export function recordDaily(state: DailyState, result: DailyResult): DailyState {
  const prev = state.days[result.day]
  const best = prev ? (better(result, prev) ? result : { ...prev, attempts: prev.attempts + 1 }) : result
  let streak = state.streak
  let lastDay = state.lastDay
  let priorStreak = state.priorStreak
  if (state.lastDay < result.day) {
    const gap = state.lastDay ? dayIndex(result.day) - dayIndex(state.lastDay) : 99
    streak = result.win ? (gap === 1 ? state.streak + 1 : 1) : 0
    priorStreak = !result.win && gap === 1 ? state.streak : undefined
    lastDay = result.day
  }
  const days = { ...state.days, [result.day]: { ...best, attempts: prev ? prev.attempts + 1 : 1 } }
  for (const day of Object.keys(days).sort().slice(0, -KEEP_DAYS)) delete days[day]
  // A winning replay of a day recorded as a loss restores the run that day earned.
  if (prev && !prev.win && result.win && lastDay === result.day) {
    streak = Math.max(priorStreak ?? 0, winsBefore(days, result.day)) + 1
    priorStreak = undefined
  }
  return {
    version: 1,
    lastDay,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    ...(priorStreak ? { priorStreak } : {}),
    days,
  }
}

/** A streak survives until the end of the day after the last win. */
export function liveStreak(state: DailyState, day = dayKey()) {
  if (!state.lastDay || !state.streak) return 0
  const gap = dayIndex(day) - dayIndex(state.lastDay)
  return gap >= 0 && gap <= 1 ? state.streak : 0
}
export function dailyBadge(state: DailyState, day = dayKey()) {
  const today = state.days[day]
  if (today) return today.win ? 'WON' : 'LOSS'
  const streak = liveStreak(state, day)
  return streak ? `${streak} DAY` : 'NEW'
}
