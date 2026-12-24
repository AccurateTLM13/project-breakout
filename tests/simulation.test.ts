import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseGear, COBALT, DT, exhibition, FIELD, MARKERS, POINT_SECONDS, PUMPS, ROUTES, squad, VARIANTS } from '../src/sim/content'
import { BODY, clear, clip, makeLayout, navigation, SELECTABLE_HOME, spawnOf, stance, X, Z, type Bunker } from '../src/sim/field'
import { PointTape } from '../src/sim/replay'
import { Match, simulate } from '../src/sim/match'
import { advance, launch, RADIUS, type Ball, type Impact } from '../src/sim/paint'
import { Player } from '../src/sim/player'
import type { Controls } from '../src/sim/player'
import { complete, fixture, readSave, rookie, setup } from '../src/sim/career'
import { defaultBinds, matchPreset, presetBinds, rebind } from '../src/sim/controls'
import { stick } from '../src/input'
import { captureAllowed, parseCapture, stageScenario, CAPTURE_DEFAULT_SEED } from '../src/capture'

const wall: Bunker = { kind: 'brick', name: 'fixture', key: 'fixture', x: 0, z: 0, w: 1, d: 0.6, h: 2 }
function subject(z: number) {
  const p = new Player(0, squad(0)[0], baseGear())
  p.z = z
  p.sync([])
  return p
}
const ball = (z: number): Ball => ({ x: 0, y: 1.57, z, vx: 0, vy: 0, vz: -74, age: 0, by: 5 })
function hitOf(r: Impact | 'gone' | null): Impact {
  if (r === null || r === 'gone') throw new Error('expected an impact')
  return r
}

test('blocked release hits the correct face and cover shields passing paint', () => {
  const p = subject(0)
  p.x = -1.10
  p.hand = 1
  p.sync([wall])
  const impact = hitOf(advance(launch(p, [wall], 0, 0), [wall], [p]))
  assert.equal(impact.box, 0)
  assert.equal(impact.nx, -1)
  p.hand = -1
  assert.equal(advance(launch(p, [wall], 0, 0), [wall], [p]), null)
  const thin = { ...wall, d: .1 }
  const opponent = subject(-.5)
  advance(ball(.5), [thin], [opponent])
  assert.equal(opponent.danger, 0)
})

test('point tape seeks in either direction without changing the match or awards', () => {
  const game = new Match({...exhibition(8177), race: 1, watch: true, variant: 2})
  const tape = new PointTape(game.spec)
  const samples: { t: number; x: number; z: number; n: number; live: number; paint: number }[] = []
  let steps = 0
  while (game.phase !== 'final') {
    game.step()
    tape.record(game)
    steps += game.effects.filter(e => e.kind === 'step').length
    if (game.phase === 'ready') continue
    const p = game.players[6]
    samples.push({ t: game.seconds, x: p.x, z: p.z, n: p.balls,
      live: game.live[0] + game.live[1], paint: game.balls.length })
  }
  assert.ok(steps > 10 && tape.hits.length && tape.moments.length)
  assert.equal(tape.duration, game.seconds)
  const outcome = JSON.stringify(game.outcome())
  for (const s of [samples.at(-1)!, samples[0], samples[70], samples[28], samples[120]]) {
    const replay = tape.seek(s.t)
    const p = replay.players[6]
    assert.ok(Math.abs(p.x - s.x) < .00001 && Math.abs(p.z - s.z) < .00001)
    assert.equal(p.balls, s.n)
    assert.equal(replay.balls.length, s.paint)
    assert.equal(replay.players.filter(p => p.alive).length, s.live)
  }
  assert.ok(Math.abs(tape.seek(DT * 28.5).players[6].z - (samples[28].z + samples[29].z) / 2) < .00001)
  assert.equal(JSON.stringify(game.outcome()), outcome)
  tape.reset()
  assert.equal(tape.moments.length + tape.duration + tape.hits.length, 0)
})

