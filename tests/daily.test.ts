import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match'
import { rookie } from '../src/sim/career'
import {
  dailyBadge,
  dailyPlan,
  dailySetup,
  dayIndex,
  dayKey,
  liveStreak,
  readDaily,
  recordDaily,
  type DailyResult,
  type DailyState,
} from '../src/sim/daily'

const result = (day: string, win: boolean, score: [number, number] = win ? [2, 0] : [0, 2]): DailyResult => ({
  day,
  win,
  score,
  tags: win ? 4 : 1,
  shots: 20,
  attempts: 1,
})

test('daily calendar keys are local, stable and strictly ordered', () => {
  assert.equal(dayKey(new Date(2026, 11, 14, 23, 59)), '2026-12-14')
  assert.equal(dayKey(new Date(2027, 0, 1, 0, 0)), '2027-01-01')
  assert.equal(dayIndex('2026-12-15') - dayIndex('2026-12-14'), 1)
})

test('a daily fixture is identical all day and changes across days', () => {
  const a = dailyPlan('2026-12-14'),
    b = dailyPlan('2026-12-14'),
    c = dailyPlan('2026-12-15')
  assert.deepEqual(a, b)
  assert.notEqual(a.seed, c.seed)
  assert.ok(a.field >= 0 && a.field < 6)
  assert.ok(a.away >= 1 && a.away <= 3)
  assert.ok([0, 2, 3].includes(a.variant))
  assert.ok(a.plan >= 0 && a.plan < 4)
  const spec = dailySetup(rookie(), a.day)
  assert.equal(spec.mode, 'daily')
  assert.equal(spec.daily, a.day)
  assert.equal(spec.seed, a.seed)
  assert.equal(spec.field, a.field)
  assert.equal(spec.away, a.away)
  assert.equal(spec.variant, a.variant)
  assert.equal(spec.race, 2)
})

test('daily lineups are playable under the same fixed-step rules', () => {
  const spec = dailySetup(rookie(), '2026-12-14')
  const g = new Match({ ...spec, watch: true })
  while (g.phase === 'ready') g.step()
  assert.equal(g.phase, 'live')
  for (let i = 0; i < 120; i++) g.step()
  assert.ok(g.players.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)))
})

test('consecutive wins build a streak, a loss resets it, replays do not double count', () => {
  let state: DailyState = readDaily(null)
  state = recordDaily(state, result('2026-12-14', true))
  assert.equal(state.streak, 1)
  state = recordDaily(state, result('2026-12-15', true))
  assert.equal(state.streak, 2)
  state = recordDaily(state, result('2026-12-15', true, [2, 1]))
  assert.equal(state.streak, 2, 'same-day replay must not extend a streak')
  assert.equal(state.days['2026-12-15'].attempts, 2)
  state = recordDaily(state, result('2026-12-16', false))
  assert.equal(state.streak, 0)
  assert.equal(state.bestStreak, 2)
  assert.equal(dailyBadge(state, '2026-12-16'), 'LOSS')
  assert.equal(liveStreak(state, '2026-12-17'), 0)
  assert.equal(dailyBadge(state, '2026-12-17'), 'NEW')
})

test('a winning replay of a lost day restores the streak that day earned', () => {
  let state = readDaily(null)
  state = recordDaily(state, result('2026-12-14', true))
  state = recordDaily(state, result('2026-12-15', false))
  assert.equal(state.streak, 0)
  state = recordDaily(state, result('2026-12-15', true))
  assert.equal(state.streak, 2, 'the day is now a win, so both days count')
  assert.equal(dailyBadge(state, '2026-12-15'), 'WON')
  state = recordDaily(state, result('2026-12-16', true))
  assert.equal(state.streak, 3)
  assert.equal(state.bestStreak, 3)
})

test('winning replay restores a long run across losses, reloads and a month boundary', () => {
  let state = readDaily(null)
  for (let i = 1; i <= 35; i++) state = recordDaily(state, result(dayKey(new Date(2026, 0, i)), true))
  const day = '2026-02-05'
  for (const win of [false, false, true, true, false]) {
    state = readDaily(JSON.stringify(recordDaily(state, result(day, win))))
  }
  assert.equal(state.streak, 36)
  assert.equal(state.bestStreak, 36)
  assert.equal(state.days[day].attempts, 5)
  assert.equal(Object.keys(state.days).length, 30)
  assert.equal(recordDaily(state, result('2026-02-07', true)).streak, 1)
})

test('older saves with a won replay and a zero streak recover from consecutive results', () => {
  let state = recordDaily(readDaily(null), result('2026-12-31', true))
  state = recordDaily(state, result('2027-01-01', true))
  const repaired = readDaily(JSON.stringify({ ...state, streak: 0, bestStreak: 1 }))
  assert.equal(repaired.streak, 2)
  assert.equal(repaired.bestStreak, 2)
})

test('a missed day ends the streak but a win today starts a new one', () => {
  let state = recordDaily(readDaily(null), result('2026-12-14', true))
  assert.equal(liveStreak(state, '2026-12-15'), 1)
  assert.equal(liveStreak(state, '2026-12-16'), 0)
  assert.equal(dailyBadge(state, '2026-12-15'), '1 DAY')
  state = recordDaily(state, result('2026-12-16', true))
  assert.equal(state.streak, 1)
})

test('daily store rejects corrupt entries and keeps only the last 30 days', () => {
  assert.deepEqual(readDaily('not json'), readDaily(null))
  const bad = recordDaily(readDaily(null), result('2026-12-14', true))
  bad.days['2026-12-14'].score = [2, -1] as unknown as [number, number]
  assert.deepEqual(readDaily(JSON.stringify(bad)), readDaily(null))
  let state = readDaily(null)
  for (let i = 0; i < 35; i++) {
    const day = dayKey(new Date(2026, 0, 1 + i))
    state = recordDaily(state, result(day, true))
  }
  assert.equal(Object.keys(state.days).length, 30)
  assert.ok(!state.days['2026-01-01'])
  assert.equal(state.days['2026-02-04'].win, true)
})
