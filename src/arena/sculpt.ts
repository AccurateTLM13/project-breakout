import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Builder } from './model'

// Shared art primitives. Work in a local XY elevation and transform once when batching.
const tau = Math.PI * 2
type Point = [number, number]
export type Profile = [number, number, number, number]
export type Surface = (u: number, v: number) => [number, number, number]

export function grid(cols: number, rows: number, point: Surface, wrap = false) {
  const pos = [], uv = [], indices = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows
      pos.push(...point(u, v))
      uv.push(u, v)
      if (i && j) {
        const d = j * (cols + 1) + i, a = d - cols - 2
        indices.push(a, a + 1, d, a, d, d - 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  if (wrap) {
    const n = g.attributes.normal, first = new T.Vector3(), last = new T.Vector3()
    for (let i = 0; i <= cols; i++) {
      const k = rows * (cols + 1) + i
      first.fromBufferAttribute(n, i).add(last.fromBufferAttribute(n, k)).normalize()
      n.setXYZ(i, first.x, first.y, first.z)
      n.setXYZ(k, first.x, first.y, first.z)
    }
  }
  return g
}

// Each row of the profile is a station along the silhouette, bottom, top, half-width.
export function loft(stations: Profile[], power = 1, segments = 28) {
  const curve = (t: number) => Math.sign(t) * Math.abs(t) ** power
  return grid(stations.length - 1, segments, (u, v) => {
    const [x, bottom, top, w] = stations[Math.round(u * (stations.length - 1))]
    return [x, (bottom + top + (top - bottom) * curve(Math.sin(v * tau))) / 2, w * curve(Math.cos(v * tau))]
  }, true)
}

export function turned(profile: Point[], segments = 16) {
  return new T.LatheGeometry(profile.map(([y, r]) => new T.Vector2(r, y)), segments)
}

export function plate(b: Builder, color: string, depth: number, bevel: number, path: number[][], z = 0, crease = 0) {
  const s = new T.Shape()
  s.moveTo(path[0][0], path[0][1])
  for (const [x, y, a, c, u, v] of path.slice(1)) {
    if (u !== undefined) s.bezierCurveTo(x, y, a, c, u, v)
    else if (a !== undefined) s.quadraticCurveTo(x, y, a, c)
    else s.lineTo(x, y)
  }
  s.closePath()
  let g: T.BufferGeometry = new T.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: bevel < .7 ? 8 : 5,
  })
  // The extrusion is non-indexed, so its default normals are flat per face.
  // A crease pass keeps hard corners but smooths bevels and curved contours.
  if (crease) g = toCreasedNormals(g, crease)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 80, uv.getY(i) / 80)
  b.add(g, color, 0, 0, z - depth / 2)
}

export function cord(b: Builder, color: string, r: number, points: number[][], segments = 18) {
  const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)))
  b.add(new T.TubeGeometry(path, segments, r, r < 2 ? 5 : 8), color, 0, 0, 0)
}