test('continuous paint flight, gravity and drag, including a sub-tick hit and a miss', () => {
  const p = subject(12),
    b = launch(p, [], 0, 0)
  const initial = b.y,
    speed = b.vz
  for (let i = 0; i < 20; i++) {
    assert.equal(advance(b, [], [p]), null)
  }
  assert.ok(b.vz > speed && b.y < initial - 0.25 && b.age > 0.3)
  assert.equal(hitOf(advance(ball(0.6), [], [subject(0)])).target, 0)
  assert.equal(advance({ ...ball(0.6), x: 0.8 }, [], [subject(0)]), null)
  const first = hitOf(advance(ball(0.97), [wall], [subject(0.12)]))
  assert.equal(first.target, -1)
  assert.ok(Math.abs(first.z - (0.6 + RADIUS)) < 1e-5)
  assert.equal(hitOf(advance(ball(1.6), [wall], [subject(1)])).target, 0)
  assert.equal(advance(ball(-Z - 2), [], []), 'gone')
})
test('can and wedge occlusion use their actual profile, not a bounding box', () => {
  const a = { x: 0.85, y: 1.3, z: 1 },
    b = { ...a, z: -1 }
  assert.equal(clear([wall], a, b), false)
  assert.equal(clear([{ ...wall, kind: 'dorito' }], a, b), true)
  assert.equal(clip({ ...wall, kind: 'can' }, a, 0, 0, -0.45), Infinity)
  assert.ok(!clear([{ ...wall, kind: 'can' }], a, b))
})
test('cover blocks sprint and lean; movement and stance transitions remain bounded', () => {
  const p = subject(3)
  for (let i = 0; i < 60; i++) p.move({ sprint: true, forward: 1 }, [wall])
  assert.equal(p.pose, 'Sprint')
  assert.ok(p.z >= wall.d + BODY - 0.00001)
  p.move({ crouch: true, forward: 1 }, [wall])
  assert.equal(p.pose, 'Slide')
  for (let i = 0; i < 100; i++) p.move({ crouch: true }, [wall])
  assert.ok(p.height < 0.9)
  p.move({ dive: true, right: 1 }, [wall])
  assert.equal(p.pose, 'Dive')
  for (let i = 0; i < 80; i++) p.move({ lean: 1 }, [wall])
  assert.ok(p.lean > 0.98 && p.height > 1.5)
  for (let i = 0; i < 450; i++) p.move({ right: 1, forward: -1 }, [wall])
  assert.ok(p.z <= Z - BODY && p.x <= X - BODY)
  p.x = 1.3
  p.z = 0
  for (let i = 0; i < 25; i++) p.move({ lean: -1 }, [wall])
  assert.ok(p.eye.x > 1.1)
})
test('all layouts and breakout destinations have traversable routes for either side', () => {
  for (const f of FIELD.keys())
    for (const flip of [false, true]) {
      const n = navigation(f, flip)
      assert.deepEqual(n.layout, makeLayout(f, flip))
      for (const d of [1, -1])
        for (const b of n.layout.bunkers)
          for (const s of [-1, 1]) {
            const start = { x: 0, z: 22 * d }
            const end = { x: b.x + s * Math.max(0.2, b.w - 0.41), z: b.z + d * (b.d + 0.48) }
            const path = n.path(start, end)
            assert.ok(path.length, `Unreachable: ${b.name}, layout ${f}`)
            path.forEach((pt, i) => assert.ok(n.visible(i ? path[i - 1] : start, pt)))
          }
    }
})
test('a slide at the Split Peak home corner cannot wedge into an adjacent can', () => {
  const nav = navigation(2),
    p = subject(-16.1)
  p.x = -4.26
  for (let i = 0; i < 30; i++) {
    p.move({ sprint: true, forward: 1, crouch: true, right: -0.25 }, nav.layout.bunkers)
    assert.ok(nav.visible(p, p))
  }
})
test('no contacts through opaque cover; calls order real movements', () => {
  const g = new Match(exhibition())
  g.phase = 'live'
  for (const p of g.players) {
    p.x = 0.1
    p.z = 2 * p.dir
    p.sync(g.field)
  }
  g.step({ call: 'hold' })
  assert.equal(g.contacts[0].size, 0)
  assert.equal(g.contacts[1].size, 0)
  assert.equal(g.orders[0]?.type, 'hold')
  assert.ok(g.report.hidden > 0)
  g.players[5].x = 4
  g.players[5].sync(g.field)
  for (let i = 0; i < 32; i++) g.step()
  g.step({ call: 'push' })
  assert.equal(g.orders[0]?.type, 'push')
  assert.ok(g.players[1].nextMove < g.seconds + 1)
})
test('cadence, empty, reload completion, kit and hand state', () => {
  const g = new Match({ ...exhibition(), mode: 'practice' }),
    p = g.players[0]
  g.phase = 'live'
  p.balls = 3
  for (let i = 0; i < 36; i++) g.step({ fire: true })
  assert.equal(g.stats[0].shots, 3)
  assert.equal(p.balls, 0)
  g.step({ reload: true, swap: true })
  assert.equal(p.hand, -1)
  assert.ok(p.reload > 1)
  for (let i = 0; i < Math.ceil(p.loader.seconds / DT); i++) p.move({}, [])
  assert.equal(p.balls, p.loader.size)
  assert.equal(p.pods, 2)
  p.balls = 0
  p.pods = 0
  p.move({ reload: true }, [])
  assert.equal(p.reload, 0)
})
test('live gate, buzzer, timeout tiebreak, and match termination', () => {
  const g = new Match({ ...exhibition(), race: 2 })
  for (let i = 0; i < 180; i++) g.step({ fire: true, forward: 1 })
  assert.equal(g.seconds, 0)
  assert.equal(g.stats[0].shots, 0)
  g.players[0].z = -22.4
  g.checkPoint()
  assert.equal(g.reason, 'Buzzer')
  assert.deepEqual(g.score, [1, 0])
  g.prepare()
  g.phase = 'live'
  g.seconds = POINT_SECONDS
  g.players[0].z = -12
  g.checkPoint()
  assert.equal(g.reason, 'Field position')
  assert.equal(g.winner, 0)
  assert.deepEqual(g.score, [2, 0])
  g.prepare()
  g.step()
  assert.equal(g.phase, 'final')
})
test('same seed replays, both teams score actions, take cover and communicate', () => {
  const game = simulate(exhibition(57)),
    other = simulate(exhibition(57))
  assert.deepEqual(game.report, other.report)
  assert.deepEqual(game.stats, other.stats)
  for (const stat of ['arrivals', 'reposition', 'suppress', 'hidden', 'messages', 'hits'] as const)
    assert.ok(game.report[stat] > 0, stat)
  assert.ok(game.stats[0].shots > 0 && game.stats[5].shots > 0)
})
test('the same seed and human command stream replay tick-for-tick', () => {
  const state = (g: Match) =>
    [
      g.phase,
      g.seconds.toFixed(3),
      g.score.join(':'),
      g.live.join(':'),
      ...g.players.flatMap((p) => [p.x.toFixed(4), p.z.toFixed(4), p.yaw.toFixed(4), +p.alive, p.balls, p.pods]),
      ...g.balls.flatMap((b) => [b.x.toFixed(3), b.y.toFixed(3), b.z.toFixed(3)]),
    ].join('|')
  const play = () => {
    const g = new Match(exhibition(4242))
    const timeline: string[] = []
    for (let t = 0; g.phase !== 'final'; t++) {
      if (g.phase === 'point') g.prepare()
      const input: Controls = {
        forward: t % 150 < 70 ? 1 : 0,
        right: t % 97 < 20 ? -0.6 : t % 131 < 12 ? 0.4 : 0,
        turn: Math.sin(t / 37) * 0.016,
        look: Math.sin(t / 53) * 0.004,
        fire: t % 23 < 8,
        firePressed: t % 23 === 0,
        sprint: t % 170 < 28,
        crouch: t % 211 === 60,
        dive: t % 307 === 90,
        reload: t % 263 === 120,
        call: t % 191 === 45 ? 'push' : undefined,
      }
      g.step(input)
      if (t % 10 === 0) timeline.push(state(g))
    }
    return { g, timeline }
  }
  const a = play(),
    b = play()
  assert.ok(a.timeline.length > 50)
  assert.deepEqual(a.timeline, b.timeline)
  assert.deepEqual(a.g.score, b.g.score)
  assert.deepEqual(a.g.stats, b.g.stats)
})
test('lockstep peers converge with driven remote inputs and checksums agree', () => {
  const play = (driven: boolean) => {
    const g = new Match(exhibition(777))
    const sums: number[] = []
    for (let t = 0; t < 900 && g.phase !== 'final'; t++) {
      if (g.phase === 'point') g.prepare()
      const remote: Record<number, Controls> = driven
        ? {
            6: {
              forward: t % 120 < 60 ? 1 : -0.4,
              right: t % 89 < 25 ? 0.5 : 0,
              turn: Math.sin(t / 41) * 0.02,
              fire: t % 29 < 6,
              crouch: t % 173 === 80,
            },
            2: { call: t % 151 === 40 ? 'hold' : undefined },
          }
        : {}
      g.step({ forward: t % 140 < 70 ? 1 : 0, fire: t % 31 < 5 }, remote)
      sums.push(g.checksum())
    }
    return { g, sums }
  }
  assert.equal(new Match(exhibition(777)).checksum(), new Match(exhibition(777)).checksum())
  const a = play(true), b = play(true), bot = play(false)
  assert.ok(a.sums.length > 300)
  assert.deepEqual(a.sums, b.sums)
  const diverged = a.sums.findIndex((sum, i) => sum !== bot.sums[i])
  assert.ok(diverged >= 0 && diverged < 300, 'driven inputs must replace bot drive')
})
test('play and serialize a complete season; practice and viewing cannot earn XP', () => {
  let save = rookie()
  assert.deepEqual(readSave('invalid'), save)
  const watcher = simulate(exhibition(42))
  assert.equal(complete(save, watcher), save)
  for (let i = 0; i < 4; i++) {
    const spec = setup(save, 'cup', 100 + i),
      g = new Match(spec)
    assert.equal(fixture(save).round, i)
    if (i < 3) assert.equal(spec.away, i + 1)
    assert.deepEqual(spec.routes, ROUTES[0])
    for (let j = 0; j < 2; j++) {
      g.phase = 'live'
      g.live = [5, 0]
      g.checkPoint()
      if (!j) g.prepare()
    }
    save = readSave(JSON.stringify(complete(save, g)))
  }
  assert.equal(save.results.length, 8)
  assert.equal(save.trophies, 1)
  assert.equal(fixture(save).rank, 1)
  assert.equal(save.wins, 4)
  assert.ok(save.xp[0] > 500)
  assert.ok(setup(save, 'quick', 2).squad[0].aim > squad(0)[0].aim)
})
test('one clean hit, including friendly paint, changes live count only once', () => {
  const g = new Match(exhibition(9))
  g.phase = 'live'
  const me = g.players[0]
  me.z = 21
  me.sync(g.field)
  g.balls = [{ ...ball(21.42), by: 2 }, ball(21.51)]
  g.step()
  assert.equal(g.live[0], 4)
  assert.equal(g.stats[2].friendly, 1)
  assert.equal(g.stats[5].tags, 0)
  assert.equal(g.stats[0].outs, 1)
  assert.equal(me.alive, false)
  g.step({ fire: true, call: 'push' })
  assert.equal(g.stats[0].shots, 0)
  assert.equal(g.orders[0], null)
})
test('track expires behind a bunker; observing a team through a closed lane is impossible', () => {
  const g = new Match(exhibition(21))
  g.phase = 'live'
  for (const p of g.players) {
    if (p.id !== 5 && p.id !== 0) p.alive = false
    p.x = 0.1
    p.z = p.dir * 3
    p.sync(g.field)
  }
  const bot = g.players[5]
  bot.path = []
  bot.nextMove = 100
  const snapshot = { id: 0, x: 6, y: 1.6, z: 3, time: 0, vx: 0, vz: 0 }
  g.contacts[1].set(0, snapshot)
  bot.seen = snapshot
  for (let i = 0; i < 250; i++) g.step()
  assert.equal(bot.seen, null)
  assert.equal(g.contacts[1].size, 0)
})
test('practice clock has a terminal result even if all moving targets are ignored', () => {
  const g = new Match(setup(rookie(), 'practice', 55))
  for (let i = 0; i < 94 / DT; i++) g.step()
  assert.equal(g.phase, 'final')
  assert.equal(
    g.stats.reduce((s, n) => s + n.shots, 0),
    0,
  )
  const save = rookie()
  assert.equal(complete(save, g), save)
})
test('Spillway keeps field slot 1 and solid pipe cover across both lane orientations', () => {
  assert.deepEqual(FIELD, ['Palm Circuit', 'Spillway', 'Split Peak', 'Switchyard', 'High Desert', 'Timberline'])
  for (const flip of [false, true]) {
    const { bunkers, count } = makeLayout(1, flip)
    assert.equal(count, 19)
    assert.equal(bunkers.length, 43)
    assert.equal(bunkers[0].kind, 'tube')
    for (const b of bunkers.filter(b => b.kind === 'tube')) {
      const diameter = 2 * Math.min(b.w, b.d)
      assert.equal(b.h % diameter, 0)
      const start = { x: b.x, y: b.h - .01, z: b.z + b.d + 1 }
      assert.ok(Number.isFinite(clip(b, start, 0, 0, -2)))
      assert.equal(clip(b, { ...start, y: b.h + .01 }, 0, 0, -2), Infinity)
    }
  }
})

