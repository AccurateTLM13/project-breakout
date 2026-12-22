import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feedback, reloadPose, reloadReach, shotPulse } from '../src/markerFeedback'
import { baseGear, COBALT, DT, exhibition, MARKERS, PUMPS } from '../src/sim/content'
import { Match } from '../src/sim/match'

const range = (marker: number) => new Match({
  ...exhibition(8100), mode: 'range', gear: { ...baseGear(), marker },
})

test('each presentation settles without accumulation and keeps the Cobalt alias', () => {
  assert.equal(feedback.length, MARKERS.length)
  assert.equal(feedback[COBALT], feedback[0])
  for (const [i, profile] of feedback.entries()) {
    const { interval, pump } = MARKERS[i]
    assert.equal(shotPulse(profile, 0), 1)
    assert.equal(shotPulse(profile, -DT), 0)
    assert.equal(shotPulse(profile, profile.recovery), 0)
    assert.equal(shotPulse(profile, 1), 0)
    if (!pump) assert.ok(profile.recovery <= interval * DT)
    const samples = Array.from({ length: 101 }, (_, k) => shotPulse(profile, k * profile.recovery / 100))
    assert.ok(samples.every(n => n >= -.25 && n <= 1))
    assert.ok(samples.some(n => n < 0))
    assert.ok(profile.sound.every(value => value > 0 && Number.isFinite(value)))
  }
  for (const curve of [reloadPose, reloadReach]) {
    assert.equal(curve(0), 0)
    assert.equal(curve(.5), 1)
    assert.equal(curve(1), 0)
  }
  assert.ok(reloadReach(.2) > reloadPose(.2))
})

test('saved slots retain their timing, agility and spread across the catalog', () => {
  const baseline = [
    [6, .006, 1], [6, .009, 1.07], [8, .003, .98], [4, .008, 1], [6, .0045, .95],
    [5, .0055, .93], [25, .0036, 1.06], [38, .0017, .99], [6, .006, 1],
    [5, .004, 1], [6, .004, 1.04],
  ]
  assert.deepEqual(MARKERS.slice(0, baseline.length).map(m => [m.interval, m.scatter, m.agility]), baseline)
  for (const [i, { interval, pump }] of MARKERS.entries()) {
    const game = range(i)
    const events: number[] = []
    for (let tick = 0; tick < 121; tick++) {
      game.step({ fire: true })
      if (game.effects.some(e => e.kind === 'shot')) events.push(tick)
    }
    assert.deepEqual(events, Array.from({ length: pump ? 1 : 1 + Math.floor(120 / interval) }, (_, k) => k * interval))
    assert.equal(game.players[0].balls, 160 - events.length)
  }
})

test('range reset cancels the pending pump and stale impulse without generating another press', () => {
  for (const marker of PUMPS) {
    const game = range(marker), player = game.players[0]
    game.step({ fire: true })
    assert.equal(player.needsPump, true)
    game.resetRange()
    assert.equal(player.needsPump, false)
    game.step({ fire: true })
    assert.equal(player.balls, player.capacity)
    game.step()
    game.step({ fire: true })
    game.step({ pump: true })
    assert.ok(player.cooldown > 0)
    game.resetRange()
    assert.equal(player.cooldown, 0)
    assert.equal(player.stroke, 0)
    game.step({ fire: true })
    assert.equal(player.fired, game.seconds)
    game.setMarker(COBALT)
    assert.equal(shotPulse(feedback[COBALT], game.seconds - player.fired), 0)
  }
})
