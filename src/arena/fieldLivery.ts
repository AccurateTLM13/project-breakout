import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasMap, share } from './model'
import { grid } from './sculpt'
import { ATLAS, planLivery, plateFor, type LiveryCell, type LiveryPlan } from './fieldLiveryPlan'
import type { Bunker } from '../sim/field'

const accent = '#d3f91b', ink = '#10141c', paper = '#f3f6ec'
const muted = 'rgba(243,246,236,.62)'
const family = '"Barlow Condensed", "Arial Narrow", sans-serif'
const tau = Math.PI * 2

function glyph(c: CanvasRenderingContext2D, kind: Bunker['kind'], x: number, y: number, size: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  c.fillStyle = color
  c.strokeStyle = color
  c.lineWidth = 9
  c.lineJoin = 'round'
  if (kind === 'can') {
    c.beginPath()
    c.arc(50, 50, 39, 0, tau)
    c.stroke()
    c.beginPath()
    c.arc(50, 50, 17, 0, tau)
    c.fill()
  } else if (kind === 'tube') {
    c.strokeRect(9, 26, 82, 48)
    for (const x of [29, 50, 71]) c.fillRect(x - 4, 27, 8, 46)
  } else if (kind === 'brick') {
    for (let row = 0; row < 3; row++) {
      const offset = row % 2 ? 13 : 0
      c.fillRect(8 + offset, 16 + row * 25, 51 - offset * .5, 17)
      c.fillRect(66 + offset * .3, 16 + row * 25, 26 - offset * .3, 17)
    }
  } else if (kind === 'tower') {
    c.beginPath()
    c.moveTo(50, 8)
    c.lineTo(92, 40)
    c.lineTo(76, 40)
    c.lineTo(50, 22)
    c.lineTo(24, 40)
    c.lineTo(8, 40)
    c.closePath()
    c.fill()
    c.beginPath()
    c.moveTo(50, 38)
    c.lineTo(92, 70)
    c.lineTo(76, 70)
    c.lineTo(50, 52)
    c.lineTo(24, 70)
    c.lineTo(8, 70)
    c.closePath()
    c.fill()
    c.fillRect(20, 84, 60, 10)
  } else if (kind === 'dorito') {
    c.beginPath()
    c.moveTo(50, 8)
    c.lineTo(95, 89)
    c.lineTo(64, 89)
    c.lineTo(50, 62)
    c.lineTo(36, 89)
    c.lineTo(5, 89)
    c.closePath()
    c.fill()
  } else {
    c.beginPath()
    c.roundRect(6, 37, 88, 26, 13)
    c.fill()
    for (const x of [28, 50, 72]) c.fillRect(x, 43, 6, 14)
  }
  c.restore()
}

function fit(c: CanvasRenderingContext2D, text: string, maxWidth: number, start: number, style: string) {
  let size = start
  for (;;) {
    c.font = `${style} ${size}px ${family}`
    if (c.measureText(text).width <= maxWidth || size <= 11) break
    size -= 1
  }
  return size
}

// One 512 x 128 cell. The plate is deliberately asymmetric: the lane glyph
// carries at 20 m, the name at 8 m, the code and wear at arm's length.
function drawCell(c: CanvasRenderingContext2D, cell: LiveryCell) {
  const hazard = cell.finish === 'hazard'
  c.save()
  c.translate(cell.column * ATLAS.cellWidth, cell.row * ATLAS.cellHeight)

  c.beginPath()
  c.roundRect(4, 4, 504, 120, 11)
  c.fillStyle = hazard ? ink : 'rgba(8,11,17,.58)'
  c.fill()
  c.strokeStyle = hazard ? accent : 'rgba(211,249,27,.52)'
  c.lineWidth = hazard ? 3 : 2
  c.stroke()

  c.fillStyle = accent
  c.beginPath()
  c.roundRect(16, 16, 76, 96, 8)
  c.fill()
  glyph(c, cell.kind, 28, 28, 52, ink)

  c.textBaseline = 'middle'
  c.textAlign = 'left'
  fit(c, cell.primary, 326, 60, 'italic 800')
  c.fillStyle = paper
  c.fillText(cell.primary, 108, 53, 326)

  c.fillStyle = accent
  c.letterSpacing = '2px'
  fit(c, cell.detail, 326, 18, '700')
  c.fillText(cell.detail, 110, 83, 326)

  c.letterSpacing = '0px'
  c.textAlign = 'right'
  c.fillStyle = accent
  c.font = `italic 800 30px ${family}`
  c.fillText(cell.unit, 498, 37)
  c.fillStyle = muted
  c.font = `700 12px ${family}`
  c.fillText(cell.series, 498, 62)
  c.fillStyle = 'rgba(243,246,236,.5)'
  c.font = `700 10px ${family}`
  c.letterSpacing = '1.4px'
  c.fillText(cell.kind.toUpperCase(), 498, 88)
  c.letterSpacing = '0px'

  c.fillStyle = accent
  c.fillRect(452, 24, 2, 66)

  for (let i = 0; i < 7; i++) {
    c.fillStyle = i % 3 ? 'rgba(243,246,236,.32)' : accent
    c.fillRect(110 + i * 14, 108, i % 3 ? 5 : 8, 3)
  }

  // Deterministic wear erodes the print without touching the vinyl beneath.
  let seed = cell.wear
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 26; i++) {
    const x = 8 + rand() * 496, y = 8 + rand() * 112
    c.globalAlpha = .06 + rand() * .2
    c.strokeStyle = '#000'
    c.lineWidth = .5 + rand() * 1.7
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 7 + rand() ** 2 * 42, y + (rand() - .5) * 13)
    c.stroke()
  }
  for (let i = 0; i < 34; i++) {
    c.globalAlpha = .08 + rand() * .3
    c.fillStyle = '#000'
    c.beginPath()
    c.arc(8 + rand() * 496, 8 + rand() * 112, .4 + rand() ** 3 * 2.6, 0, tau)
    c.fill()
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.restore()
}