test('bunker identity and shared derivations stay stable', () => {
  for (const f of FIELD.keys())
    for (const flip of [false, true]) {
      const layout = makeLayout(f, flip)
      assert.equal(new Set(layout.bunkers.map((b) => b.key)).size, layout.bunkers.length)
      assert.ok(layout.count >= SELECTABLE_HOME)
    }
  const base = makeLayout(0).bunkers
  assert.deepEqual(
    ROUTES.map((r) => r.map((i) => base[i].key)),
    [
      ['home', 'snake-insert', 'right-can', 'snake-1', 'd2'],
      ['left-post', 'snake-1', 'left-can', 'snake-2', 'd1'],
      ['center-wedge', 'left-post', 'home', 'snake-insert', 'right-post'],
      ['d1', 'home', 'right-can', 'snake-1', 'd3'],
    ],
  )
  // Lane flip renames display names, not identity; mirrors carry the -away suffix.
  assert.equal(makeLayout(0, true).bunkers[1].key, 'left-can')
  assert.equal(base[makeLayout(0).count].key, 'home-away')
  // spawnOf is the Player constructor derivation for both sides.
  for (let id = 0; id < 10; id++) {
    const p = new Player(id, squad(0)[id % 5], baseGear())
    const s = spawnOf(p.slot)
    assert.equal(p.x, s.x)
    assert.equal(p.z, p.dir * s.zAbs)
  }
  // stance(): peek inset and depth pad in both directions, plus the diagram form.
  const b = base[0]
  assert.deepEqual(stance(b, 1, 1), { x: b.x + Math.max(0.2, b.w - 0.41), z: b.z + (b.d + 0.48) })
  assert.deepEqual(stance(b, -1, -1), { x: b.x - Math.max(0.2, b.w - 0.41), z: b.z - (b.d + 0.48) })
  assert.deepEqual(stance(b, 1, 0, 0.5), { x: b.x, z: b.z + b.d + 0.5 })
})

