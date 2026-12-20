export const TEAM = ['Raptors', 'Havoc', 'Surge', 'Onyx']
export const STRATEGY = ['Balanced', 'Snake pressure', 'Center rush', 'Dorito overload']
export const ROLES = ['Flex', 'Support', 'Anchor', 'Snake', 'Dorito']
export const FIELD = ['Palm Circuit', 'Crosswind', 'Split Peak', 'Switchyard', 'High Desert', 'Timberline']
export const DIFFICULTY = ['Club', 'Open', 'Pro']
export const POINT_SECONDS = 75
export const DT = 1 / 60
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export const wrap = (i: number, n: number) => ((i % n) + n) % n

export type Athlete = { name: string; number: number; pace: number; aim: number; read: number }
export type FireMode = 'semi' | 'burst' | 'auto'
export const FIRE_MODES: readonly FireMode[] = ['semi', 'burst', 'auto']
export const FIRE_MODE_LABELS: Record<FireMode, string> = {
  semi: 'Semi',
  burst: '3-Burst',
  auto: 'Auto',
}
export type Gear = { marker: number; hopper: number; color: number; hand: number; fireMode?: FireMode }
export const COLORS = ['#cef928', '#24e1ff', '#ff7c39', '#eaedf3']
interface MarkerProfile {
  name: string
  feel: string
  interval: number
  scatter: number
  agility: number
  pump?: boolean
}
const balanced = { interval: 6, scatter: 0.006, agility: 1 }
export const MARKERS: MarkerProfile[] = [
  { name: 'Vector 10', feel: 'Balanced response', ...balanced },
  { name: 'Arc Lite', feel: 'Quicker movement, wider spread', interval: 6, scatter: 0.009, agility: 1.07 },
  { name: 'Flux S', feel: 'Tighter grouping, slower cadence', interval: 8, scatter: 0.003, agility: 0.98 },
  { name: 'Whisper S1', feel: 'Silky spool ramping, soft rounder', interval: 4, scatter: 0.008, agility: 1 },
  { name: 'X9 Poppet', feel: 'Snappy poppet, tight grouping', interval: 6, scatter: 0.0045, agility: 0.95 },
  { name: "'98 Cocker", feel: 'Timed stacked-tube rhythm', interval: 5, scatter: 0.0055, agility: 0.93 },
  { name: 'Relay P', feel: 'Pump • fast cycle, light on the move', interval: 25, scatter: 0.0036, agility: 1.06, pump: true },
  { name: 'Meridian P', feel: 'Pump • slow cycle, tightest grouping', interval: 38, scatter: 0.0017, agility: 0.99, pump: true },
  { name: "Cobalt ’05", feel: 'Cobalt blue, balanced response', ...balanced },
  { name: 'Angel', feel: 'Smooth spool valve, light on the trigger', interval: 5, scatter: 0.004, agility: 1 },
  { name: 'Mantis S1', feel: 'Light spool, quick handling', interval: 6, scatter: 0.004, agility: 1.04 },
  { name: 'Vanguard S1', feel: 'Billet spool, crisp trigger snap', interval: 5, scatter: 0.0042, agility: 1.03 },
  { name: 'WNG Speed5', feel: 'Tube-body electro, classic snap', interval: 5, scatter: 0.006, agility: 0.97 },
]
export const COBALT = 8
export const ANGEL = 9
export const MANTIS = 10
export const VANGUARD = 11
export const WNG = 12
export const PUMPS = MARKERS.flatMap((m, i) => m.pump ? [i] : [])
export const VARIANTS = [
  { name: 'Open', pump: false, paint: 0 },
  { name: 'Pump only', pump: true, paint: 0 },
  { name: 'Pump 10', pump: true, paint: 10 },
  { name: 'Limited 30', pump: false, paint: 30 },
]
export function matchGear(gear: Gear, variant: number): Gear {
  if (VARIANTS[variant].pump && !MARKERS[gear.marker].pump)
    return { ...gear, marker: PUMPS[0] }
  return gear
}
export const LOADERS = [
  { name: 'Shift 160', size: 160, seconds: 1.7 },
  { name: 'Pulse 200', size: 200, seconds: 2.2 },
  { name: 'Mini 100', size: 100, seconds: 1.15 },
]
export const baseGear = (): Gear => ({ marker: 0, hopper: 0, color: 0, hand: 1, fireMode: 'auto' })
const names = [
  ['Rookie', 'Vega', 'Banks', 'Cruz', 'Frost'],
  ['Hale', 'Pace', 'Stone', 'West', 'Moss'],
  ['Cole', 'Jett', 'Blair', 'Park', 'Miller'],
  ['Knox', 'Rae', 'Lane', 'Brooks', 'Reed'],
]
export function squad(team: number, xp = [0, 0, 0, 0, 0], callsign = 'Rookie'): Athlete[] {
  return names[team].map((name, slot) => {
    const growth = Math.min(14, Math.floor(xp[slot] / 320))
    const edge = team === 0 ? growth : (team - 1) * 3 + ((team + slot * 2) % 5) - 2
    return {
      name: !team && !slot ? callsign : name,
      number: [7, 24, 13, 4, 91][slot] + team,
      pace: [80, 75, 68, 86, 82][slot] + edge,
      aim: [78, 82, 84, 72, 76][slot] + edge,
      read: [79, 81, 84, 75, 73][slot] + edge,
    }
  })
}

// Indices are on the near half of each layout, in flex/support/anchor/wing order.
export const ROUTES = [
  [0, 5, 2, 8, 9],
  [7, 8, 1, 12, 6],
  [10, 7, 0, 5, 11],
  [6, 0, 2, 8, 13],
]
export interface MatchSpec {
  mode: 'quick' | 'cup' | 'daily' | 'practice' | 'range'
  /** Local calendar day for a Daily Breakout fixture. */
  daily?: string
  variant: number
  home: number
  away: number
  field: number
  flip: boolean
  race: number
  skill: number
  plan: number
  routes: number[]
  gear: Gear
  squad: Athlete[]
  watch: boolean
  seed: number
}
export function exhibition(seed = 1): MatchSpec {
  return {
    mode: 'quick',
    variant: 0,
    home: 0,
    away: 1,
    field: 0,
    flip: false,
    race: 2,
    skill: 0,
    plan: 0,
    routes: [...ROUTES[0]],
    gear: baseGear(),
    squad: squad(0),
    watch: false,
    seed,
  }
}
