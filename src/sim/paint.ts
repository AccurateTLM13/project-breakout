import { COBALT, DT, PUMPS, type Gear } from './content'
import { type Bunker, clear, clip, COLLIDER, type Point, X, Z } from './field'
import { type Player, type Shape } from './player'

export const SPEED = 74,
  DROP = 9.8,
  DRAG = 0.42,
  RADIUS = 0.018
// Exact drag over a fixed step. Collision tests sweep the chord between those endpoints.
const decay = Math.exp(-DRAG * DT)
const travel = (1 - decay) / DRAG
const dropStep = DROP * (DT - travel) / DRAG
export interface Ball extends Point {
  vx: number
  vy: number
  vz: number
  by: number
  age: number
}
export interface RangeTarget {
  id: number
  x: number
  y: number
  z: number
  baseX: number
  r: number
  range: number
  speed: number
  phase: number
  distance: number
  moving: boolean
  hitAt: number
  hits: number
}
export interface Impact extends Point {
  nx: number
  ny: number
  nz: number
  target: number
  by: number
  box: number
  rangeTarget?: number
}

export function launch(p: Player, obstacles: Bunker[], dx: number, dy: number): Ball {
  const yaw = p.yaw + dx,
    pitch = p.pitch + dy
  const side = p.hand * 0.155
  const pos = { x: p.eye.x + Math.cos(yaw) * side, y: p.eye.y - 0.1, z: p.eye.z + Math.sin(yaw) * side }
  // Stop at the first obstruction between the simulated eye and hand. Resetting the
  // origin to the eye allowed an obstructed side to send paint around solid cover.
  const reachX = pos.x - p.eye.x, reachZ = pos.z - p.eye.z
  let fraction = 1
  for (const b of obstacles) fraction = Math.min(fraction, clip(b, p.eye, reachX, -.1, reachZ, RADIUS))
  if (fraction < 1) {
    const f = Math.min(1, fraction + .00001)
    pos.x = p.eye.x + reachX * f
    pos.y = p.eye.y - .1 * f
    pos.z = p.eye.z + reachZ * f
  }
  const lateral = -side / 17
  const carry = 0.32
  return {
    ...pos,
    vx: Math.sin(yaw + lateral) * SPEED * Math.cos(pitch) + carry * p.vx,
    vy: Math.sin(pitch + 0.006) * SPEED,
    vz: -Math.cos(yaw + lateral) * SPEED * Math.cos(pitch) + carry * p.vz,
    by: p.id,
    age: 0,
  }
}

function sphere(b: Ball, dx: number, dy: number, dz: number, s: Point, end: Shape) {
  // Relative motion catches a crossing runner even when both endpoints are clear.
  dx -= end.x - s.x
  dy -= end.y - s.y
  dz -= end.z - s.z
  const len = dx * dx + dy * dy + dz * dz
  const x = s.x - b.x,
    y = s.y - b.y,
    z = s.z - b.z
  const proj = dx * x + dy * y + dz * z
  const c = x * x + y * y + z * z - (end.r + RADIUS) ** 2
  if (c <= 0) return 0
  if (proj <= 0) return Infinity
  const disc = proj * proj - len * c
  return disc < 0 ? Infinity : (proj - Math.sqrt(disc)) / len
}

export function advance(ball: Ball, field: Bunker[], players: Player[], targets?: RangeTarget[], fitted = false): Impact | 'gone' | null {
  const dx = ball.vx * travel,
    dy = ball.vy * travel - dropStep,
    dz = ball.vz * travel
  let t = ball.y + dy <= 0 && dy < 0 ? -ball.y / dy : Infinity
  let box = -1,
    target = -1,
    rangeTarget = -1
  for (let i = 0; i < field.length; i++) {
    const hit = clip(field[i], ball, dx, dy, dz, RADIUS)
    if (hit < t) {
      box = i
      t = hit
    }
  }
  if (targets) {
    for (const rt of targets) {
      if (Math.abs(ball.x - rt.x) > rt.r + Math.abs(dx) + 0.5 || Math.abs(ball.z - rt.z) > rt.r + Math.abs(dz) + 0.5)
        continue
      const hit = sphere(ball, dx, dy, dz, rt, { x: rt.x, y: rt.y, z: rt.z, r: rt.r })
      if (hit <= 1 && hit < t) {
        t = hit
        rangeTarget = rt.id
        box = -1
        target = -1
      }
    }
  }
  for (const p of players) {
    if (!p.alive || ball.by === p.id) continue
    const x = ball.x - p.x,
      z = ball.z - p.z
    // Fitted athletes can extend a boot behind the origin during a dive.
    if (Math.abs(x) > 2.6 + (fitted ? Math.abs(dx) : 0) ||
        Math.abs(z) > 2.6 + (fitted ? Math.abs(dz) : 0) || ball.y > 3) continue
    // Only unobstructed passes close to the actual pose generate pressure.
    if (p.side !== +(ball.by >= 5) && x * x + z * z < 2.2 &&
        Math.abs(ball.y - p.eye.y) < 1 && clear(field, ball, p.eye))
      p.danger = Math.min(1, p.danger + 0.26)
    for (let i = 0; i < p.shapes.length; i++) {
      const end = p.shapes[i]
      // Newly emitted paint starts at the resolved pose this tick.
      const start = ball.age > 0 ? p.previousCenters[i] : end
      const hit = sphere(ball, dx, dy, dz, start, end)
      if (hit <= 1 && hit < t) {
        t = hit
        target = p.id
        box = -1
      }
    }
  }
  const f = Math.min(1, t)
  ball.x += dx * f
  ball.y += dy * f
  ball.z += dz * f
  if (t <= 1) {
    const { x, y, z, by } = ball
    let nx = 0,
      ny = 1,
      nz = 0
    if (rangeTarget !== -1) {
      nx = 0
      ny = 0
      nz = 1
      return { x, y, z, by, target, box, nx, ny, nz, rangeTarget }
    }
    if (box !== -1) {
      const b = field[box]
      if (y < b.h + RADIUS - 0.002) {
        ny = 0
        if (COLLIDER[b.kind] === 'cylinder') {
          nx = (x - b.x) / b.w ** 2
          nz = (z - b.z) / b.d ** 2
        } else if (Math.abs(z - b.z) >= b.d + RADIUS - 0.003) nz = Math.sign(z - b.z)
        else {
          nx = Math.sign(x - b.x)
          ny = COLLIDER[b.kind] === 'prism' ? b.w / b.h : 0
        }
      }
    }
    return { x, y, z, by, target, box, nx, ny, nz }
  }
  ball.vx *= decay
  ball.vy = ball.vy * decay - DROP * travel
  ball.vz *= decay
  ball.age += DT
  if (ball.age >= 2 || Math.abs(ball.x) > X + 2 || Math.abs(ball.z) > Z + 2) return 'gone'
  return null
}

// Keep each role's original handling. The second Vector slot wears the Cobalt kit.
const openKits = [0, 1, 2, PUMPS[0], 4, 5, COBALT, 1, PUMPS[1], 3]
export function botGear(id: number, pumpOnly = false): Gear {
  const slot = id % 5
  return {
    // Mirrored roles keep both pumps from landing on the same team in mixed games.
    marker: pumpOnly ? PUMPS[slot % PUMPS.length] : openKits[id % openKits.length],
    hopper: slot === 2 ? 1 : slot === 0 ? 0 : 2,
    color: 0,
    hand: slot === 3 ? -1 : 1,
  }
}