test('a pump needs a complete manual stroke and a fresh press for every shot', () => {
  for (const marker of PUMPS) {
    const g = new Match({ ...exhibition(43), mode: 'practice', gear: { ...baseGear(), marker } })
    g.phase = 'live'
    const p = g.players[0]
    for (let i = 0; i < 64; i++) g.step({ fire: true })
    assert.equal(g.stats[0].shots, 1)
    assert.equal(p.needsPump, true)
    g.step({})
    g.step({ fire: true })
    assert.equal(g.stats[0].shots, 1)
    g.step({ pump: true, fire: true })
    assert.equal(g.effects.filter(e => e.kind === 'pump').length, 1)
    assert.equal(p.cooldown, p.marker.interval)
    let maxStroke = 0
    for (let t = 0; t < p.marker.interval; t++) {
      g.step({ pump: true, fire: true, reload: t === 3 })
      maxStroke = Math.max(maxStroke, p.stroke)
    }
    assert.ok(maxStroke > .99)
    assert.equal(p.cooldown, 0)
    assert.equal(p.reload, 0)
    assert.equal(p.stroke, 0)
    assert.equal(g.stats[0].shots, 1)
    g.step({ fire: true, firePressed: true })
    assert.equal(g.stats[0].shots, 2)
    g.step({ reload: true })
    while (p.reload) g.step({})
    assert.equal(p.needsPump, true)
    g.step({ fire: true })
    assert.equal(g.stats[0].shots, 2)
  }
})

