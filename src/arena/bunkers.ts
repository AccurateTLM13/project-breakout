import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bars, randomSource, vinylNormal, weatherVinyl } from './surfaces'
import { canvasMap, share } from './model'
import { fieldLivery, liveryGeometry, liveryPatches } from './fieldLivery'
import { isHazard, planLivery } from './fieldLiveryPlan'
import { canRadius, shellGeometry } from './bunkerShell'
import type { Bunker } from '../sim/field'

const accent = '#d3f91b'
const half = Math.PI / 2

export interface FieldBatch {
  geometry: T.BufferGeometry
  material: T.Material
  cast?: boolean
  receive?: boolean
}

let culvert: T.MeshStandardMaterial | undefined
/** Plain corrugated HDPE for culvert tubes: dark plastic with no tournament print. */
function tubeSkin() {
  if (culvert) return culvert
  const t = canvasMap(1024, 512, (c) => {
    c.fillStyle = '#272c2d'
    c.fillRect(0, 0, 1024, 512)
    const rand = randomSource(97)
    // Axial weathering streaks and grime.
    for (let i = 0; i < 3200; i++) {
      c.fillStyle = rand() > 0.5 ? '#333a3b44' : '#14181955'
      c.fillRect(rand() * 1024, rand() * 512, 3 + rand() * 30, 1)
    }
    for (let i = 0; i < 90; i++) {
      c.fillStyle = '#0d101122'
      c.fillRect(rand() * 1024, rand() * 512, 1, 8 + rand() * 60)
    }
    // Keep the corrugation visible on low settings without additional rings.
    for (let y = 0; y < 512; y += 64) {
      const shade = c.createLinearGradient(0, y, 0, y + 64)
      shade.addColorStop(0, '#ffffff22')
      shade.addColorStop(.3, '#ffffff08')
      shade.addColorStop(.5, '#03040eaa')
      shade.addColorStop(.8, '#ffffff00')
      shade.addColorStop(1, '#ffffff22')
      c.fillStyle = shade
      c.fillRect(0, y, 1024, 64)
    }
  })
  // Eight corrugations per tile. The normal bends along the cylinder axis.
  const ribs = canvasMap(8, 512, c => {
    for (let y = 0; y < 512; y++) {
      const slope = .65 * Math.sin(y * Math.PI / 32)
      c.fillStyle = 'rgb(128,' + Math.round(128 + 127 * slope) + ',' + Math.round(128 + 127 * Math.sqrt(1 - slope * slope)) + ')'
      c.fillRect(0, y, 8, 1)
    }
  })
  ribs.colorSpace = T.NoColorSpace
  ribs.wrapT = t.wrapT = T.RepeatWrapping
  culvert = share(new T.MeshStandardMaterial({
    map: share(t), normalMap: share(ribs), roughness: .55, metalness: .01,
  }))
  return culvert
}

