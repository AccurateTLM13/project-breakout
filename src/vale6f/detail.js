import { distant } from './finishes.js'
import * as T from 'three'
import distanceUrl from './distance.vpk?url'
import { fetchPacked, undeltaU16, unshuffle } from './codec.js'

let body, distanceReady
export function prepareDistance() {
  if (!distanceReady) {
    distanceReady = fetchPacked(distanceUrl).then(({ meta, bin }) => {
      const dv = meta.verts, dk = meta.idx
      let off = 0
      const u16Soa = (count) => {
        const out = new Float32Array(dv * count)
        for (let c = 0; c < count; c++) {
          const raw = undeltaU16(unshuffle(bin, off, dv * 2, 2))
          off += dv * 2
          const lo = count === 3 ? meta.pMin[c] : meta.uMin[c]
          const span = (count === 3 ? meta.pMax[c] : meta.uMax[c]) - lo
          for (let i = 0; i < dv; i++) out[i * count + c] = lo + (raw[i] / 65535) * span
        }
        return out
      }
      const i8Soa = (count) => {
        const out = new Float32Array(dv * count)
        for (let c = 0; c < count; c++) {
          for (let i = 0; i < dv; i++) {
            const v = bin[off + i]
            out[i * count + c] = (v > 127 ? v - 256 : v) / 127
          }
          off += dv
        }
        return out
      }
      const u8Soa = (count, scale) => {
        const out = new Float32Array(dv * count)
        for (let c = 0; c < count; c++) {
          for (let i = 0; i < dv; i++) out[i * count + c] = bin[off + i] / scale
          off += dv
        }
        return out
      }
      const pos = u16Soa(3)
      const norm = i8Soa(3)
      const col = u8Soa(3, 255)
      const uv = u16Soa(2)
      const jnt = u8Soa(4, 1)
      const wgt = u8Soa(4, 255)
      const idx = undeltaU16(unshuffle(bin, off, dk * 2, 2))
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(pos, 3))
      g.setAttribute('normal', new T.BufferAttribute(norm, 3))
      g.setAttribute('color', new T.BufferAttribute(col, 3))
      g.setAttribute('uv', new T.BufferAttribute(uv, 2))
      g.setAttribute('skinIndex', new T.BufferAttribute(jnt, 4))
      g.setAttribute('skinWeight', new T.BufferAttribute(wgt, 4))
      g.setIndex(new T.BufferAttribute(idx, 1))
      g.userData.shared = true
      body = g
    }).catch((err) => {
      distanceReady = null
      throw err
    })
  }
  return distanceReady
}

const panels = ['Transfer', 'Raglan', 'Ripstop'],
  flips = new WeakMap(),
  reversedImages = new WeakMap()
function sheet(pieces, left, atlas) {
  if (!atlas[left]) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const c = canvas.getContext('2d')
    c.scale(0.5, 0.5)
    c.fillStyle = 'white'
    c.fillRect(0, 0, 1024, 1024)
    for (const { mat } of pieces) {
      const t = panels.indexOf(mat.name)
      c.drawImage(
        (left ? reverse(mat) : mat).map.image,
        (t % 2) * 512 + 2.56,
        (t >> 1) * 512 + 2.56,
        506.88,
        506.88,
      )
    }
    const map = (atlas[left] = new T.CanvasTexture(canvas))
    map.flipY = false
    map.colorSpace = T.SRGBColorSpace
  }
  return atlas[left]
}
// Each half of the atlas is a separate pattern piece. Keep panel seams fixed.
function reverse(mat) {
  if (!flips.has(mat)) {
    const m = mat.clone()
    m.userData = { ...m.userData, shared: false }
    flips.set(mat, m)
    if (reversedImages.has(mat.map)) {
      m.map = reversedImages.get(mat.map)
      return m
    }
    const img = m.map.image,
      canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const c = canvas.getContext('2d'),
      w = img.width / 2,
      h = img.height
    c.scale(-1, 1)
    for (let i = 0; i < 2; i++) c.drawImage(img, i * w, 0, w, h, -(i + 1) * w, 0, w, h)
    m.map = new T.CanvasTexture(canvas)
    m.map.flipY = mat.map.flipY
    m.map.colorSpace = mat.map.colorSpace
    reversedImages.set(mat.map, m.map)
  }
  return flips.get(mat)
}

export function detail(object, i, style) {
  const uniform = object.getObjectByName('Uniform')
  const full = uniform.children.find((m) => m.isSkinnedMesh)
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    color: 0xffffff,
    side: T.DoubleSide,
  })
  const farGeo = distant(body, style)
  if (farGeo !== body) farGeo.userData = { ...farGeo.userData, shared: false }
  const proxy = new T.SkinnedMesh(farGeo, material)
  proxy.bind(full.skeleton, full.bindMatrix)
  // Include the extended boots and marker in a conservative skinned bound.
  const bounds = new T.Sphere(new T.Vector3(0, 0.9, 0), 2.45)
  for (const mesh of [proxy, ...uniform.children]) {
    mesh.boundingSphere = bounds
    mesh.frustumCulled = true
  }
  proxy.castShadow = true
  proxy.receiveShadow = true
  uniform.parent.add(proxy)

  // Each athlete needs an independent atlas for both marker hands.
  const atlas = []
  const pieces = uniform.children
    .filter((o) => panels.includes(o.material.name))
    .map((o) => ({ o, mat: o.material }))
  let detailed = false,
    closeKit = false,
    tier = -1
  const center = new T.Vector3()
  // Returns 0 (far body + proxy kit), 1 (near body + proxy kit), 2 (near body + full kit).
  return (cam, legacy) => {
    center.copy(object.position)
    center.y += 0.9
    const d2 = center.distanceToSquared(cam.position)
    const reach = i === 0 ? 2.6 : 1.65
    detailed = d2 < (reach + (detailed ? 0.15 : 0)) ** 2
    const near = legacy || detailed
    closeKit = d2 < (closeKit ? 1.75 : 1.45) ** 2
    const kitNear = legacy || closeKit
    const next = (legacy ? 8 : 0) + (near ? 4 : 0) + (kitNear ? 2 : 0) + Number(object.scale.x < 0)
    if (next === tier) return kitNear ? 2 : near ? 1 : 0
    tier = next
    uniform.visible = near
    uniform.children.forEach((m) => (m.castShadow = legacy || near))
    const left = Number(object.scale.x < 0)
    for (const { o, mat } of pieces) o.material = left ? reverse(mat) : mat
    material.map = sheet(pieces, left, atlas)
    proxy.visible = !legacy && !near
    proxy.material = material
    return kitNear ? 2 : near ? 1 : 0
  }
}