test('restricted games enforce every slot, preserve the equipped kit and reset at each point', () => {
  for (const [variant, rule] of VARIANTS.entries()) {
    const saved = rookie()
    const g = new Match({ ...setup(saved, 'quick', 129), variant })
    assert.equal(saved.gear.marker, 0)
    for (const p of g.players) {
      if (rule.pump) assert.ok(p.marker.pump)
      assert.equal(p.balls, rule.paint || p.loader.size)
      assert.equal(p.pods, rule.paint ? 0 : 3)
    }
    if (!rule.paint) continue
    const p = g.players[0]
    g.phase = 'live'
    p.balls = 1
    g.step({ fire: true })
    g.step({ reload: true, pump: true })
    assert.equal(p.balls, 0)
    assert.equal(p.reload, 0)
    p.x = 0
    p.z = -22.45
    g.checkPoint()
    assert.equal(g.reason, 'Buzzer')
    g.prepare()
    assert.equal(g.players[0].balls, rule.paint)
    assert.equal(g.players[0].needsPump, false)
    assert.equal(g.players[0].cooldown, 0)
    assert.equal(g.stats[0].shots, 1)
  }
  const s = { ...rookie(), field: FIELD.length - 1, gear: { ...baseGear(), marker: PUMPS[1] } }
  assert.deepEqual(readSave(JSON.stringify(s)), s)
  assert.equal(setup(s, 'cup', 1).variant, 0)
  assert.equal(setup(s, 'cup', 1).field, 0)
})