const skinCache = new Map<string, T.MeshStandardMaterial>()
function skin(hazard: boolean, cylinder: boolean, id: number) {
  const pigment = id === 3 ? '#f69236' : id === 4 ? '#59d6ea' : id === 5 ? '#e1e9e2' : '#cede37'
  const key = `${pigment}|${hazard}|${cylinder}`
  const hit = skinCache.get(key)
  if (hit) return hit
  const base = hazard ? pigment : '#343f4b'
  const trim = hazard ? '#212d3a' : id < 3 ? '#c8e029' : pigment
  const paper = hazard ? '#17202a' : '#eef3ff'
  const mark = hazard ? '#17202a' : accent
  const texture = canvasMap(1024, 512, (c) => {
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 512)
    c.fillStyle = trim
    c.fillRect(0, 0, 1024, 74)
    c.fillRect(0, 445, 1024, 67)
    c.fillStyle = '#121720'
    c.fillRect(0, 0, 1024, 20)
    c.fillRect(0, 484, 1024, 28)
    const width = cylinder ? 512 : 1024
    for (let i = 0; i < 1024; i += width) {
      c.save()
      c.translate(i, 0)
      c.scale(width / 1024, 1)
      c.globalAlpha = .1
      bars(c, trim, 66, 68, 55, 382)
      bars(c, trim, 991, 68, 55, 382)
      c.globalAlpha = 1
      bars(c, base, 172, 0, 32, 73)
      bars(c, base, 837, 445, 32, 45)
      // A small recurring equipment mark. Identity lives on the livery plate,
      // not in a giant clone-stamped shell graphic.
      c.textAlign = 'center'
      c.fillStyle = mark
      c.font = 'italic 800 33px "Barlow Condensed", sans-serif'
      c.fillText('BREAKOUT', 512, 300, 330)
      c.fillStyle = paper
      c.font = 'bold 12px monospace'
      c.fillText('T O U R N A M E N T   /   S E R I E S', 512, 321, 360)
      c.textAlign = 'left'
      c.fillStyle = paper
      c.font = 'bold 15px monospace'
      c.fillText(cylinder ? 'PB-S/02  CYL' : 'PB-S/01  PRO', 68, 391)
      c.globalAlpha = .72
      c.fillStyle = trim
      c.fillRect(68, 369, 118, 2)
      for (let j = 0; j < 14; j++) c.fillRect(68 + j * 8, 400, 4, j % 3 ? 5 : 10)
      c.globalAlpha = 1
      c.restore()
    }
    for (const y of [72, 80, 438, 446]) {
      c.fillStyle = '#070914'
      c.fillRect(0, y, 1024, 5)
      c.fillStyle = '#ecf3ff'
      c.fillRect(0, y, 1024, 1.8)
    }
    for (const y of [27, 98, 420, 466])
      for (let x = 0; x < 1024; x += 8) {
        c.fillStyle = '#0a0c0f66'
        c.fillRect(x, y, 5, 1)
      }
    const rand = randomSource(781)
    for (let i = 0; i < 24000; i++) {
      c.fillStyle = i % 2 ? '#18171526' : '#e5edff17'
      c.fillRect(rand() * 1024, rand() * 512, 2, 1)
    }
    weatherVinyl(c, (hazard ? 131 : 637) + Number(cylinder))
    const shade = c.createLinearGradient(0, 0, 0, 512)
    shade.addColorStop(0, '#fafaff0d')
    shade.addColorStop(0.2, '#ffffff00')
    shade.addColorStop(0.68, '#07091a11')
    shade.addColorStop(1, '#03040e88')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 512)
  })
  const material = share(new T.MeshStandardMaterial({
    map: share(texture), normalMap: vinylNormal(), roughness: .36, metalness: .035,
  }))
  skinCache.set(key, material)
  return material
}

// A welded rail that follows the actual footprint rather than a floating box.
function roundedRect(w: number, d: number, r: number, segments = 2) {
  const points: [number, number][] = []
  const corner = (cx: number, cz: number, a0: number, a1: number) => {
    for (let i = 0; i <= segments; i++) {
      const a = a0 + (a1 - a0) * i / segments
      points.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r])
    }
  }
  corner(w - r, -d + r, -half, 0)
  points.push([w, d - r])
  corner(w - r, d - r, 0, half)
  points.push([-w + r, d])
  corner(-w + r, d - r, half, Math.PI)
  points.push([-w, -d + r])
  corner(-w + r, -d + r, Math.PI, Math.PI * 1.5)
  points.push([w - r, -d])
  return points
}

