import { distant } from './finishes.js'
import * as T from 'three'
import distanceUrl from './distance.bin?url&inline'
import closeUrl from './close.bin?url&inline'
const distance = distanceUrl.split(',')[1]
const close = closeUrl.split(',')[1]
const buf = Uint8Array.from(atob(distance), (c) => c.charCodeAt(0)).buffer
let offset = 0
function geometry() {
  const [n, k] = new Uint32Array(buf, offset, 2)
  offset += 8
  const inter = new T.InterleavedBuffer(new Float32Array(buf, offset, n), 19)
  offset += n * 4
  const g = new T.BufferGeometry()
  for (const [key, width, start] of [
    ['position', 3, 0],
    ['normal', 3, 3],
    ['color', 3, 6],
    ['uv', 2, 9],
    ['skinIndex', 4, 11],
    ['skinWeight', 4, 15],
  ])
    g.setAttribute(key, new T.InterleavedBufferAttribute(inter, width, start))
  g.setIndex(new T.BufferAttribute(new Uint32Array(buf, offset, k), 1))
  offset += 4 * k
  return g
}
const body = geometry()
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
// The close tier shares the full GLB attributes, rig and PBR maps.
const closeData = new Uint32Array(Uint8Array.from(atob(close), (c) => c.charCodeAt(0)).buffer)
const reduced = new WeakMap()
function closeMeshes(uniform, marker) {
  let cursor = 0
  const list = [...uniform.children, ...marker.children]
    .filter((m) => m.isMesh)
    .map((m) => {
      const full = m.geometry,
        n = closeData[cursor++],
        ix = closeData.subarray(cursor, cursor + n)
      cursor += n
      if (!reduced.has(full)) {
        const g = new T.BufferGeometry()
        for (const [key, a] of Object.entries(full.attributes)) g.setAttribute(key, a)
        if (ix.some((k) => k >= full.attributes.position.count)) throw Error('Close mesh order')
        g.setIndex(new T.BufferAttribute(ix, 1))
        reduced.set(full, g)
      }
      return { m, full, mid: reduced.get(full) }
    })
  if (cursor !== closeData.length) throw Error('Incomplete close tier')
  return list
}
export function detail(object, i, style) {
  const uniform = object.getObjectByName('Uniform'),
    marker = object.getObjectByName('Marker')
  const full = uniform.children.find((m) => m.isSkinnedMesh)
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    color: 0xffffff,
    side: T.DoubleSide,
  })
  const depth = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
  const proxy = new T.SkinnedMesh(distant(body, style), material)
  proxy.bind(full.skeleton, full.bindMatrix)
  // Include the extended boots and marker in a conservative skinned bound.
  const bounds = new T.Sphere(new T.Vector3(0, 0.9, 0), 2.45)
  for (const mesh of [proxy, ...uniform.children]) {
    mesh.boundingSphere = bounds
    mesh.frustumCulled = true
  }
  for (const mesh of marker.children) if (mesh.isMesh) mesh.frustumCulled = true
  proxy.castShadow = true
  proxy.receiveShadow = true
  uniform.parent.add(proxy)

  // Each athlete needs an independent atlas for both marker hands.
  const atlas = []
  const pieces = uniform.children
    .filter((o) => panels.includes(o.material.name))
    .map((o) => ({ o, mat: o.material }))
  const closeParts = closeMeshes(uniform, marker)
  let detailed = false,
    macro = false
  let tier = -1
  const center = new T.Vector3()
  return (cam, legacy) => {
    center.copy(object.position)
    center.y += 0.9
    const reach = i === 0 ? 4.4 : 3.45
    detailed = center.distanceToSquared(cam.position) < (reach + (detailed ? 0.45 : 0)) ** 2
    const near = legacy || detailed
    macro = center.distanceToSquared(cam.position) < (macro ? 1.95 : 1.7) ** 2
    const next = (legacy ? 8 : 0) + (near ? 4 : 0) + (macro ? 2 : 0) + Number(object.scale.x < 0)
    if (next === tier) return near
    tier = next
    if (near) for (const { m, full, mid } of closeParts) m.geometry = legacy || macro ? full : mid
    uniform.visible = near
    uniform.children.forEach((m) => (m.castShadow = legacy))
    const left = Number(object.scale.x < 0)
    for (const { o, mat } of pieces) o.material = left ? reverse(mat) : mat
    material.map = sheet(pieces, left, atlas)
    proxy.visible = !legacy
    proxy.material = near ? depth : material
    return near
  }
}
