import { clamp } from './content'

export type Pos = { x: number; z: number }
export type Point = Pos & { y: number }
export type Kind = 'can' | 'brick' | 'dorito' | 'beam' | 'tower' | 'tube'
export interface Bunker extends Pos {
  w: number
  d: number
  h: number
  kind: Kind
  name: string
  /** Stable identity from the authored name; unaffected by mirroring or lane flip. */
  key: string
}
/** Collision profile per kind; the single source of truth for sim math. */
export type Collider = 'cylinder' | 'box' | 'prism'
export const COLLIDER: Record<Kind, Collider> = {
  can: 'cylinder',
  dorito: 'prism',
  brick: 'box',
  beam: 'box',
  tower: 'box',
  // A lying culvert: box collision is deliberate for now. It matches stacked
  // pipes and the authored h exactly; swap in a cylinder profile if the
  // rounded shoulders ever matter to gameplay.
  tube: 'box',
}
export const X = 18,
  Z = 23,
  BODY = 0.29
/** First N home bunkers are selectable breakout anchors; their identities are preserved across layouts (see docs/DEVELOPMENT.md). */
export const SELECTABLE_HOME = 14
/** Start-box position for a slot: x offset and distance from centre; the side's dir gives the sign. */
export function spawnOf(slot: number): { x: number; zAbs: number } {
  const x = [0, -0.93, 0.93, -1.84, 1.84][slot]
  return { x, zAbs: slot ? 21.21 - Math.abs(x) * 0.18 : 22.55 }
}
/** Stance point beside a bunker: peek inset along x, pad beyond the bunker's depth toward the side's own end. */
export function stance(b: Bunker, dir: number, peek = 0, pad = 0.48): Pos {
  return { x: b.x + peek * Math.max(0.2, b.w - 0.41), z: b.z + dir * (b.d + pad) }
}
export const dist2 = (a: Pos, b: Pos) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2
export const dist = (a: Pos, b: Pos) => Math.sqrt(dist2(a, b))

