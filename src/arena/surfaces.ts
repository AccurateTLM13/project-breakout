import * as T from 'three'
import { canvasMap, share } from './model'

// Visual wear is stable across re-entry and independent of the match random stream.
export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function tile<Tex extends T.Texture>(texture: Tex) {
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return share(texture)
}

/** Central differences on the height canvas, with wrapped edges and canvas Y down. */
export function normals(map: T.CanvasTexture, amount: number, grit: number) {
  const { width: w, height: h } = map.image
  const source = map.image.getContext('2d')!.getImageData(0, 0, w, h).data
  const data = new Uint8ClampedArray(w * h * 4)
  const rand = randomSource(73)
  for (let row = 0; row < h; row++) {
    const above = ((row + h - 1) % h) * w, below = ((row + 1) % h) * w
    for (let x = 0; x < w; x++) {
      const p = (row * w + x) * 4
      const dx = source[x ? p - 4 : p + (w - 1) * 4] - source[x < w - 1 ? p + 4 : p - (w - 1) * 4]
      const dy = source[(below + x) * 4] - source[(above + x) * 4]
      data[p] = 128 + dx * amount + grit * (rand() - 0.5)
      data[p + 1] = 128 + dy * amount + grit * (rand() - 0.5)
      data[p + 2] = data[p + 3] = 255
    }
  }
  const texture = new T.DataTexture(new Uint8Array(data.buffer), w, h)
  texture.flipY = true
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 2
  texture.needsUpdate = true
  return texture
}

let vinyl: T.Texture | undefined
export function vinylNormal() {
  if (vinyl) return vinyl
  const height = canvasMap(1024, 512, c => {
    const rand = randomSource(503)
    c.fillStyle = '#888'
    c.fillRect(0, 0, 1024, 512)
    // Pressure folds taper away from the two heat-welds. Vary their widths and angles.
    for (let i = 0; i < 248; i++) {
      const w = 3 + rand() ** 2 * 38
      const y = i % 2 ? 76 : 443
      const depth = (i % 2 ? 1 : -1) * (15 + rand() ** 3 * 223)
      c.save()
      c.translate(rand() * 1024, y)
      c.rotate((rand() - .5) * .89)
      const g = c.createLinearGradient(-w, 0, w, 0)
      g.addColorStop(0, '#ffffff00')
      g.addColorStop(.29, '#ffffff46')
      g.addColorStop(.52, '#0000009b')
      g.addColorStop(.76, '#ffffff25')
      g.addColorStop(1, '#ffffff00')
      c.fillStyle = g
      c.globalAlpha = .17 + .56 * rand()
      c.beginPath()
      c.moveTo(-w, -depth * .4)
      c.quadraticCurveTo(-w, depth * .32, 0, depth)
      c.quadraticCurveTo(w, depth * .32, w, -depth * .4)
      c.fill()
      c.restore()
    }
    for (const y of [19, 72, 80, 438, 446, 484]) {
      c.fillStyle = '#333'
      c.fillRect(0, y, 1024, 3)
      c.fillStyle = '#aaa'
      c.fillRect(0, y + 3, 1024, 2)
    }
    for (const x of [28, 996]) {
      c.fillStyle = '#505050'
      c.fillRect(x, 0, 3, 512)
    }
  })
  vinyl = tile(normals(height, 1.16, 5))
  return vinyl
}

/** Three skewed bars used by the venue and field print language. */
export function bars(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  c.save()
  c.fillStyle = color
  c.translate(x, y)
  c.transform(1, 0, -0.26, 1, 0, 0)
  for (let i = 0; i < 3; i++) c.fillRect(w * i, 0, w * 0.7, h)
  c.restore()
}

/** Frayed print, scuffs and dried pigment collect along the skirt of the inflatable. */
export function weatherVinyl(c: CanvasRenderingContext2D, seed: number) {
  const rand = randomSource(seed)
  for (let i = 0; i < 310; i++) {
    const x = rand() * 1024, y = rand() * 512
    c.strokeStyle = i % 3 ? '#f5f8fd29' : '#08090b4d'
    c.lineWidth = .25 + rand() ** 4 * 1.9
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 50 * rand() ** 4, y + (rand() - .5) * 30)
    c.stroke()
  }
  for (let i = 0; i < 85; i++) {
    const x = rand() * 1024, y = i < 48 ? 474 - rand() * 112 : 38 + rand() * 408
    const r = 4 + 23 * rand()
    c.fillStyle = ['#f6ec99', '#c9e62b', '#fee4d9', '#fe8357', '#14160d'][i % 5]
    for (let j = 0; j < 46; j++) {
      const a = rand() * 2 * Math.PI, d = rand() ** 2 * r * 2.7
      const u = x + d * Math.cos(a), v = y + d * Math.sin(a)
      c.globalAlpha = .08 + rand() * .38
      c.beginPath()
      c.arc(u, v, .26 + rand() ** 5 * (j ? 2.4 : r * .48), 0, 6.29)
      c.fill()
      if (!j) c.fillRect(u, v, 1.8, rand() ** 3 * 49)
    }
  }
  c.globalAlpha = 1
  for (const x of [28, 996]) {
    c.fillStyle = '#0e111c90'
    c.fillRect(x, 0, 4, 512)
    c.fillStyle = '#f6fcff70'
    c.fillRect(x + 4, 0, 1, 512)
  }
}

