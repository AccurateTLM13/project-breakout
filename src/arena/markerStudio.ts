import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder, share } from './model'
import { grid, turned, type Surface } from './sculpt'
import { equipment } from './surfaces'

const black = '#10131c', onyx = '#1c202b', silver = '#d4d0c6'
const half = Math.PI / 2, sides = [-1, 1]

export function stud(b: Builder, x: number, y: number, z: number, r: number, metal = silver) {
  for (const sign of sides) {
    b.tube(black, x, y, z * sign, r * 1.14, .8, half, 0, r * 1.14, 12)
      .tube(metal, x, y, (z + .57) * sign, r * .9, .85, half * sign, 0, r, 12)
      .add(new T.CircleGeometry(r * .4, 6), black, x, y, (z + 1.06) * sign, 0, sign < 0 ? Math.PI : 0)
  }
}

export function tank(b: Builder, soft: Builder, band = '#205b98', rim = '#40718b') {
  b.add(turned([[-28, 15], [-9, 15], [-8, 17], [11, 17], [12, 15], [25, 15],
    [26, 12], [32, 12]]), silver, 0, -169, 0, 0, 0, -half)
    .tube(band, 2, -169, 0, 17.4, 16, 0, half, 17.4, 24)
    .tube(rim, -13, -169, 0, 17, 13, 0, half, 17, 8)
    .tube(silver, -10, -148, 0, 6, 13)
    .tube(onyx, -10, -140, 0, 15, 6, 0, 0, 14, 28)
    .tube(silver, -10, -137, 0, 15.5, 2.5, 0, 0, 15.5, 28)
    .tube('#ededdf', -10, -135.5, 0, 13.5, 1.3, 0, 0, 13.5, 28)
    .box(black, -8, -134.75, 2, 1.2, .4, 12, 0, 0, .73)
  for (let i = 0; i <= 14; i++) {
    const a = (i - 7) * .31
    b.box(i < 4 ? '#c64428' : black, -10 + 11 * Math.sin(a), -134.68, 11 * Math.cos(a), .78, .35, 2.45, 0, 0, a)
  }
  soft.add(turned([[-208, 0], [-207, 15], [-203, 28], [-196, 40], [-187, 49], [-174, 54],
    [-152, 56], [-90, 56], [-69, 55.7], [-52, 53], [-36, 48], [-28, 41],
    [-24, 32], [-21, 27], [-18, 26], [-18, 0]], 28), '#24232b', 0, -169, 0, 0, 0, -half)
  for (const x of [-171, -133, -91, -55]) {
    const r = x === -55 ? 54 : x === -171 ? 55 : 56.3
    soft.add(turned([[-3, r - 1], [-2, r + .6], [2, r + .6], [3, r - 1]], 28), '#101116', x, -169, 0, 0, 0, -half)
  }
}

// Artwork coordinates are fractions of a 1024-square canvas. Both faces
// read left to right, including after the view rig switches hands.
export function printSheet() {
  const pieces: T.BufferGeometry[] = []
  function patch(x: number, y: number, w: number, h: number, f: Surface, cols = 1, rows = 1) {
    for (const s of sides) {
      const g = grid(cols, rows, (u, v) => {
        const [a, b, c] = f(s < 0 ? 1 - u : u, v)
        return [a, b, c * s]
      })
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, (x + w * uv.getX(i)) / 1024, 1 - (y + h * (1 - uv.getY(i))) / 1024)
      pieces.push(g)
    }
  }
  return { patch, bake: () => mergeGeometries(pieces) }
}

export function hopperScale(index: number) {
  return [1, 1.08, .87][index]
}

export function rigSpace(g: T.BufferGeometry) {
  // All recipes share the same glove anchor in the game's -Z forward basis.
  const unit = .0016
  return g.translate(-119, 0, 0).rotateY(half).scale(unit, unit, unit)
}

export function batch(model: T.Group, name: string, g: T.BufferGeometry, material: T.Material) {
  const mesh = new T.Mesh(share(rigSpace(g)), share(material))
  mesh.name = name
  model.add(mesh)
}

let finishes: ReturnType<typeof makeFinishes> | undefined
function makeFinishes() {
  const anodized = equipment('shell')
  anodized.metalness = .59
  anodized.roughness = .36
  anodized.normalScale.setScalar(.3)
  anodized.map = null
  anodized.roughnessMap = null
  const rubber = equipment('cloth')
  rubber.normalScale.setScalar(.36)
  rubber.roughnessMap = null
  const smoke = new T.MeshStandardMaterial({
    vertexColors: true, metalness: .28, roughness: .245, envMapIntensity: .78,
  })
  return { anodized, rubber, smoke }
}

export function markerFinishes() {
  return finishes ??= makeFinishes()
}
