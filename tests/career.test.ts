import { careerLevel, equipped, slots, styles, unlocked } from '../src/sim/styles'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ANGEL, COBALT, exhibition, MANTIS, MARKERS, ROUTES, VANGUARD, WNG } from '../src/sim/content'
import { Match, simulate } from '../src/sim/match'
import { botGear } from '../src/sim/paint'
import { applyResult, complete, CupResolution, readSave, rookie, setup, type Save } from '../src/sim/career'

function wonCupGame(save: Save, seed: number) {
  const g = new Match(setup(save, 'cup', seed))
  for (let i = 0; i < 2; i++) {
    g.phase = 'live'
    g.live = [5, 0]
    g.checkPoint()
    if (i === 0) g.prepare()
  }
  assert.equal(g.phase, 'final')
  return g
}

test('match owns its routes; outcome is a plain read model', () => {
  const spec = { ...exhibition(7), routes: [...ROUTES[0]] }
  const g = new Match(spec)
  g.setRoutes(ROUTES[1])
  assert.deepEqual(spec.routes, ROUTES[0])
  assert.deepEqual(g.spec.routes, ROUTES[1])
  assert.notEqual(g.spec.routes, ROUTES[1])
  spec.routes.push(99)
  assert.equal(g.spec.routes.length, 5)
  const o = g.outcome()
  assert.equal(o.phase, g.phase)
  assert.deepEqual(o.score, [0, 0])
  assert.notEqual(o.score, g.score)
  assert.equal(o.mode, 'quick')
})

test('parallel fixture cannot award anything until the player finishes', () => {
  const save = rookie()
  const g = new Match(setup(save, 'cup', 1999))
  const res = CupResolution.schedule(save, g)!
  assert.throws(() => res.finish(save))
  res.step(Infinity)
  assert.throws(() => res.finish(save))
  assert.equal(save.games + save.results.length, 0)
  while (g.phase !== 'final') {
    g.phase = 'live'
    g.live = [5, 0]
    g.checkPoint()
    if (g.phase as string === 'point') g.prepare()
  }
  const saved = readSave(JSON.stringify(res.finish(applyResult(save, g))))
  assert.deepEqual(saved, complete(save, g))
  assert.equal(saved.results.length, 2)
  assert.equal(saved.games, 1)
})

test('sliced cup resolution equals synchronous complete', () => {
  const started = rookie()
  const g = wonCupGame(started, 100)
  const applied = applyResult(started, g)
  const res = CupResolution.begin(started, g)
  assert.ok(res)
  let n = 0
  while (!res.step(2) && ++n < 100000) {
    // sliced equivalent of complete()
  }
  assert.deepEqual(res.finish(applied), complete(started, g))
  assert.equal(res.finish(applied).results.length, 2)
})

test('cup resolution slices: zero budget makes no progress, small budgets finish', () => {
  const started = rookie()
  const g = wonCupGame(started, 101)
  const res = CupResolution.begin(started, g)
  assert.ok(res)
  assert.equal(res.step(0), false)
  let n = 0
  while (!res.step(2) && ++n < 100000) {
    // bounded slices
  }
  assert.equal(res.done, true)
  assert.ok(n > 1)
})

test('readSave rejects corrupt progression and preference types', () => {
  const good = rookie()
  assert.deepEqual(readSave(JSON.stringify(good)), good)
  assert.deepEqual(readSave(JSON.stringify({ ...good, xp: [-1, 0, 0, 0, 0] })), good)
  assert.deepEqual(readSave(JSON.stringify({ ...good, tags: [0, 0, 0, 0, -1] })), good)
  assert.deepEqual(
    readSave(JSON.stringify({ ...good, settings: { ...good.settings, muted: 'yes' } })),
    good,
  )
  assert.deepEqual(readSave(JSON.stringify({ ...good, results: [{ a: 0, b: 1, score: [2, -1] }] })), good)
})