type Finish = 'shell' | 'cloth'
const maps = new Map<Finish, { map: T.Texture; normalMap: T.Texture; roughnessMap: T.Texture }>()
function equipmentMaps(finish: Finish) {
  const hit = maps.get(finish)
  if (hit) return hit
  const shell = finish === 'shell'
  const rand = randomSource(shell ? 110 : 830)
  const color = tile(canvasMap(512, 512, c => {
    const grain = c.createImageData(512, 512)
    for (let i = 0; i < grain.data.length; i += 4) {
      const v = (shell ? 203 : 153) + (shell ? 52 : 95) * rand()
      grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = v
      grain.data[i + 3] = 255
    }
    c.putImageData(grain, 0, 0)
    if (!shell) {
      c.fillStyle = '#1718225c'
      for (let y = 0; y < 512; y += 4)
        for (let x = 0; x < 512; x += 4) c.fillRect(x + y % 8 * .5, y, 2, 3)
    }
    for (let i = 0; i < (shell ? 720 : 130); i++) {
      const x = rand() * 512, y = rand() * 512
      c.strokeStyle = i % 4 ? '#00000060' : '#fff'
      c.lineWidth = .34 + rand() * .93
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 54 * rand() ** 5, y + (rand() - .5) * 24)
      c.stroke()
    }
  }))
  const normalMap = tile(normals(color, shell ? .053 : .18, 3))
  const roughnessMap = tile(color.clone())
  roughnessMap.colorSpace = T.NoColorSpace
  const layer = { map: color, normalMap, roughnessMap }
  maps.set(finish, layer)
  return layer
}

export function equipment(finish: Finish) {
  const shell = finish === 'shell'
  return new T.MeshStandardMaterial({
    vertexColors: true, ...equipmentMaps(finish),
    color: shell ? 0xe8f3ff : 0xffffff,
    roughness: shell ? .335 : .92,
    metalness: shell ? .44 : .015,
    envMapIntensity: shell ? 1.12 : .58,
  })
}

// Software rasterizers spend most of a frame on filtered lookups and per-pixel reflections.
// Switch the scene instances, keeping the shared templates intact for High and the turntable.
export function softwareMaterials(...scenes: T.Scene[]) {
  const entries: { mesh: T.Mesh; full: T.Material; fast: T.Material }[] = []
  const copies = new Map<T.Material, T.MeshPhongMaterial>()
  const maps = new Map<T.Texture, T.Texture>()
  for (const scene of scenes) scene.traverse(mesh => {
    if (!(mesh instanceof T.Mesh)) return
    const full = mesh.material
    if (!(full instanceof T.MeshStandardMaterial || (full instanceof T.MeshPhongMaterial && full.bumpMap))) return
    let fast = copies.get(full)
    if (!fast) {
      if (full instanceof T.MeshStandardMaterial) {
        const gloss = full.roughness < .5
        fast = new T.MeshPhongMaterial({
          color: full.color, vertexColors: full.vertexColors, alphaTest: full.alphaTest,
          polygonOffset: full.polygonOffset, polygonOffsetFactor: full.polygonOffsetFactor,
          emissive: full.emissive, shininess: gloss ? 34 : 9, specular: gloss ? 0x424955 : 0x17191d,
        })
      } else {
        fast = full.clone()
        fast.bumpMap = null
        fast.onBeforeCompile = full.onBeforeCompile
      }
      if (full.map) {
        let map = maps.get(full.map)
        if (!map) {
          map = full.map.clone()
          map.anisotropy = 1
          maps.set(full.map, map)
        }
        fast.map = map
      }
      copies.set(full, fast)
    }
    entries.push({ mesh, full, fast })
  })
  function useFast(value: boolean) {
    for (const { mesh, full, fast } of entries) mesh.material = value ? fast : full
  }
  return {
    useFast,
    dispose() {
      useFast(false)
      for (const copy of copies.values()) copy.dispose()
      for (const map of maps.values()) map.dispose()
    },
  }
}