// Same route slots on every field. Only the near half and center line are authored.
type Placement = [Kind, string, number, number, number, number, number]
const courses: Record<number, { home: Placement[]; center: Placement[] }> = {
  1: { // Spillway – corrugated pipe walls around a split center gate.
    home: [
      ['tube', 'Home', 0.4, 18.8, 3.4, .48, .96],
      ['can', 'Left can', -7.2, 16.6, .55, .55, 2],
      ['can', 'Right can', 7.6, 17, .55, .55, 1.75],
      ['tube', 'Snake corner', -14.6, 18.6, 1.8, .5, 2],
      ['tube', 'D corner', 14.8, 18.2, 1.8, .5, 2],
      ['tube', 'Snake insert', -11, 13.4, .48, 2.6, .96],
      ['tube', 'D1', 10.6, 12.4, 2, .48, .96],
      ['tube', 'Left post', -4, 11.8, .8, .8, 1.6],
      ['tube', 'Snake 1', -15.4, 9.4, .45, 2.2, .9],
      ['tube', 'D2', 14.9, 8.4, 1.6, .48, .96],
      ['tube', 'Center wedge', 0.8, 8, 1.5, .55, 2.2],
      ['tube', 'Right post', 5, 7, .45, 1.8, .9],
      ['tube', 'Snake 2', -12.6, 4.2, 2.2, .48, .96],
      ['tube', 'D3', 9.8, 3.6, 1.9, .48, .96],
      ['tube', 'West wall', -16.4, 4, .45, 3.6, .9],
      ['tube', 'East wall', 16.4, 3.2, .45, 2.8, .9],
      ['tube', 'Snake gate', -9.6, 7, 1.2, .48, 1.92],
      ['can', 'Tire stack', 6.4, 2.4, .7, .7, 1.3],
      ['brick', 'Forty', 2.6, 3, 1.6, .6, 1.2],
    ],
    center: [
      ['can', 'Snake 50', -15.2, 0, .6, .6, 1.6],
      ['can', 'D50', 15.2, 0, .6, .6, 1.6],
      ['tube', 'Gate West', -6, 0, 3, .5, 1],
      ['tube', 'Gate East', 6, 0, 3, .5, 1],
      ['tube', 'Center stack', 0, 0, .9, .6, 2.4],
    ],
  },
  3: { // Switchyard – staggered tracks leading to a pair of central towers.
    home: [
      ['brick', 'Home', 0, 17.6, 2.3, .64, 1.04],
      ['can', 'Left can', -4.8, 14.2, .92, .92, 2.1],
      ['can', 'Right can', 7.8, 16.3, .96, .96, 2.25],
      ['tower', 'Snake corner', -12.2, 18.5, 1.3, .8, 2.3],
      ['tower', 'D corner', 15, 15.9, .9, .8, 2.1],
      ['beam', 'Snake insert', -9.1, 12.4, .62, 2.3, .97],
      ['dorito', 'D1', 10.6, 11.4, 1.8, .94, 2.12],
      ['brick', 'Left post', -6.4, 8.3, 1.65, .59, 1.69],
      ['can', 'Snake 1', -14.2, 11.5, .89, .89, 1.64],
      ['dorito', 'D2', 15.2, 7.8, 1.35, .95, 2.2],
      ['tower', 'Center wedge', -1.8, 10.2, 1.05, 1, 2.45],
      ['beam', 'Right post', 4.3, 10, .6, 2.95, 1.3],
      ['brick', 'Snake 2', -12, 5.8, 1.85, .7, 1.09],
      ['dorito', 'D3', 8, 4.7, 1.65, .92, 1.92],
      ['beam', 'Snake rail', -15.7, 5.5, .53, 3.4, .85],
      ['brick', 'Transfer', 1.5, 4.4, 2, .65, 1.06],
      ['can', 'Junction', -7.8, 3.3, .87, .87, 1.95],
    ],
    center: [
      ['can', 'Snake 50', -14.1, 0, .89, .89, 1.7],
      ['tower', 'West gate', -3.45, 0, 1.15, 1, 2.6],
      ['tower', 'East gate', 3.45, 0, 1.15, 1, 2.6],
      ['brick', 'Platform', 12, 0, 2.5, .65, 1.12],
    ],
  },
  4: { // High Desert – open cross-field sightlines and low islands.
    home: [
      ['brick', 'Home', 3.6, 16, 1.46, .65, 1.32],
      ['can', 'Left can', -7.6, 18, .92, .92, 2.13],
      ['can', 'Right can', 11, 18.4, .84, .84, 1.9],
      ['tower', 'Snake corner', -15, 15.8, .97, .9, 2.08],
      ['tower', 'D corner', 15.6, 13.85, 1, .85, 2.08],
      ['brick', 'Snake insert', -10.2, 11.2, 1.93, .72, 1.13],
      ['dorito', 'D1', 7.7, 11.8, 1.71, .89, 2.27],
      ['can', 'Left post', -3.25, 12.4, .93, .93, 1.55],
      ['can', 'Snake 1', -15.2, 8.4, .77, .77, 1.73],
      ['dorito', 'D2', 13.8, 7.3, 1.71, .87, 2.26],
      ['dorito', 'Center wedge', 0, 6.6, 1.58, .75, 2.09],
      ['brick', 'Right post', 5.5, 4.9, 1.72, .69, 1.07],
      ['beam', 'Snake 2', -14.7, 3.5, .62, 2.03, .85],
      ['dorito', 'D3', 10.8, 2.3, 1.25, .76, 1.69],
      ['can', 'Oasis', -7.1, 5.6, .91, .91, 2.25],
    ],
    center: [
      ['brick', 'West ridge', -10.9, 0, 1.97, .65, 1.22],
      ['brick', 'Mesa', 0, 0, 2.7, .8, 1.05],
      ['can', 'D50', 15.25, 0, .96, .96, 2.35],
    ],
  },
  5: { // Timberline – a dense slalom through the middle and two long wing rails.
    home: [
      ['tower', 'Home', -2.4, 17.9, 1.04, .83, 2.35],
      ['can', 'Left can', -9, 16.5, .85, .85, 1.83],
      ['can', 'Right can', 3.7, 17.9, .85, .85, 2.18],
      ['tower', 'Snake corner', -14.4, 18.3, .97, .89, 2.35],
      ['tower', 'D corner', 13.2, 18.2, 1.39, .8, 2.06],
      ['tower', 'Snake insert', -11.6, 12.6, .9, .92, 2.24],
      ['dorito', 'D1', 8.25, 14.6, 1.78, .86, 2.25],
      ['can', 'Left post', -4.4, 11.6, .85, .85, 2.25],
      ['can', 'Snake 1', -15.55, 13.4, .79, .79, 1.31],
      ['dorito', 'D2', 13.05, 10.2, 1.32, .85, 2.22],
      ['brick', 'Center wedge', 1.2, 12.3, 1.79, .72, 1.7],
      ['tower', 'Right post', 5.4, 8.6, 1, .94, 2.43],
      ['brick', 'Snake 2', -12.4, 3.9, 1.55, .69, 1.3],
      ['dorito', 'D3', 10.7, 4.5, 1.7, .84, 2],
      ['beam', 'Snake rail', -15.55, 7.1, .56, 3.83, .91],
      ['beam', 'East rail', 15.67, 6, .61, 3.65, .94],
      ['tower', 'Grove', -1.25, 6.3, 1.25, .92, 2.41],
      ['brick', 'Glen', -7.5, 6.95, 1.42, .8, 1.3],
    ],
    center: [
      ['tower', 'Snake 50', -15.2, 0, .87, .85, 1.65],
      ['can', 'West pine', -6.75, 0, 1, 1, 2.33],
      ['tower', 'Lookout', .65, 0, 1.42, 1, 2.83],
      ['can', 'East pine', 7.5, 0, 1, 1, 2.33],
      ['tower', 'D50', 15.2, 0, .87, .85, 1.65],
    ],
  },
}

