import * as T from 'three'
import type { Builder } from './model'
import { turned } from './sculpt'

// Low-poly machined hardware for paintball markers. Lathe/cylinder Y axes are
// turned into the requested marker axis: -Z rotation sends +Y to +X, and
// +X rotation sends +Y to +Z.
const tau = Math.PI * 2
const half = Math.PI / 2

function axisTurn(axis: 'x' | 'y' | 'z'): [number, number, number] {
  return axis === 'x' ? [0, 0, -half] : axis === 'z' ? [half, 0, 0] : [0, 0, 0]
}

// Vertical knurled collar. About 96 tris for the core plus 12 per rib.
export function knurledRing(
  b: Builder, color: string, x: number, y: number, z: number,
  radius: number, height: number, count = 18, ribColor = '#0b0d12',
) {
  b.tube(color, x, y, z, radius, height, 0, 0, radius, 24)
  const depth = .7
  const centre = radius + .35 - depth / 2 // outer rib face sits .35 proud
  const width = Math.max(.3, (tau * radius / count) * .38)
  for (let i = 0; i < count; i++) {
    const a = (i / count) * tau
    // Local Z is radial after the Y rotation; local X is tangential.
    b.box(i % 2 ? ribColor : color,
      x + Math.sin(a) * centre, y, z + Math.cos(a) * centre,
      width, height, depth, 0, 0, a, 0)
  }
}

// Side-facing Torx screw: dark counterbore, tapered bright head (the taper is
// the bevelled rim), and six dark spokes over a dark centre. About 204 tris.
export function torx(
  b: Builder, x: number, y: number, z: number, radius: number,
  side: 1 | -1 = 1, color = '#c9d0d8', recess = '#05070b',
) {
  const rx = side * half // cylinder top (+Y) faces outward along side * Z
  b.tube(recess, x, y, z + side * .18, radius * 1.22, .6, rx, 0, radius * 1.22, 12)
  b.tube(color, x, y, z + side * .55, radius * .88, .85, rx, 0, radius * 1.02, 18)
  const faceZ = z + side * .975 // outer face of the metal head
  const spoke = radius * .62
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    b.box(recess,
      x + Math.cos(a) * spoke / 2, y + Math.sin(a) * spoke / 2, faceZ,
      spoke, radius * .22, .16, 0, 0, 0, a)
  }
  b.add(new T.CircleGeometry(radius * .32, 12), recess,
    x, y, faceZ + side * .09, 0, side < 0 ? Math.PI : 0, 0)
}

// Macroline fitting pointing outward along `axis`. The six-sided lathe is the
// dark wrench nut; the round lathe is collar, shoulder, and tapered nipple
// ending at radius * .55 for the hose. About 240 tris.
export function macroFitting(
  b: Builder, x: number, y: number, z: number, radius: number, length: number,
  axis: 'x' | 'y' | 'z' = 'y', metal = '#c9d0d8', dark = '#12151c',
) {
  const [rx, ry, rz] = axisTurn(axis)
  b.add(turned([
    [-.04 * length, 0],
    [-.04 * length, radius * .98],
    [.03 * length, radius * 1.15],
    [.38 * length, radius * 1.15],
    [.45 * length, radius * .95],
  ], 6), dark, x, y, z, rx, ry, rz)
  b.add(turned([
    [.4 * length, 0],
    [.4 * length, radius * .9],
    [.48 * length, radius * .98],
    [.62 * length, radius * .98],
    [.7 * length, radius * .6],
    [length, radius * .55],
    [length, 0],
  ], 16), metal, x, y, z, rx, ry, rz)
}

// Short hex/wrench-flat collar centred on (x, y, z) along `axis`.
export function hexFlat(
  b: Builder, color: string, x: number, y: number, z: number,
  radius: number, length: number, axis: 'x' | 'y' | 'z' = 'x', segments = 6,
) {
  const [rx, , rz] = axisTurn(axis)
  b.tube(color, x, y, z, radius, length, rx, rz, radius, segments)
}
