import { bore } from './bore.js'
export { bore }
// Compiled only for the Vale 6F game variant.
// Lazy-load motion.js + kinematics.vpk so cold menu entry pays zero rig bytes.
import { advance as travelBall, launch as legacy, RADIUS, DRAG, DROP } from '../sim/paint'
import { DT } from '../sim/content'
export { botGear } from '../sim/paint'
const travel = (1 - Math.exp(-DRAG * DT)) / DRAG
const gravity = (DROP * (DT - travel)) / DRAG
const samples = new WeakMap()
let motionMod = null
let motionPromise = null
export function prepareRules() {
  if (!motionPromise) {
    motionPromise = import('./motion.js').then(async (m) => {
      await m.prepareRules()
      motionMod = m
    }).catch((err) => {
      motionPromise = null
      throw err
    })
  }
  return motionPromise
}
function requireMotion() {
  if (!motionMod) throw new Error('Vale rules not prepared — call prepareRules() before Match.step()')
  return motionMod
}
export function sample(g) {
  const { state, stance } = requireMotion()
  for (const p of g.players) {
    p.releasing = p.fired === g.seconds
    state(p).pose(p, ...stance(p, g, true), true)
  }
  // Resolve new rounds against the final blended pose, after player separation.
  for (const b of g.balls) {
    if (b.age !== 0) continue
    const path = paths.get(b),
      p = g.players[b.by]
    if (!path || !p.releasing) continue
    for (const k of ['x', 'y', 'z']) {
      path.hand[k] += p.eye[k] - path.eye[k]
      path.eye[k] = p.eye[k]
      path.tip[k] = p.exit[k]
      b[k] = path.tip[k] + RADIUS * path.axis[k]
    }
  }
  let bodies = samples.get(g.players)
  if (!bodies) {
    bodies = []
    samples.set(g.players, bodies)
  }
  for (const p of g.players) {
    let b = bodies[p.id]
    if (!b || Object.getPrototypeOf(b) !== p) {
      b = bodies[p.id] = Object.create(p, {
        danger: {
          get: () => p.danger,
          set: (v) => {
            p.danger = v
          },
        },
      })
    }
    if (p.fitted) Object.assign(b, p.fitted)
  }
}
const paths = new WeakMap()
export function launch(p, field, dx, dy) {
  const b = legacy(p, field, dx, dy),
    { tip, axis } = bore(p)
  const hand = {
    x: p.eye.x + Math.cos(p.yaw) * p.hand * 0.155,
    y: p.eye.y - 0.1,
    z: p.eye.z + Math.sin(p.yaw) * p.hand * 0.155,
  }
  for (const k of ['x', 'y', 'z']) b[k] = tip[k] + axis[k] * RADIUS
  paths.set(b, { eye: { ...p.eye }, hand, tip, axis })
  return b
}
export function advance(b, field, players, targets) {
  players = samples.get(players) ?? players
  const path = paths.get(b)
  if (path && b.age === 0) {
    // Sweep the exact chord through the existing collision code before free flight.
    // A temporary pressure counter prevents the short sweeps from scoring near misses.
    const bodies = players
      .filter((p) => p.alive && p.id !== b.by)
      .map((p) => ({
        id: p.id,
        x: p.x,
        z: p.z,
        alive: true,
        side: p.side,
        eye: p.eye,
        shapes: p.shapes,
        danger: 0,
      }))
    for (const [a, z] of [
      [path.eye, path.hand],
      [path.hand, b],
    ]) {
      const probe = {
        ...a,
        age: 0,
        by: b.by,
        vx: (z.x - a.x) / travel,
        vy: (z.y - a.y + gravity) / travel,
        vz: (z.z - a.z) / travel,
      }
      const hit = travelBall(probe, field, bodies, targets, true)
      if (hit) return hit
    }
  }
  return travelBall(b, field, players, targets, true)
}
export function release(ball) {
  return paths.get(ball)
}

// PointTape rebuilds players and balls with different identities. Pack all 10
// solved clip blends into one Float32Array per tick with sparse transfers/releases.
const scratchPack = []
export function recordPresentation(game) {
  const { state } = requireMotion()
  scratchPack.length = 0
  let transfers = null
  const players = game.players
  for (let i = 0; i < players.length; i++) {
    const p = players[i]
    const tr = state(p).packInto(p, scratchPack)
    if (tr) {
      transfers ??= new Array(players.length)
      transfers[i] = tr
    }
  }
  const packed = Float32Array.from(scratchPack)
  const releases = game.balls.length ? game.balls.map(release) : null
  return (view) => {
    let off = 0
    for (let i = 0; i < view.players.length; i++) {
      const p = view.players[i]
      off = state(p).unpackFrom(p, packed, off, transfers ? transfers[i] : null)
    }
    if (releases) {
      const balls = view.balls
      for (let i = 0; i < balls.length; i++) {
        if (releases[i]) paths.set(balls[i], releases[i])
      }
    }
  }
}