export function makeRangeLayout() {
  const bunkers: Bunker[] = [
    { kind: 'brick', name: 'Left snap', key: 'left-snap', x: -4.4, z: 15.6, w: 0.95, d: 0.55, h: 1.85 },
    { kind: 'can', name: 'Right snap', key: 'right-snap', x: 4.4, z: 15.6, w: 0.78, d: 0.78, h: 2.05 },
    { kind: 'brick', name: 'Far left cover', key: 'far-left-cover', x: -10.5, z: 12.2, w: 1.2, d: 0.6, h: 1.45 },
    { kind: 'dorito', name: 'Far right cover', key: 'far-right-cover', x: 10.5, z: 12.2, w: 1.3, d: 0.75, h: 1.95 },
  ]
  return { bunkers, count: bunkers.length }
}

export function makeLayout(id: number, flip = false) {
  const a: Bunker[] = []
  function add(kind: Kind, name: string, x: number, z: number, w: number, d: number, h: number) {
    a.push({ kind, name, key: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), x, z, w, d, h })
  }
  const p = id === 2
  const course = courses[id]
  if (course) {
    for (const placement of course.home) add(...placement)
  } else {
    // w and d are half-extents. Preserve slot identity for the playbook across layouts.
    add('brick', 'Home', p ? -1.75 : -0.8, 15.6, 1.52, 0.68, p ? 1.8 : 1.26)
    add('can', 'Left can', -5, 17.2, 0.8, 0.8, 2.15)
    add('can', 'Right can', p ? 6.4 : 5.3, 17.8, 0.78, 0.78, 2.15)
    add('tower', 'Snake corner', -14.3, 18.1, 1, 0.81, 2.1)
    add('tower', 'D corner', 14.3, 18.1, 1, 0.81, 2.1)
    add(p ? 'can' : 'brick', 'Snake insert', -10.5, 12.5, 1, 0.78, 1.48)
    add('dorito', 'D1', 10.3, p ? 14 : 12, 1.42, 0.8, 2.05)
    add('can', 'Left post', -4, 9.5, 0.86, 0.86, 2.1)
    add('can', 'Snake 1', -15.4, p ? 12 : 9.2, 0.8, 0.8, 1.51)
    add('dorito', 'D2', 15, 9.7, 1.65, 0.82, 2.23)
    add(p ? 'brick' : 'tower', 'Center wedge', p ? -0.8 : 1.55, 8.9, 0.98, 0.82, 1.88)
    add('brick', 'Right post', 7, p ? 6 : 7.6, 1, 0.87, 1.35)
    add('brick', 'Snake 2', -13.1, 4.4, 1.35, 0.63, 1.26)
    add('dorito', 'D3', p ? 13.9 : 11.8, 3.7, 1.48, 0.85, 2.1)
    add('beam', 'Snake rail', -15.45, 4.61, 0.58, 2.68, 0.96)
    add('can', 'Snake post', -8.3, p ? 7.9 : 5.3, 0.78, 0.78, 1.96)
    if (id !== 0) add('brick', 'Forty', 3.6, 3.35, 1.4, 0.66, 1.22)
  }
  const count = a.length
  for (let i = 0; i < count; i++) a.push({ ...a[i], z: -a[i].z, key: `${a[i].key}-away` })
  if (course) {
    for (const placement of course.center) add(...placement)
  } else {
    add('can', 'Snake 50', -15.45, 0, 0.83, 0.83, 1.49)
    add('dorito', 'D50', 15.35, 0, 1.45, 0.84, 2.02)
    add(p ? 'can' : 'tower', 'Fifty', 0.1, 0, p ? 0.9 : 1.65, 0.94, 2.7)
    add('brick', 'Left 50', p ? -6.1 : -5.3, 0, 1.12, 0.71, 1.31)
    add(p ? 'tower' : 'brick', 'Right 50', 5.3, 0, 1.1, 0.7, p ? 2.36 : 1.27)
  }
  if (flip)
    for (const b of a) {
      b.x = -b.x
      b.name = b.name.replace(/^(Left|Right)/, (side) => (side === 'Left' ? 'Right' : 'Left'))
    }
  return { bunkers: a, count }
}

