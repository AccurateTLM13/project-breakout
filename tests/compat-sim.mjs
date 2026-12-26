import assert from 'node:assert/strict'
import { createServer } from 'vite'

const variant = process.argv[2]
assert(['stock','vale'].includes(variant))
const vale = variant === 'vale'
process.env.VALE6F = vale ? '1' : '0'
const server = await createServer({ mode: 'web', server: { middlewareMode: true, watch: null, ws: false, hmr: false },
  optimizeDeps: { noDiscovery: true } })
try {
  const sim = name => server.ssrLoadModule('/src/sim/' + name + '.ts')
  const { Match } = await sim('match')
  const { setup, rookie, complete, reward, parseSave, fixture } = await sim('career')
  if (vale) await (await server.ssrLoadModule('/src/vale6f/paint.js')).prepareRules()
  const { dailySetup, readDaily, recordDaily } = await sim('daily')
  const { styles, unlocked } = await sim('styles')
  const { MARKERS, LOADERS, COLORS, FIRE_MODES, VARIANTS, DT } = await sim('content')
  const { PointTape } = await sim('replay')
  const read = s => parseSave(JSON.stringify(s))
  function roundtrip(s) {
    const next = read(s)
    assert.deepEqual(next, s)
    return next
  }
  const initial = rookie()
  assert.equal(read({ ...initial, version: 2 }), null)
  // Stored scores predating the solver change. Never resolve completed rounds again.
  const archived = { ...initial, games: 3, wins: 2, results: [
    { a: 0, b: 1, score: [2,0] }, { a: 2, b: 3, score: [2,1] },
    { a: 0, b: 2, score: [1,2] }, { a: 1, b: 3, score: [0,2] },
    { a: 0, b: 3, score: [2,1] }, { a: 1, b: 2, score: [1,2] },
  ] }
  assert.equal(fixture(roundtrip(archived)).round, 3)
  for (const invalid of [{ b: 2 }, { score: [2,2] }, { score: [1,0] }, { score: [3,2] }]) {
    const s = structuredClone(archived)
    Object.assign(s.results[0], invalid)
    assert.equal(read(s), null)
  }
  const s = rookie()
  s.xp[0] = 5500
  let combinations = 0
  for (const [marker] of MARKERS.entries()) for (const [hopper] of LOADERS.entries())
    for (const [color] of COLORS.entries()) for (const hand of [-1,1]) for (const fireMode of FIRE_MODES) {
      s.gear = { marker, hopper, color, hand, fireMode }
      assert.deepEqual(setup(roundtrip(s), 'quick', 1).gear, s.gear)
      combinations++
    }
  let looks = 0
  for (const team of styles.team) for (const mask of styles.mask) for (const finish of styles.finish) {
    s.style = { team: team.id, mask: mask.id, finish: finish.id }
    assert.deepEqual(setup(roundtrip(s), 'quick', 1).style, s.style)
    looks++
  }
  assert.deepEqual(MARKERS.slice(9).map(m => m.name), ['Angel','Mantis S1','Vanguard S1','WNG Speed5'])
  console.log(variant, { combinations, looks })
  const match = new Match(setup(initial, 'quick', 8119))
  while (match.phase === 'ready') match.step()
  const player = match.players[0]
  assert.equal(!!player.fitted, vale)
  const motion = vale && await server.ssrLoadModule('/src/vale6f/motion.js')
  const paint = vale && await server.ssrLoadModule('/src/vale6f/paint.js')
  const driven = Object.fromEntries(match.players.slice(1).map(p => [p.id, {}]))
  const tape = new PointTape(match.spec), poses = new Set(), clips = new Set(), samples = []
  tape.record(match)
  for (const [n, command] of [[10,{}],[20,{focus:true}],[20,{lean:1}],[20,{lean:-1}],[18,{}],
    [1,{fire:true}],[1,{swap:true}],[15,{}],[20,{crouch:true}],[20,{}],[18,{forward:1,sprint:true}],
    [1,{crouch:true}],[100,{}],[1,{dive:true}],[60,{}],[1,{hit:true}]]) {
    if (command.hit) { player.alive = false; player.outTime = match.seconds }
    for (let i = 0; i < n; i++) {
      match.step(command, driven)
      poses.add(player.pose)
      if (vale) for (const clip of motion.state(player).active.keys()) clips.add(clip)
      tape.record(match)
      samples.push([match.ticks, player.pose, player.hand])
    }
  }
  console.log({ poses, clips })
  assert.equal(poses.size, 5)
  if (vale) assert.equal(clips.size, 10)
  for (const [t, pose, hand] of [...samples, ...samples.reverse()]) {
    const p = tape.seek(t * DT).players[0]
    assert.equal(p.pose, pose)
    assert.equal(p.hand, hand)
  }
  const range = new Match(setup(initial, 'range', 8119))
  for (const [i, marker] of MARKERS.entries()) {
    range.setMarker(i)
    range.step()
    assert.equal(range.players[0].marker.name, marker.name)
    for (const hand of [1,-1]) {
      range.step({ fire: true, swap: range.players[0].hand !== hand })
      const p = range.players[0], ball = range.balls.at(-1)
      assert.equal(p.hand, hand)
      assert.equal(p.fired, range.seconds)
      if (vale) assert.deepEqual(paint.release(ball).tip, p.exit)
      range.resetRange()
      range.step()
    }
  }
  assert.equal(complete(initial, range), initial)
  function finish(save, spec) {
    const game = new Match(spec)
    let ticks = 0
    while (game.phase !== 'final') {
      assert(++ticks < 30000)
      if (game.phase === 'point') game.prepare()
      game.step({ fire: true, reload: !game.players[0].balls, pump: game.players[0].needsPump })
    }
    const next = complete(save, game), result = game.outcome()
    if (spec.watch || game.practice) assert.equal(next, save)
    else {
      assert.equal(next.games, save.games + 1)
      assert.equal(next.wins, save.wins + +(result.winner === 0))
      assert.deepEqual(next.xp, save.xp.map((x,i) => x + reward(result,i)))
      assert.deepEqual(next.tags, save.tags.map((x,i) => x + result.stats[i].tags))
      assert.deepEqual(next.gear, save.gear)
      assert.deepEqual(next.style, save.style)
    }
    console.log(spec.mode, spec.variant, spec.watch, game.number, result.score, next.xp)
    return [roundtrip(next), result]
  }
  let career = rookie()
  career.xp[0] = 499
  for (let i = 0; i < 4; i++) {
    const previous = career
    ;[career] = finish(previous, setup(previous, 'cup', 8207 + i))
    if (!i) assert.deepEqual(unlocked(499, career.xp[0]), ['Voltage','Polar'])
    assert.deepEqual(career.results.slice(0,-2), previous.results)
    assert.equal(fixture(career).round, i + 1)
  }
  assert.equal(career.trophies, +(fixture(career).rank === 1))
  for (const [variant] of VARIANTS.entries()) finish(s, { ...setup(s, 'quick', 8119), variant })
  finish(s, { ...setup(s, 'quick', 8119), watch: true })
  finish(s, setup(s, 'practice', 8119))
  const day = '2026-03-15'
  const [,o] = finish(s, dailySetup(s, day))
  const daily = recordDaily(readDaily(null), { day, score:o.score, win:o.winner===0, ...o.stats[0], attempts:1 })
  assert.deepEqual(readDaily(JSON.stringify(daily)).days[day].score, o.score)
  console.log('PASS', variant)
} finally { await server.close() }