export interface FieldLivery {
  plan: LiveryPlan
  material: T.MeshStandardMaterial
  texture: T.CanvasTexture
  hashes: Map<string, string>
}

const cache = new Map<string, FieldLivery>()

function cellHash(data: Uint8ClampedArray) {
  let hash = 2166136261
  for (let i = 0; i < data.length; i += 16) {
    hash = Math.imul(hash ^ data[i], 16777619)
    hash = Math.imul(hash ^ data[i + 1], 16777619)
    hash = Math.imul(hash ^ data[i + 2], 16777619)
    hash = Math.imul(hash ^ data[i + 3], 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function fieldLivery(field: Bunker[], id = 0): FieldLivery {
  const plan = planLivery(field, id)
  const key = plan.id + '|' + plan.signature
  const hit = cache.get(key)
  if (hit) return hit
  let canvas: HTMLCanvasElement | undefined
  const texture = canvasMap(ATLAS.width, ATLAS.height, c => {
    canvas = c.canvas
    c.clearRect(0, 0, ATLAS.width, ATLAS.height)
    for (const cell of plan.cells) drawCell(c, cell)
  })
  texture.anisotropy = 8
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  share(texture)
  const material = share(new T.MeshStandardMaterial({
    map: texture, alphaTest: .38, metalness: .05, roughness: .57, envMapIntensity: .86,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }))
  const hashes = new Map<string, string>()
  const context = canvas!.getContext('2d')!
  for (const cell of plan.cells) {
    const data = context.getImageData(
      cell.column * ATLAS.cellWidth, cell.row * ATLAS.cellHeight,
      ATLAS.cellWidth, ATLAS.cellHeight,
    ).data
    hashes.set(cell.key, cellHash(data))
  }
  const built = { plan, material, texture, hashes }
  cache.set(key, built)
  return built
}

function patch(b: Bunker, cell: LiveryCell, sign: number) {
  const place = plateFor(b)
  // The decal is a flat print: a coarse grid is enough and keeps the field
  // inside the 120k triangle budget. Dorito caps are flat, so six columns read.
  const g = grid(b.kind === 'can' ? 10 : 6, 2, (u, v) => {
    const y = place.centerY + (v - .5) * place.halfHeight * 2
    const x = b.x + sign * (u - .5) * place.halfWidth * 2
    if (b.kind === 'can') {
      const theta = (sign > 0 ? 0 : Math.PI) + (u - .5) * place.arc
      return [b.x + (b.w + .007) * Math.sin(theta), y, b.z + (b.d + .007) * Math.cos(theta)]
    }
    if (b.kind === 'dorito') {
      // The triangular end caps face the lane, so the plate reads on approach.
      return [x, y, b.z + sign * (b.d + .012)]
    }
    if (b.kind === 'tube') {
      // Seat the nameplate on the outer ribs of the upper pipe.
      if (place.face === 'z') return [x, y, b.z + sign * (b.d + .005)]
      return [b.x + sign * (b.w + .005), y, b.z - sign * (u - .5) * place.halfWidth * 2]
    }
    const wave = Math.sin(Math.min(1, Math.max(0, y / b.h)) * Math.PI) * .04
    if (place.face === 'z') {
      const z0 = b.d * (.971 + wave)
      const ripple = 1 + .007 * Math.sin(x * 19 + y * 6 + z0 * 2) * Math.cos(z0 * 13 + y * 2)
      return [x, y, b.z + sign * (z0 * ripple + .008)]
    }
    const z = b.z - sign * (u - .5) * place.halfWidth * 2
    const x0 = b.w * (.974 + wave)
    const ripple = 1 + .007 * Math.sin(x0 * 19 + y * 6 + z * 2) * Math.cos(x0 * 13 + y * 2)
    return [b.x + sign * (x0 * ripple + .008), y, z]
  })
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, cell.u0 + uv.getX(i) * (cell.u1 - cell.u0), cell.v0 + uv.getY(i) * (cell.v1 - cell.v0))
  return g
}

/** Both field-facing sides of one bunker, merged into a single livery geometry. */
export function liveryPatches(b: Bunker, cell: LiveryCell) {
  const geometry = mergeGeometries([patch(b, cell, 1), patch(b, cell, -1)], false)!
  geometry.userData.livery = { key: b.key, cell: cell.key, name: b.name, kind: b.kind }
  return geometry
}

export function liveryGeometry(field: Bunker[], plan: LiveryPlan) {
  const pieces = field.map(b => {
    const cell = plan.byKey.get(b.key)
    if (!cell) throw Error('Missing livery cell for ' + b.key)
    return liveryPatches(b, cell)
  })
  const geometry = mergeGeometries(pieces, false)!
  geometry.userData.liveryCount = pieces.length
  return geometry
}