// Clip a finite segment against a cylinder, box or triangular prism. Infinity is a miss.
export function clip(b: Bunker, origin: Point, dx: number, dy: number, dz: number, pad = 0): number {
  const x = origin.x - b.x,
    z = origin.z - b.z,
    y = origin.y
  const w = b.w + pad,
    d = b.d + pad
  if (Math.abs(x) > w + Math.abs(dx) || Math.abs(z) > d + Math.abs(dz)) return Infinity
  let low = 0,
    high = 1
  if (dy !== 0) {
    const top = (b.h + pad - y) / dy,
      base = (-pad - y) / dy
    low = Math.max(0, Math.min(base, top))
    high = Math.min(1, Math.max(base, top))
    if (low > high) return Infinity
  } else if (y > b.h + pad || y < -pad) return Infinity
  const collider = COLLIDER[b.kind]
  if (collider === 'cylinder') {
    const a = (dx * dx) / (w * w) + (dz * dz) / (d * d)
    const halfB = (x * dx) / (w * w) + (z * dz) / (d * d)
    const c = (x * x) / (w * w) + (z * z) / (d * d) - 1
    if (a < 1e-12) return c <= 0 ? low : Infinity
    const disc = halfB * halfB - a * c
    if (disc < 0) return Infinity
    const root = Math.sqrt(disc)
    if ((-halfB + root) / a < low) return Infinity
    low = Math.max(low, (-halfB - root) / a)
  } else {
    const ax = 1 / (dx || 1e-12),
      az = 1 / (dz || 1e-12)
    const x1 = (-w - x) * ax,
      x2 = (w - x) * ax
    const z1 = (-d - z) * az,
      z2 = (d - z) * az
    low = Math.max(low, Math.min(x1, x2), Math.min(z1, z2))
    high = Math.min(high, Math.max(x1, x2), Math.max(z1, z2))
    if (low > high) return Infinity
    if (collider === 'prism') {
      for (let s = -1; s < 2; s += 2) {
        const slope = (s * b.h) / b.w,
          rate = dy + slope * dx
        const gap = b.h + pad * 2 - y - x * slope
        if (rate > 0) high = Math.min(high, gap / rate)
        else if (rate < 0) low = Math.max(low, gap / rate)
        else if (gap < 0) return Infinity
      }
    }
  }
  return low <= high ? low : Infinity
}

export function clear(field: Bunker[], a: Point, b: Point, pad = 0) {
  for (const box of field) if (clip(box, a, b.x - a.x, b.y - a.y, b.z - a.z, pad) <= 1) return false
  return true
}

