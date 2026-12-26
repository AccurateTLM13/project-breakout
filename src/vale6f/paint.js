import { state, stance } from './motion.js'
import { bore } from './bore.js'
export { bore }
// Compiled only for the Vale 6F game variant.
import { advance as travelBall, launch as legacy, RADIUS, DRAG, DROP } from '../sim/paint'
import { DT } from '../sim/content'
export { botGear } from '../sim/paint'
const travel = (1 - Math.exp(-DRAG * DT)) / DRAG
const gravity = (DROP * (DT - travel)) / DRAG
const samples = new WeakMap()
export function sample(g) {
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

// PointTape rebuilds players and balls with different identities. Capture
// solved inputs by slot and the finalized release paths in tape ball order.
export function recordPresentation(game) {
  const poses = game.players.map(p => state(p).snapshot(p))
  const releases = game.balls.map(release)
  return view => {
    for (const p of view.players) state(p).seek(p, poses[p.id])
    view.balls.forEach((ball, i) => {
      if (releases[i]) paths.set(ball, releases[i])
    })
  }
}