test('pump bots cycle between shots and never spend more than the point allowance', () => {
  const spec = { ...exhibition(560), field: 5, race: 1, variant: 2 }
  const pumps = Array(10).fill(0)
  const g = simulate(spec, game => {
    for (const e of game.effects) if (e.kind === 'pump') pumps[e.player]++
  })
  for (const [i, s] of g.stats.entries()) {
    assert.ok(s.shots <= 10 && s.shots <= pumps[i] + 1)
    assert.equal(s.reloads, 0)
  }
  assert.ok(g.stats.slice(0, 5).some(s => s.shots > 1))
  assert.ok(g.stats.slice(5).some(s => s.shots > 1))
  assert.equal(g.report.suppress, 0)
  assert.deepEqual(simulate(spec).stats, g.stats)
})

test('paint contacts the moving pose between steps and respects nearer cover', () => {
  const p = subject(0)
  p.x = .16
  p.vx = 6
  p.sync([])
  p.move({ right: 1 }, [])
  assert.ok(p.previousCenters[0].x < .2 && p.shapes[0].x > .24)
  const incoming = () => ({ ...ball(.25), age: DT, y: 1.58 })
  assert.equal(hitOf(advance(incoming(), [], [p])).target, 0)
  const blocker = { ...wall, z: .19, d: .01 }
  assert.equal(hitOf(advance(incoming(), [blocker], [p])).box, 0)
  assert.equal(advance({ ...incoming(), age: 0 }, [], [p]), null)
})

test('sprints accelerate, resist instant reversals and carry into slides and paint flight', () => {
  const p = subject(12)
  const steady = p.scatter
  const shot = launch(p, [], 0, 0)
  p.move({ right: 1, sprint: true }, [])
  assert.ok(p.speed > 0 && p.speed < 1)
  for (let i = 0; i < 22; i++) p.move({ right: 1, sprint: true }, [])
  assert.ok(p.speed > 6)
  p.move({ right: -1 }, [])
  assert.ok(p.vx > 4 && p.scatter > steady * 2)
  assert.ok(launch(p, [], 0, 0).vx > shot.vx)
  p.move({ forward: 1, sprint: true, crouch: true }, [])
  assert.ok(p.pose === 'Slide' && p.vx > 2 && p.vz < -3)
  for (let i = 0; i < 60; i++) p.move({ focus: true, crouch: true }, [])
  assert.equal(p.speed, 0)
  assert.ok(p.scatter < steady * .5)
})

test('scaled radial stick deadzone is symmetric, continuous and normalized', () => {
  assert.deepEqual(stick(0.1, 0.08), [0, 0])
  assert.ok(Math.abs(stick(0.1601, 0)[0]) < 0.001)
  const [x, y] = stick(-1, 1, 1.7)
  assert.ok(x < 0 && x === -y && Math.abs(x * x + y * y - 1) < 1e-8)
  assert.ok(stick(0.5, 0)[0] > stick(0.5, 0, 1.7)[0])
})

