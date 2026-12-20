import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Bunker } from '../sim/field'

const half = Math.PI / 2

// Shared by the welded rails so a belt can follow the real lathe radius.
export const CAN_RINGS = [
  [0.001, 0], [0.8, 0], [0.945, 0.025], [0.99, 0.065], [0.995, 0.14],
  [0.987, 0.153], [0.997, 0.16], [1, 0.5], [0.997, 0.84], [0.987, 0.85],
  [0.995, 0.86], [0.987, 0.921], [0.952, 0.96], [0.872, 0.984], [0.72, 0.996],
  [0.001, 1],
] as const

export function canRadius(fraction: number) {
  for (let i = 1; i < CAN_RINGS.length; i++) {
    const [r0, y0] = CAN_RINGS[i - 1], [r1, y1] = CAN_RINGS[i]
    if (fraction <= y1) return r0 + (r1 - r0) * (fraction - y0) / Math.max(1e-6, y1 - y0)
  }
  return 0
}

/** A lying corrugated culvert. Stacks are whole pipes; author h as stacks * diameter. */
function tubeBody(b: Bunker) {
  const alongX = b.w >= b.d,
    r = Math.min(b.w, b.d),
    len = 2 * Math.max(b.w, b.d)
  const stacks = Math.max(1, Math.round(b.h / (2 * r)))
  const parts: T.BufferGeometry[] = []
  for (let s = 0; s < stacks; s++) {
    const g = new T.CylinderGeometry(r, r, len, 16)
    // Tile the ribs along the barrel, keeping both end caps flat.
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(g.attributes.normal.getY(i)) < .5
      uv.setY(i, side ? uv.getY(i) * Math.round(len / .275) / 8 : 0)
    }
    if (alongX) g.rotateZ(Math.PI / 2)
    else g.rotateX(Math.PI / 2)
    g.translate(0, r + s * 2 * r, 0)
    parts.push(g)
  }
  return mergeGeometries(parts)!.toNonIndexed().translate(b.x, 0, b.z)
}

/** One welded shell in world coordinates. Collision stays in sim/field. */
export function shellGeometry(b: Bunker) {
  const { w, d, h, kind } = b
  if (kind === 'tube') return tubeBody(b)
  let g: T.BufferGeometry
  if (kind === 'can') {
    g = new T.LatheGeometry(CAN_RINGS.map(([r, y]) => new T.Vector2(r * w, y * h)), 20)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) g.attributes.uv.setY(i, pos.getY(i) / h)
    g.rotateY(half)
    g.scale(1, 1, d / w)
  } else if (kind === 'dorito') {
    const s = new T.Shape()
    s.moveTo(-w + 0.26, 0.18)
    s.lineTo(-0.1, h - 0.34)
    s.quadraticCurveTo(0, h - 0.15, 0.1, h - 0.34)
    s.lineTo(w - 0.26, 0.18)
    s.closePath()
    g = new T.ExtrudeGeometry(s, {
      depth: 2 * d - 0.42, bevelThickness: 0.21, bevelSize: 0.17,
      bevelSegments: 4, curveSegments: 4,
    })
    g.translate(0, 0, -d + 0.21)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      g.attributes.uv.setXY(i, 0.5 + (Math.sign(z) * x) / (2 * w), y / h + 0.05)
    }
  } else {
    g = new RoundedBoxGeometry(w * 2, h, d * 2, 2, Math.min(0.32, h * 0.245))
    g.translate(0, h / 2, 0)
    const uv = g.attributes.uv
    for (let i = uv.count / 3; i < uv.count * 2 / 3; i++)
      uv.setXY(i, .23 + .15 * uv.getX(i), .31 + .44 * uv.getY(i))
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i), y = pos.getY(i), x = pos.getX(i)
      const wave = Math.sin((y / h) * Math.PI) * 0.04
      const crown = 1 - 0.016 * T.MathUtils.smoothstep(y / h, .86, 1)
      const skirt = 1 + 0.012 * (1 - T.MathUtils.smoothstep(y / h, 0, .12))
      pos.setXYZ(i, x * (0.974 + wave) * crown * skirt, y, z * (0.971 + wave) * crown * skirt)
    }
  }
  // Very small irregularities catch sunlight along the welded edges.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const ripple = 1 + 0.007 * Math.sin(x * 19 + y * 6 + z * 2) * Math.cos(z * 13 + y * 2)
    p.setXYZ(i, x * ripple, y, z * ripple)
  }
  g.translate(b.x, 0, b.z)
  return g.index ? g.toNonIndexed() : g
}