export function resolve(p: Pos, bunkers: Bunker[]) {
  // A later contact (e.g. a can beside a wall) can push us through an
  // earlier plane. Reproject in stable field order until the correction
  // settles. Bound the work even for contradictory obstacle sets.
  for (let pass = 0; pass < 12; pass++) {
    const { x, z } = p
    projectBody(p, bunkers)
    if (Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) < 1e-10) break
  }
}

function projectBody(p: Pos, bunkers: Bunker[]) {
  p.x = clamp(p.x, BODY - X, X - BODY)
  p.z = clamp(p.z, BODY - Z, Z - BODY)
  for (const b of bunkers) {
    const x = p.x - b.x,
      z = p.z - b.z
    if (Math.abs(x) >= b.w + BODY || Math.abs(z) >= b.d + BODY) continue
    if (COLLIDER[b.kind] === 'cylinder') {
      const len = Math.sqrt((x / (b.w + BODY)) ** 2 + (z / (b.d + BODY)) ** 2)
      if (len === 0) p.x = b.x + b.w + BODY
      else if (len < 1) {
        p.x = b.x + x / len
        p.z = b.z + z / len
      }
    } else {
      const ox = b.w + BODY - Math.abs(x),
        oz = b.d + BODY - Math.abs(z)
      if (ox < oz) p.x += Math.sign(x || 1) * ox
      else p.z += Math.sign(z || 1) * oz
    }
  }
}

export function lane(x: number, flip = false) {
  if (Math.abs(x) >= 10) return x < 0 !== flip ? 'Snake' : 'Dorito'
  return x < -3 ? 'Left post' : x < 3 ? 'Center' : 'Right post'
}

// A visibility graph of padded bunker corners. A route is a list of collision-free segments.
export class Navigation {
  layout: ReturnType<typeof makeLayout>
  nodes: Pos[] = []
  edges: { id: number; cost: number }[][] = []
  constructor(id: number, flip = false) {
    this.layout = makeLayout(id, flip)
    for (const b of this.layout.bunkers) {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const p = { x: b.x + sx * (b.w + 0.52), z: b.z + sz * (b.d + 0.52) }
          if (!this.visible(p, p)) continue
          const i = this.nodes.length
          this.edges.push([])
          this.nodes.forEach((n, j) => {
            if (this.visible(p, n)) {
              const cost = dist(n, p)
              this.edges[i].push({ id: j, cost })
              this.edges[j].push({ id: i, cost })
            }
          })
          this.nodes.push(p)
        }
    }
  }
  visible(a: Pos, b: Pos) {
    const base = { x: a.x, z: a.z, y: 0 }
    for (const box of this.layout.bunkers) {
      if (clip(box, base, b.x - a.x, 0, b.z - a.z, BODY - 0.001) <= 1) return false
    }
    return true
  }
  path(a: Pos, b: Pos): Pos[] {
    if (this.visible(a, b)) return [b]
    const n = this.nodes.length
    const cost: number[] = [],
      via: number[] = [],
      estimate: number[] = []
    for (const p of this.nodes) {
      cost.push(this.visible(a, p) ? dist(a, p) : Infinity)
      estimate.push(cost[cost.length - 1] + dist(p, b))
      via.push(-1)
    }
    for (;;) {
      let best = Infinity,
        i = -1
      for (let j = 0; j < n; j++)
        if (estimate[j] < best) {
          best = estimate[j]
          i = j
        }
      if (i < 0) return []
      if (this.visible(this.nodes[i], b)) {
        const chain = [b]
        while (i >= 0) {
          chain.unshift(this.nodes[i])
          i = via[i]
        }
        return chain
      }
      estimate[i] = Infinity
      for (const edge of this.edges[i]) {
        const g = cost[i] + edge.cost
        if (g < cost[edge.id]) {
          cost[edge.id] = g
          via[edge.id] = i
          estimate[edge.id] = g + dist(this.nodes[edge.id], b)
        }
      }
    }
  }
}
const cached = new Map<number, Navigation>()
export function navigation(id: number, flip = false) {
  const key = 2 * id + Number(flip)
  if (!cached.has(key)) cached.set(key, new Navigation(id, flip))
  return cached.get(key)!
}