test('fire modes: semi fires once per pull, 3-burst fires three, auto fires continuously', () => {
  const spec = { ...exhibition(901), mode: 'range' as const, gear: { ...baseGear(), marker: 0, fireMode: 'semi' as const } }
  const g = new Match(spec)
  assert.equal(g.players[0].fireMode, 'semi')
  // Hold trigger for 20 ticks in semi: only 1 shot
  for (let i = 0; i < 20; i++) g.step({ fire: true, firePressed: i === 0 })
  assert.equal(g.stats[0].shots, 1)
  // Release and pull again: 2nd shot
  g.step({ fire: false })
  g.step({ fire: true, firePressed: true })
  assert.equal(g.stats[0].shots, 2)
  // Toggle to 3-burst via fireMode input
  g.step({ fire: false, fireMode: true })
  assert.equal(g.players[0].fireMode, 'burst')
  for (let i = 0; i < 10; i++) g.step({ fire: false })
  // Single press fires 3 balls even if trigger is released after tick 0
  g.step({ fire: true, firePressed: true })
  for (let i = 0; i < 25; i++) g.step({ fire: false })
  assert.equal(g.stats[0].shots, 5)
  // Holding trigger in burst still stops at 3 balls
  g.step({ fire: true, firePressed: true })
  for (let i = 0; i < 30; i++) g.step({ fire: true })
  assert.equal(g.stats[0].shots, 8)
  // Toggle to auto: holding trigger fires continuously
  g.step({ fire: false, fireMode: true })
  assert.equal(g.players[0].fireMode, 'auto')
  for (let i = 0; i < 24; i++) g.step({ fire: true })
  assert.ok(g.stats[0].shots >= 11)
})

test('teammate takeover transfers control only when out and only to live teammates', () => {
  const g = new Match(exhibition(902))
  g.phase = 'live'
  // Cannot take over while still alive
  assert.equal(g.takeover(1), false)
  // Eliminate player 0
  g.players[0].alive = false
  g.live[0]--
  // Cannot take over an opponent or dead player
  assert.equal(g.takeover(5), false)
  assert.equal(g.takeover(0), false)
  // Take over teammate 2
  assert.equal(g.takeover(2), true)
  assert.equal(g.control, 2)
  const beforeYaw = g.players[2].yaw
  g.step({ turn: 0.25 })
  assert.ok(Math.abs(g.players[2].yaw - (beforeYaw + 0.25)) < 1e-6)
  // Resetting point restores control to player 0
  g.prepare()
  assert.equal(g.control, 0)
})

test('shooting range spawns live with targets, registers hits, and supports live marker switching', () => {
  const g = new Match({ ...exhibition(903), mode: 'range' })
  assert.equal(g.phase, 'live')
  assert.ok(g.targets.length >= 6)
  const moving = g.targets.find((t) => t.moving)!
  const x0 = moving.x
  for (let i = 0; i < 20; i++) g.step()
  assert.notEqual(moving.x, x0)
  // Aim directly at the center 18m static target (x=0, z=1) and fire
  const center = g.targets.find((t) => !t.moving && t.baseX === 0)!
  const me = g.players[0]
  me.x = 0
  me.z = 10
  me.yaw = 0
  me.pitch = Math.atan2(center.y - me.eye.y, me.z - center.z) + 0.015
  me.sync(g.field)
  let hitEvent = false
  g.step({ fire: true, firePressed: true })
  for (let i = 0; i < 20; i++) {
    g.step()
    if (g.effects.some((e) => e.kind === 'target')) hitEvent = true
  }
  assert.ok(hitEvent && g.rangeHits >= 1)
  // Switch marker live on the range
  g.setMarker(PUMPS[0])
  assert.equal(g.players[0].gear.marker, PUMPS[0])
  assert.equal(g.players[0].balls, g.players[0].capacity)
  g.resetRange()
  assert.equal(g.rangeHits, 0)
  assert.equal(g.stats[0].shots, 0)
})

test('Cobalt is an additional balanced kit, with stable saves and pump restrictions', () => {
  const save = rookie()
  save.gear = { ...save.gear, marker: COBALT, hand: -1, hopper: 2, fireMode: 'burst' }
  const loaded = readSave(JSON.stringify(save))
  assert.deepEqual(loaded.gear, save.gear)
  const spec = setup(loaded, 'quick', 912)
  const match = new Match(spec)
  assert.equal(match.players[0].marker.name, 'Cobalt ’05')
  assert.equal(match.players[0].fireMode, 'burst')
  const { agility, scatter, interval } = MARKERS[0]
  assert.deepEqual(match.players[0].marker, { ...MARKERS[COBALT], agility, scatter, interval })
  assert.equal(new PointTape(spec).view.players[0].gear.marker, COBALT)
  for (const variant of [1, 2]) {
    const restricted = new Match({ ...spec, variant })
    assert.ok(restricted.players.every(player => player.marker.pump))
  }
  assert.deepEqual(loaded.gear, save.gear)
})