function band(points: [number, number][], y0: number, y1: number) {
  const pos: number[] = [], uv: number[] = [], index: number[] = []
  points.forEach(([x, z], i) => {
    pos.push(x, y0, z, x, y1, z)
    uv.push(i / points.length, 0, i / points.length, 1)
    if (i) {
      const a = 2 * i - 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function rails(b: Bunker) {
  const accentParts: T.BufferGeometry[] = [], darkParts: T.BufferGeometry[] = []
  if (b.kind === 'tube') return { accentParts, darkParts }
  const push = (target: T.BufferGeometry[], g: T.BufferGeometry) => target.push(g.translate(b.x, 0, b.z))
  if (b.kind === 'can') {
    const ellipse = (rw: number, rd: number): [number, number][] => {
      const p: [number, number][] = []
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2
        p.push([rw * Math.sin(a), rd * Math.cos(a)])
      }
      return p
    }
    const belt = (lo: number, hi: number) => {
      // The lathe narrows above the waist; follow its widest radius in the band.
      const r = Math.max(canRadius(lo / b.h), canRadius(hi / b.h))
      return ellipse(b.w * r + .006, b.d * r + .006)
    }
    push(accentParts, band(belt(.78, .828), b.h * .78, b.h * .828))
    push(darkParts, band(belt(.05, .1), .05, .1))
  } else if (b.kind === 'dorito') {
    // The base edge spans the shape outline, not the collision box.
    const base = roundedRect(b.w - .254, b.d - .204, .03)
    push(darkParts, band(base, .012, .072))
    const ridge = new T.CylinderGeometry(.034, .034, b.d * 2 - .1, 8)
    ridge.rotateX(half)
    ridge.translate(0, b.h - .235, 0)
    push(accentParts, ridge)
  } else {
    // Below the crown bevel the cross-section is a full rounded rectangle, so a
    // belt there wraps the shell instead of floating over the fall-away.
    const bevel = Math.min(.32, b.h * .245)
    const shoulder = b.h - bevel
    push(accentParts, band(roundedRect(b.w + .006, b.d + .006, bevel), shoulder - .09, shoulder - .04))
    push(darkParts, band(roundedRect(b.w + .008, b.d + .008, bevel), .05, .1))
  }
  return { accentParts, darkParts }
}

const railCache = new Map<string, T.MeshStandardMaterial>()
function railMaterial(color: string, rough: number) {
  const key = color + rough
  const hit = railCache.get(key)
  if (hit) return hit
  const material = share(new T.MeshStandardMaterial({ color, roughness: rough, metalness: .08 }))
  railCache.set(key, material)
  return material
}

/** Shells, one per-bunker print batch, and two rail batches. */
const batchCache = new WeakMap<Bunker[], Map<number, FieldBatch[]>>()
export function fieldBatches(field: Bunker[], id: number): FieldBatch[] {
  let editions = batchCache.get(field)
  if (!editions) batchCache.set(field, (editions = new Map()))
  const hit = editions.get(id)
  if (hit) return hit
  const batches: T.BufferGeometry[][] = [[], [], [], [], []]
  for (const b of field) {
    const hazard = isHazard(b)
    batches[b.kind === 'tube' ? 4 : (hazard ? 2 : 0) + (b.kind === 'can' ? 1 : 0)].push(shellGeometry(b))
  }
  const out: FieldBatch[] = []
  batches.forEach((geos, i) => {
    if (!geos.length) return
    out.push({
      geometry: share(mergeGeometries(geos)!),
      material: i === 4 ? tubeSkin() : skin(i >= 2, !!(i % 2), id),
      cast: true, receive: true,
    })
  })
  const livery = fieldLivery(field, id)
  out.push({
    geometry: share(liveryGeometry(field, livery.plan)),
    material: livery.material, receive: true,
  })
  const accentParts: T.BufferGeometry[] = [], darkParts: T.BufferGeometry[] = []
  for (const b of field) {
    const r = rails(b)
    accentParts.push(...r.accentParts)
    darkParts.push(...r.darkParts)
  }
  if (accentParts.length) out.push({
    geometry: share(mergeGeometries(accentParts)!),
    material: railMaterial(accent, .46), cast: true, receive: true,
  })
  if (darkParts.length) out.push({
    geometry: share(mergeGeometries(darkParts)!),
    material: railMaterial('#10141c', .64), cast: true, receive: true,
  })
  editions.set(id, out)
  return out
}

/** One named bunker for the art review sheet, using its real field livery cell. */
export function bunkerModel(b: Bunker, field: Bunker[], id = 0) {
  const group = new T.Group()
  const plan = planLivery(field, id)
  const cell = plan.byKey.get(b.key)
  if (!cell) throw Error('Missing livery cell for ' + b.key)
  const livery = fieldLivery(field, id)
  const add = (geometry: T.BufferGeometry, material: T.Material, cast = false) => {
    const mesh = new T.Mesh(share(geometry), share(material))
    if (cast) mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  add(shellGeometry(b), b.kind === 'tube' ? tubeSkin() : skin(isHazard(b), b.kind === 'can', id), true)
  add(liveryPatches(b, cell), livery.material)
  const r = rails(b)
  if (r.accentParts.length) add(mergeGeometries(r.accentParts)!, railMaterial(accent, .46), true)
  if (r.darkParts.length) add(mergeGeometries(r.darkParts)!, railMaterial('#10141c', .64), true)
  return group
}