test('marker catalog: round-trip every slot, reject past the catalog and preserve bot roles', () => {
  // Save files persist array indices. Vanguard and WNG may only be appended, in that order.
  const order = ['Vector 10', 'Arc Lite', 'Flux S', 'Whisper S1', 'X9 Poppet', "'98 Cocker",
    'Relay P', 'Meridian P', "Cobalt ’05", 'Angel', 'Mantis S1', 'Vanguard S1', 'WNG Speed5']
  assert.deepEqual([COBALT, ANGEL, MANTIS, VANGUARD, WNG], [8, 9, 10, 11, 12])
  assert.equal(MARKERS.length, WNG + 1)
  assert.deepEqual(MARKERS.map(m => m.name), order)
  const top = MARKERS.length - 1
  for (const marker of MARKERS.keys()) {
    const saved = { ...rookie(), gear: { ...rookie().gear, marker } }
    assert.deepEqual(readSave(JSON.stringify(saved)), saved)
  }
  const past = { ...rookie(), gear: { ...rookie().gear, marker: top + 1 } }
  assert.deepEqual(readSave(JSON.stringify(past)), rookie())
  // Keep the original ten role assignments stable in seeded matches and replay.
  assert.deepEqual(Array.from({ length: 10 }, (_, id) => botGear(id).marker), [0,1,2,6,4,5,8,1,7,3])
  for (const team of [0, 5]) {
    const roles = Array.from({ length: 5 }, (_, slot) => MARKERS[botGear(team + slot).marker])
    assert.equal(roles.filter(m => m.pump).length, 1)
  }
})

test('headless budget: matches terminate inside the format bound with bounded paint', () => {
  const t0 = performance.now()
  for (const seed of [8200, 8201, 8202]) {
    const g = simulate(exhibition(seed))
    assert.equal(g.phase, 'final')
    assert.ok(g.report.peak <= 210, `peak paint ${g.report.peak}`)
    assert.ok(g.report.pointLog.length >= 2)
  }
  // Generous bound: catches an order-of-magnitude regression without flaking on slow hosts.
  assert.ok(performance.now() - t0 < 5000)
})

test('cosmetics follow the captain level, including imported saves and exact XP boundaries', () => {
  const save = rookie()
  assert.deepEqual(readSave(JSON.stringify(save)), save)
  assert.equal(careerLevel(499), 1)
  assert.equal(careerLevel(500), 2)
  for (const slot of slots) {
    for (const option of styles[slot].slice(1)) {
      const threshold = (option.level - 1) * 500
      const choice = { [slot]: option.id }
      assert.equal(equipped(choice, threshold - 1)[slot], styles[slot][0].id)
      assert.equal(equipped(choice, threshold)[slot], option.id)
      assert.ok(unlocked(threshold - 1, threshold).includes(option.name))
    }
  }
  const style = { team: 'royal', mask: 'ridge', finish: 'alloy' }
  save.xp[1] = 5500
  assert.deepEqual(readSave(JSON.stringify({ ...save, style })).style, equipped({}, 0))
  save.xp[0] = 5500
  const loaded = readSave(JSON.stringify({ ...save, style }))
  assert.deepEqual(loaded.style, style)
  for (const mode of ['quick', 'cup', 'daily', 'practice', 'range'] as const)
    assert.deepEqual(setup(loaded, mode, 1).style, style)
  assert.deepEqual(equipped({ ...style, mask: 'obsolete' }, 5500), { ...style, mask: 'classic' })
})

test('a completed career match unlocks new options and a watched match earns none', () => {
  const save = rookie()
  save.xp[0] = 499
  const game = wonCupGame(save, 81)
  const earned = applyResult(save, game)
  assert.deepEqual(unlocked(save.xp[0], earned.xp[0]), ['Voltage', 'Polar'])
  game.spec.watch = true
  assert.equal(applyResult(save, game), save)
})