test('control presets, rebinding conflict swaps, and save persistence', () => {
  const esdf = presetBinds('esdf')
  assert.equal(esdf.forward, 'KeyE')
  assert.equal(matchPreset(esdf), 'esdf')
  // Rebinding forward to KeyS (which is left in ESDF) swaps left to KeyE
  const custom = rebind(esdf, 'forward', 'KeyS')
  assert.equal(custom.forward, 'KeyS')
  assert.equal(custom.left, 'KeyE')
  assert.equal(matchPreset(custom), 'custom')
  // Save round-trip preserves custom binds and fireMode
  const s = {
    ...rookie(),
    gear: { ...rookie().gear, fireMode: 'burst' as const },
    settings: { ...rookie().settings, binds: custom, preset: 'custom' as const },
  }
  const loaded = readSave(JSON.stringify(s))
  assert.deepEqual(loaded.settings.binds, custom)
  assert.equal(loaded.settings.preset, 'custom')
  assert.equal(loaded.gear.fireMode, 'burst')
  // Corrupt bind falls back to rookie
  const bad = { ...s, settings: { ...s.settings, binds: { ...defaultBinds(), forward: 123 } } }
  assert.deepEqual(readSave(JSON.stringify(bad)), rookie())
})


test('capture mode is inert in public builds, active in alpha/standalone/dev', () => {
  // Public web + mirror: no flags set -> ?capture=1 does nothing.
  assert.equal(captureAllowed({}), false)
  assert.equal(captureAllowed({ VITE_ALPHA: '0', VITE_STANDALONE: '0' }), false)
  assert.equal(parseCapture('?capture=1', captureAllowed({})), null)
  // Alpha host, standalone filming file, and local dev may film.
  assert.equal(captureAllowed({ VITE_ALPHA: '1' }), true)
  assert.equal(captureAllowed({ VITE_STANDALONE: '1' }), true)
  assert.equal(captureAllowed({ DEV: true }), true)
  assert.ok(parseCapture('?capture=1', captureAllowed({ VITE_STANDALONE: '1' })))
})

test('capture params parse with defaults and reject garbage', () => {
  assert.equal(parseCapture(''), null)
  assert.equal(parseCapture('?capture=0'), null)
  const d = parseCapture('?capture=1')!
  assert.equal(d.seed, CAPTURE_DEFAULT_SEED)
  assert.equal(d.watch, true)
  assert.equal(d.cam, 'orbit')
  assert.equal(d.hud, false)
  const c = parseCapture('?capture=1&field=3&seed=42&watch=0&marker=8&skill=2&scenario=snap&hud=1&cam=free')!
  assert.deepEqual(
    [c.field, c.seed, c.watch, c.marker, c.skill, c.scenario, c.hud, c.cam],
    [3, 42, false, 8, 2, 'snap', true, 'free'],
  )
  const g = parseCapture('?capture=1&field=99&seed=-4&marker=x&scenario=nope&cam=nope')!
  assert.equal(g.field, 0)
  assert.equal(g.seed, CAPTURE_DEFAULT_SEED)
  assert.equal(g.scenario, 'breakout')
  assert.equal(g.cam, 'orbit')
})

test('capture scenarios stage deterministically and repeat exactly', () => {
  const spec = { ...exhibition(7), watch: true, race: 99 }
  const snapshot = (g: Match) =>
    g.players.map((p) => [p.x.toFixed(4), p.z.toFixed(4), p.alive]).join('|') +
    `/${g.phase}/${g.seconds.toFixed(3)}/${g.live}`
  for (const scenario of ['breakout', 'snap', 'run', 'pointwon'] as const) {
    const a = new Match(spec)
    const seedA = stageScenario(a, scenario, 20261218)
    const b = new Match(spec)
    const seedB = stageScenario(b, scenario, 20261218)
    assert.equal(seedA, seedB, scenario)
    assert.equal(snapshot(a), snapshot(b), scenario)
    assert.equal(a.phase, 'live', scenario)
    if (scenario === 'snap') assert.ok(a.seconds >= 10, `snap at ${a.seconds}s`)
    if (scenario === 'run') assert.ok(a.live[0] + a.live[1] <= 4, `run live ${a.live}`)
    // Re-staging the same match (after play) reproduces the identical take.
    for (let i = 0; i < 300; i++) a.step()
    stageScenario(a, scenario, 20261218)
    assert.equal(snapshot(a), snapshot(b), `${scenario} restage`)
  }
})
