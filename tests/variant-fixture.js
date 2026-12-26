import { DT, exhibition, ROUTES } from '../src/sim/content'
import { Match, simulate } from '../src/sim/match'
import { PointTape } from '../src/sim/replay'
import { navigation, resolve } from '../src/sim/field'


function check(ok, message) {
  if (!ok) throw Error(message)
}

export function fixture() {
  const spec = exhibition(8200)
  spec.gear.marker = 6
  spec.style = { team: 'volt', mask: 'ridge', finish: 'arctic' }
  const game = new Match(spec), tape = new PointTape(spec)
  function play(capture) {
    while (game.phase === 'ready') game.step()
    tape.record(game)
    capture(0)
    for (let t = 1; t <= 64; t++) {
      game.step({ swap: t === 3 || t === 40, fire: t === 17 || t === 54, pump: t === 19,
        crouch: t >= 28 && t < 44, lean: t > 36 ? 1 : 0, turn: .001, look: .0002 })
      tape.record(game)
      capture(t)
    }
  }
  return { game, tape, play }
}

export function regressions(release) {
  const { game, tape, play } = fixture()
  const saved = new Map()
  const snapshot = g => ({
    pose: g.players.flatMap(p => [p.hand, p.stroke, p.gear.marker, ...p.fitted?.shapes.flatMap(s => [s.x,s.y,s.z]) ?? []]),
    paths: g.balls.map(b => release(b)),
  })
  play(t => saved.set(t, snapshot(game)))
  return {
    spillway() {
      const spec = { ...exhibition(8207), field: 1, variant: 1, skill: 1, plan: 2, routes: ROUTES[2], away: 1, flip: false }
      let checked = 0, crossed = false
      simulate(spec, g => {
        if (g.phase !== 'live') return
        checked++
        if (g.number === 2 && g.ticks === 1163 && g.players[3].x < -16) crossed = true
        for (const p of g.players)
          check(g.nav.visible(p, p), JSON.stringify({ seed: 8207, point: g.number, tick: g.ticks, id: p.id, x:p.x, z:p.z }))
      })
      check(checked > 0, 'missing live ticks')
      if (game.players[0].fitted) check(crossed, 'fixture never reached the original corner')
      console.log({ checked })
    },
    corner() {
      for (const flip of [false, true]) {
        const nav = navigation(1, flip)
        const wall = nav.layout.bunkers.find(b => b.key === 'west-wall')
        const sign = Math.sign(wall.x)
        for (const field of [nav.layout.bunkers, [...nav.layout.bunkers].reverse()]) {
          const p = { x: sign * 16.04, z: .15 }
          resolve(p, field)
          check(nav.visible(p, p) && Math.hypot(p.x - sign * 16.04, p.z - .15) < .1, JSON.stringify(p))
          const again = { ...p }
          resolve(again, field)
          check(Math.hypot(p.x - again.x, p.z - again.z) < 1e-9, 'unstable contact')
          const along = { x: sign * 16.2, z: .14 }
          resolve(along, field)
          check(along.x === sign * 16.2 && Math.abs(along.z - .11) < 1e-9, 'blocked wall slide')
        }
      }
    },
    releases() {
      for (const t of [54, 17, 18, 54, 17]) {
        const g = tape.seek(t * DT)
        check(g.balls.some(b => b.by === 0), 'missing fixture shot ' + t)
        check(JSON.stringify(snapshot(g).paths) === JSON.stringify(saved.get(t).paths), 'release mismatch at ' + t)
      }
    },
    poses() {
      for (const t of [64, 0, 3, 17, 31, 32, 33, 40, 54, 17, 0, 64]) {
        const actual = snapshot(tape.seek(t * DT)).pose, expected = saved.get(t).pose
        check(actual.length === expected.length && actual.every((x,i) => Math.abs(x-expected[i]) < .00001),
          'pose mismatch at ' + t + ': ' + actual.length + '/' + expected.length)
      }
      check(JSON.stringify(snapshot(game)) === JSON.stringify(saved.get(64)), 'live state mutated')
    },
  }
}
