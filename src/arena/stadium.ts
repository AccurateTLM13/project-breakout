import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { vinylNormal, weatherVinyl, randomSource } from './surfaces'
import { daylight } from './daylight'
import { FIELD } from '../sim/content'
import { stand } from 'virtual:media'
import { turf } from './turf'
import { type Bunker, type Kind } from '../sim/field'
import { bitmap, Builder, canvasMap, share } from './model'

const half = Math.PI / 2
const graphite = '#1c232c',
  steel = '#485263',
  white = '#f0f0e6',
  lime = '#d3f91b'

/** Built-once venue geometry/materials, shared across matches (see share() in model.ts). */
interface Tpl {
  geometry: T.BufferGeometry
  material: T.Material
  cast?: boolean
  receive?: boolean
}
function tplOf(mesh: T.Mesh, cast = false, receive = false): Tpl {
  return {
    geometry: share(mesh.geometry),
    material: share(mesh.material as T.Material),
    cast,
    receive,
  }
}
function instantiate(tpl: Tpl): T.Mesh {
  const m = new T.Mesh(tpl.geometry, tpl.material)
  if (tpl.cast) m.castShadow = true
  if (tpl.receive) m.receiveShadow = true
  return m
}
function bars(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  c.save()
  c.fillStyle = color
  c.translate(x, y)
  c.transform(1, 0, -0.26, 1, 0, 0)
  for (let i = 0; i < 3; i++) c.fillRect(w * i, 0, w * 0.7, h)
  c.restore()
}
const skinCache = new Map<string, T.MeshStandardMaterial>()
function skin(yellow: boolean, cylinder: boolean, id: number) {
  const pigment = id === 3 ? '#f69236' : id === 4 ? '#59d6ea' : id === 5 ? '#e1e9e2' : '#cede37'
  const key = `${pigment}|${yellow}|${cylinder}`
  const hit = skinCache.get(key)
  if (hit) return hit
  const t = canvasMap(1024, 512, (c) => {
    const base = yellow ? pigment : '#343f4b',
      accent = yellow ? '#212d3a' : id < 3 ? '#c8e029' : pigment
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 512)
    c.fillStyle = accent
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
      c.globalAlpha = 0.12
      bars(c, accent, 66, 68, 55, 382)
      bars(c, accent, 991, 68, 55, 382)
      c.globalAlpha = 1
      bars(c, base, 172, 0, 32, 73)
      bars(c, base, 837, 445, 32, 45)
      c.save()
      c.translate(471, 158)
      c.scale(cylinder ? 1.8 : 1, cylinder ? 1 : 0.9)
      c.fillStyle = yellow ? '#17202a' : '#f5f5f0'
      c.transform(1, 0, -0.23, 1, 0, 0)
      c.fill(
        new Path2D(
          'M0 0H115L134 16V47L117 61L133 73V106L115 122H0ZM42 26V48H87L92 43V30L87 26ZM42 75V97H87L92 92V80L87 75Z',
        ),
        'evenodd',
      )
      c.fillStyle = accent
      c.fillRect(-29, 4, 17, 48)
      c.fillRect(-55, 4, 16, 48)
      c.restore()
      c.fillStyle = accent
      c.textAlign = 'center'
      c.font = 'italic 800 46px "Barlow Condensed",sans-serif'
      c.fillText('BREAKOUT', 508, 326)
      c.font = 'bold 14px sans-serif'
      c.fillText('T O U R N A M E N T   /   S E R I E S', 508, 352)
      c.textAlign = 'left'
      c.fillStyle = yellow ? '#192229' : '#e2e5da'
      c.fillRect(68, 369, 118, 2)
      c.font = 'bold 16px monospace'
      c.fillText(cylinder ? 'S/02  CYL' : 'S/01  PRO', 68, 391)
      for (let i = 0; i < 14; i++) c.fillRect(68 + i * 8, 400, 4, i % 3 ? 5 : 10)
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
    weatherVinyl(c, (yellow ? 131 : 637) + Number(cylinder))
    const shade = c.createLinearGradient(0, 0, 0, 512)
    shade.addColorStop(0, '#fafaff0d')
    shade.addColorStop(0.2, '#ffffff00')
    shade.addColorStop(0.68, '#07091a11')
    shade.addColorStop(1, '#03040e88')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 512)
  })
  const mat = share(new T.MeshStandardMaterial({
    map: share(t), normalMap: vinylNormal(), roughness: .36, metalness: .035,
  }))
  skinCache.set(key, mat)
  return mat
}

function canBody(w: number, d: number, h: number) {
  const rings = [
    [0.001, 0],
    [0.8, 0],
    [0.945, 0.025],
    [0.99, 0.065],
    [0.995, 0.14],
    [0.987, 0.153],
    [0.997, 0.16],
    [1, 0.5],
    [0.997, 0.84],
    [0.987, 0.85],
    [0.995, 0.86],
    [0.987, 0.921],
    [0.952, 0.96],
    [0.872, 0.984],
    [0.72, 0.996],
    [0.001, 1],
  ]
  const g = new T.LatheGeometry(
    rings.map(([r, y]) => new T.Vector2(r * w, y * h)),
    28,
  )
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) g.attributes.uv.setY(i, pos.getY(i) / h)
  g.rotateY(Math.PI / 2)
  g.scale(1, 1, d / w)
  return g
}

function doritoBody(w: number, d: number, h: number) {
  const s = new T.Shape()
  s.moveTo(-w + 0.26, 0.18)
  s.lineTo(-0.1, h - 0.34)
  s.quadraticCurveTo(0, h - 0.15, 0.1, h - 0.34)
  s.lineTo(w - 0.26, 0.18)
  s.closePath()
  const g = new T.ExtrudeGeometry(s, {
    depth: 2 * d - 0.42,
    bevelThickness: 0.21,
    bevelSize: 0.17,
    bevelSegments: 4,
    curveSegments: 4,
  })
  g.translate(0, 0, -d + 0.21)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    g.attributes.uv.setXY(i, 0.5 + (Math.sign(z) * x) / (2 * w), y / h + 0.05)
  }
  return g
}

function boxBody(w: number, d: number, h: number) {
  const g = new RoundedBoxGeometry(w * 2, h, d * 2, 3, Math.min(0.32, h * 0.245))
  g.translate(0, h / 2, 0)
  // Keep the end caps clean instead of printing a second upside-down logo on top.
  const uv = g.attributes.uv
  for (let i = uv.count / 3; i < uv.count * 2 / 3; i++)
    uv.setXY(i, .23 + .15 * uv.getX(i), .31 + .44 * uv.getY(i))
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i),
      y = pos.getY(i),
      x = pos.getX(i)
    const wave = Math.sin((y / h) * Math.PI) * 0.04
    pos.setXYZ(i, x * (0.974 + wave), y, z * (0.971 + wave))
  }
  return g
}

/** A lying corrugated culvert. Stacks are whole pipes; author h as stacks * diameter. */
function tubeBody(b: Bunker) {
  const alongX = b.w >= b.d,
    r = Math.min(b.w, b.d),
    len = 2 * Math.max(b.w, b.d)
  const stacks = Math.max(1, Math.round(b.h / (2 * r)))
  const parts: T.BufferGeometry[] = []
  for (let s = 0; s < stacks; s++) {
    const g = new T.CylinderGeometry(r, r, len, 18, Math.max(6, Math.min(60, Math.round(len * 5))), false)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const rib = 1 + 0.05 * Math.sin(((pos.getY(i) + len / 2) * Math.PI * 2) / 0.55)
      pos.setX(i, pos.getX(i) * rib)
      pos.setZ(i, pos.getZ(i) * rib)
    }
    g.computeVertexNormals()
    if (alongX) g.rotateZ(Math.PI / 2)
    else g.rotateX(Math.PI / 2)
    g.translate(0, r + s * 2 * r, 0)
    parts.push(g)
  }
  return mergeGeometries(parts)!
}

/** Per-kind 3D body. Add an entry here when introducing a kind. */
const BODY: Record<Kind, (b: Bunker) => T.BufferGeometry> = {
  can: (b) => canBody(b.w, b.d, b.h),
  dorito: (b) => doritoBody(b.w, b.d, b.h),
  brick: (b) => boxBody(b.w, b.d, b.h),
  beam: (b) => boxBody(b.w, b.d, b.h),
  tower: (b) => boxBody(b.w, b.d, b.h),
  tube: tubeBody,
}

function inflatable(b: Bunker) {
  const g = BODY[b.kind](b)
  // Very small irregularities catch sunlight along the welded edges.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const ripple = 1 + 0.007 * Math.sin(x * 19 + y * 6 + z * 2) * Math.cos(z * 13 + y * 2)
    p.setXYZ(i, x * ripple, y, z * ripple)
  }
  // Keep the smooth bevel normals. Recomputing on this non-indexed mesh facets every seam.
  g.translate(b.x, 0, b.z)
  return g.index ? g.toNonIndexed() : g
}

const bagsCache = new WeakMap<Bunker[], Tpl[]>()
type SkinKind = 'panel' | 'cylinder' | 'tube'
type Look = { yellow: boolean; skin: SkinKind }
/** Material family per kind, used to batch bunkers into shared meshes. */
const LOOK: Record<Kind, (b: Bunker) => Look> = {
  can: (b) => ({ yellow: Math.abs(b.z) < 7, skin: 'cylinder' }),
  dorito: () => ({ yellow: true, skin: 'panel' }),
  brick: () => ({ yellow: false, skin: 'panel' }),
  beam: () => ({ yellow: false, skin: 'panel' }),
  tower: (b) => ({ yellow: b.x < 3, skin: 'panel' }),
  tube: () => ({ yellow: false, skin: 'tube' }),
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
    const shade = c.createLinearGradient(0, 0, 0, 512)
    shade.addColorStop(0, '#fafaff10')
    shade.addColorStop(0.5, '#ffffff00')
    shade.addColorStop(1, '#03040e66')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 512)
  })
  culvert = share(new T.MeshStandardMaterial({
    map: share(t), normalMap: vinylNormal(), roughness: .55, metalness: .01,
  }))
  return culvert
}
export function buildBags(field: Bunker[], id: number): Tpl[] {
  const hit = bagsCache.get(field)
  if (hit) return hit
  const batches = new Map<string, { look: Look; geos: T.BufferGeometry[] }>()
  field.forEach((b) => {
    const look = LOOK[b.kind](b)
    const key = `${look.yellow}|${look.skin}`
    const batch = batches.get(key) ?? { look, geos: [] }
    batch.geos.push(inflatable(b))
    batches.set(key, batch)
  })
  const out: Tpl[] = []
  for (const { look, geos } of batches.values()) {
    const material = look.skin === 'tube' ? tubeSkin() : skin(look.yellow, look.skin === 'cylinder', id)
    out.push(tplOf(new T.Mesh(mergeGeometries(geos)!, material), true, true))
  }
  const shade = share(
    canvasMap(128, 128, (c) => {
      const grad = c.createRadialGradient(64, 64, 12, 64, 64, 64)
      grad.addColorStop(0, '#030706dc')
      grad.addColorStop(0.67, '#06140b87')
      grad.addColorStop(1, '#0a100600')
      c.fillStyle = grad
      c.fillRect(0, 0, 128, 128)
    }),
  )
  const bases = field.map((b) =>
    new T.PlaneGeometry(2.95 * b.w + 1, 2.92 * b.d + 1).rotateX(-half).translate(b.x, 0.014, b.z),
  )
  out.push(
    tplOf(
      new T.Mesh(
        mergeGeometries(bases)!,
        share(new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })),
      ),
    ),
  )
  bagsCache.set(field, out)
  return out
}
function addBags(scene: T.Scene, field: Bunker[], id: number) {
  for (const tpl of buildBags(field, id)) scene.add(instantiate(tpl))
}

const bannerCache = new Map<string, T.Texture>()
function banner(name: string) {
  const hit = bannerCache.get(name)
  if (hit) return hit
  const tex = canvasMap(2048, 192, (c) => {
    c.fillStyle = '#141923'
    c.fillRect(0, 0, 2048, 192)
    c.fillStyle = lime
    c.beginPath()
    c.moveTo(1070, 0)
    c.lineTo(1015, 192)
    c.lineTo(1732, 192)
    c.lineTo(1787, 0)
    c.fill()
    bars(c, lime, 80, 21, 45, 150)
    bars(c, white, 1840, 37, 45, 124)
    c.font = 'italic 800 152px "Barlow Condensed", sans-serif'
    c.fillStyle = white
    c.textAlign = 'center'
    c.fillText('BREAKOUT', 615, 148, 708)
    c.font = 'italic 800 100px "Barlow Condensed", sans-serif'
    c.fillStyle = graphite
    c.fillText(name.toUpperCase(), 1405, 132, 603)
    c.fillRect(0, 0, 2048, 7)
    c.fillRect(0, 184, 2048, 8)
  })
  share(tex)
  bannerCache.set(name, tex)
  return tex
}

function floodlights() {
  const face = share(canvasMap(512, 256, c => {
    c.fillStyle = '#191e23'
    c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) {
      const x = 43 + i * 71, y = 50 + j * 78
      const lens = c.createRadialGradient(x, y, 0, x, y, 41)
      lens.addColorStop(0, '#fff')
      lens.addColorStop(.61, '#f6feff')
      lens.addColorStop(.8, '#a6cfe2')
      lens.addColorStop(1, '#0d161f')
      c.fillStyle = lens
      c.fillRect(x - 32, y - 35, 64, 70)
    }
  }))
  const flare = share(canvasMap(512, 256, c => {
    c.scale(2, 1)
    const shine = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    shine.addColorStop(0, '#f6ffffbc')
    shine.addColorStop(.25, '#a7ddff75')
    shine.addColorStop(.55, '#8bc3ff21')
    shine.addColorStop(1, '#7299ff00')
    c.fillStyle = shine
    c.fillRect(0, 0, 256, 256)
    c.scale(1, .08)
    c.translate(0, 1472)
    c.fillRect(0, 0, 256, 256)
  }))
  return {
    lamps: share(new T.MeshBasicMaterial({ map: face, fog: false, toneMapped: false })),
    glow: share(new T.MeshBasicMaterial({ map: flare, transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, fog: false, toneMapped: false })),
  }
}

// A second, nearer row of palms breaks up the skyline and gives the backdrop parallax.
function palms() {
  const rand = randomSource(21)
  const map = share(canvasMap(1024, 1024, c => {
    for (const [x, y, bend, size] of [[285, 305, 65, 1], [733, 481, -46, .82], [514, 595, -12, .68]]) {
      c.strokeStyle = '#42362e'
      c.lineWidth = 21 * size
      c.beginPath()
      c.moveTo(x + bend, 1030)
      c.quadraticCurveTo(x - bend * .2, 630, x, y)
      c.stroke()
      for (let i = 0; i < 52; i++) {
        const a = (rand() - .5) * 4.5
        const dx = Math.sin(a) * (120 + rand() * 132) * size
        const dy = -Math.cos(a * .66) * (172 + rand() * 173) * size
        const drop = 137 + rand() * 153
        c.strokeStyle = ['#132626','#27342a','#42472d','#1c2820'][i % 4]
        c.beginPath()
        for (let j = 0; j <= 66; j++) {
          const t = j / 66
          const px = x + dx * t, py = y + dy * t + drop * t * t
          const len = Math.sin(t * Math.PI) * (24 + rand() * 55) * size
          c.moveTo(px, py)
          c.lineTo(px + dx * .08 + rand() * 6, py + len)
        }
        c.lineWidth = 2.6
        c.stroke()
      }
    }
  }))
  return share(new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }))
}

// Irregular rows behind the ends. Give each spectator a persistent phase so a
// cheer rolls through the stands without tying hundreds of objects to the CPU.
function supporters(wind: T.Uniform<number>, reaction: T.Uniform<number>) {
  const rand = randomSource(155)
  const people = new Builder()
  const colors = [steel, graphite, '#dce1eb', '#977659', '#aeb7cc', lime, '#bf4343']
  const complexions = ['#af7451', '#835747', '#d99d7e', '#6d4031', '#e2b293']
  for (const side of [-1, 1]) for (let i = 0; i < 106; i++) {
    if (rand() < .15) continue
    const row = i < 53 ? 0 : 1
    const x = (i % 53 - 26) * .77 + .25 * row + rand() * .2
    const z = side * (27.47 + row * .83 + rand() * .19)
    const shirt = colors[Math.floor(rand() * colors.length)]
    const skin = complexions[Math.floor(rand() * complexions.length)]
    const height = 1.24 + rand() * .32 + .22 * row
    people.tube(shirt, x, height - .31, z, .25, .63, 0, 0, .186, 6)
      .oval(skin, x, height + .15, z, .131, .174, .14, 6)
      .oval(rand() < .16 ? shirt : graphite, x, height + .24, z, .146, .105, .158, 6)
      .tube(graphite, x, height - .89, z, .171, .61, 0, 0, .134, 5)
    for (const s of [-1,1]) {
      const high = rand() < .19
      people.tube(shirt, x + s * .235, height - .16, z, .091, .27, 0, s * .33, .078, 5)
        .tube(skin, x + s * .29, height + (high ? .119 : -.31), z - side * .135,
          .067, high ? .55 : .37, side * (high ? -.3 : 1.1), s * -.16, .058, 5)
    }
  }
  const fan = people.finish(6)
  fan.material.onBeforeCompile = shader => {
    shader.uniforms.clock = wind
    shader.uniforms.roar = reaction
    shader.vertexShader = 'uniform float clock, roar;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      float wave = clock * 3. + floor(position.x * 1.3) * 12.21 + floor(position.z * .7) * .43;
      float upper = smoothstep(.3, 1.8, position.y);
      transformed.y += upper * (.026 * sin(wave) + roar * .25 * abs(sin(wave*1.36)));
      transformed.x += upper * .055 * sin(wave*.6);
    `)
  }
  return tplOf(fan)
}

const surroundCache = new Map<string, {
  panels: Tpl[]; bars: Tpl; arch: Tpl; wind: T.Uniform<number>; reaction: T.Uniform<number>
}>()

function buildSurrounds(id: number, detail: boolean) {
  const key = `${id}|${detail ? 1 : 0}`
  const cached = surroundCache.get(key)
  if (cached) return cached
  const barsModel = new Builder(),
    main = new Builder()
  const panelGeos = new Map<T.Material, T.BufferGeometry[]>()
  const flat = (material: T.Material, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const g = material === flags ? new T.PlaneGeometry(w, h, 6, 8) : new T.PlaneGeometry(w, h)
    g.rotateX(rx)
    g.rotateY(ry)
    g.translate(x, y, z)
    const list = panelGeos.get(material) ?? []
    list.push(g)
    panelGeos.set(material, list)
  }
  const scrim = canvasMap(128, 128, (c) => {
    c.strokeStyle = '#121d2ac4'
    c.lineWidth = 1.75
    for (let i = -128; i < 256; i += 16) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + 128, 128)
      c.moveTo(i, 0)
      c.lineTo(i - 128, 128)
      c.stroke()
    }
  })
  share(scrim)
  scrim.wrapS = scrim.wrapT = T.RepeatWrapping
  scrim.repeat.set(56, 10)
  const net = share(new T.MeshBasicMaterial({ map: scrim, opacity: 0.41, transparent: true, depthWrite: false }))
  const printed = banner('Pro series')
  printed.wrapS = T.RepeatWrapping
  printed.repeat.set(4, 1)
  const board = share(new T.MeshBasicMaterial({ map: printed }))
  const crowd = share(new T.MeshBasicMaterial({ map: share(bitmap(stand, 2.5)), color: 0x97a6b8, side: T.DoubleSide }))
  const sign = share(new T.MeshBasicMaterial({ map: banner(FIELD[id]) }))
  const big = share(new T.MeshBasicMaterial({ map: banner('Tournament paintball') }))
  const flag = canvasMap(208, 768, (c) => {
    c.fillStyle = graphite
    c.fillRect(0, 0, 208, 768)
    bars(c, lime, 53, 16, 45, 127)
    c.translate(136, 729)
    c.rotate(-half)
    c.font = 'italic 800 110px "Barlow Condensed",sans-serif'
    c.fillStyle = white
    c.fillText('BREAKOUT', 0, 0, 560)
    c.fillStyle = lime
    c.fillRect(-36, 35, 770, 18)
  })
  share(flag)
  const flags = share(new T.MeshLambertMaterial({ map: flag, side: T.DoubleSide }))
  const wind = new T.Uniform(0)
  flags.onBeforeCompile = shader => {
    shader.uniforms.clock = wind
    shader.vertexShader = 'uniform float clock;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      float flutter = sin(uv.x * 6. + uv.y * 3. + clock * 3.4 + position.x + position.z);
      vec3 transformed = position + normal * (.19 * flutter * uv.x);
      transformed.y += .085 * flutter * uv.x;
    `)
  }
  const { lamps, glow } = floodlights()
  const trees = id < 3 ? palms() : null
  for (const side of [-1, 1]) {
    const rot = side > 0 ? Math.PI : 0
    if (trees) for (const x of [-32, -14, 5, 27]) {
      const height = 10 + (Math.abs(x) % 5) * 1.42
      flat(trees, height, height, x, height / 2, side * (38 + Math.abs(x) % 6), rot)
    }
    flat(board, 43, 1.32, 0, 0.66, side * 26.1, rot)
    flat(board, 52, 1.32, side * 21.3, 0.66, 0, -side * half)
    flat(net, 43, 8.5, 0, 4.64, side * 26, rot)
    flat(net, 52, 8.5, side * 21.17, 4.64, 0, -side * half)
    flat(crowd, 41, 5.8, side * 24.8, 2.61, 0, -side * half, -0.71)
    flat(big, 43, 2, side * 25.8, 5.72, 0, -side * half)
    flat(sign, 15, 1.75, 0, 5.48, side * 28.4, rot)
    barsModel.box(steel, side * 26.3, 6.83, 0, 4, 0.19, 44)
    for (let i = -3; i <= 3; i++) {
      const z = i * 6.4
      flat(lamps, 2.4, .32, side * 24.22, 6.7, z, -side * half)
      flat(glow, 6, 1.9, side * 24.1, 6.7, z, -side * half)
      barsModel.box(steel, side * 25.9, 7.19, z, .12, .93, .12)
        .box(steel, side * 25.92, 7.58, z, .08, .075, 6.45)
        .box(steel, side * 25.92, 7.27, z, .08, .056, 6.45)
    }
    for (const x of [-7, 7]) barsModel.tube(steel, x, 2.8, side * 28.5, 0.11, 5.6)
    for (let i = -3; i <= 3; i++) {
      barsModel.tube(steel, 7 * i, 4.5, side * 26.2, 0.06, 9)
      barsModel.tube(steel, side * 21.4, 4.5, i * 8.65, 0.065, 9)
      barsModel.box(graphite, side * 25.9, 3.5, i * 7, 0.18, 7, 0.2)
      if (Math.abs(i) !== 1) {
        const x = i * 6.6
        barsModel.add(
          new T.CylinderGeometry(1.05, 4.2, 1.7, 4, 1, false, Math.PI * 0.25),
          i % 2 ? graphite : white,
          x,
          3.76,
          side * 31.4,
        )
        barsModel.box(i % 2 ? graphite : white, x, 2.85, side * 31.4, 5.94, 0.46, 5.94)
        for (const s of [-1, 1]) barsModel.tube(steel, x + s * 2.89, 1.45, side * 28.5, 0.052, 2.9)
      }
    }
    for (const s of [-1, 1]) {
      for (const i of [0, 1]) {
        const x = side * (i ? 22.4 : 12),
          z = s * (i ? 15.2 : 27.9)
        barsModel.tube(steel, x, 3.8, z, 0.072, 7.6)
        flat(flags, 1.54, 6, x + side * 0.46, 4.55, z + s * 0.3, i ? -side * 1.24 : s > 0 ? Math.PI - 0.35 : -0.35)
      }
      const x = side * 19.6,
        z = s * 25.2
      const yaw = s * side * 0.42
      // Twin uprights, cross bracing, service platform and hood.
      for (const d of [-1, 1])
        barsModel.box(steel, x + .33 * d, 6.2, z, .105, 12.4, .13)
      for (let j = 0; j < 11; j++)
        barsModel.box(steel, x, .52 + j * 1.03, z, .072, 1.23, .075, 0, 0, j % 2 ? .57 : -.57)
      barsModel.box(graphite, x, 12.7, z, 4.48, 2.26, .32, 0, 0, yaw)
        .box(steel, x, 11.39, z, 4.7, .13, 1.12, 0, 0, yaw)
        .box(steel, x, 13.88, z, 4.64, .09, .69, 0, 0, yaw)
      const angle = s > 0 ? Math.PI + yaw : yaw
      flat(lamps, 4.27, 2.08, x + .18 * Math.sin(angle), 12.7, z + .18 * Math.cos(angle), angle)
      flat(glow, 14.9, 8.7, x + .47 * Math.sin(angle), 12.7, z + .47 * Math.cos(angle), angle)
    }
    // Start arch and buzzer are immediately beyond the painted boundary.
    for (const x of [-1.66, 1.66]) main.box(graphite, x, 1.3, side * 23.53, 0.2, 2.6, 0.33, 0.05)
    main.box(graphite, 0, 2.63, side * 23.53, 3.52, 0.58, 0.35, 0.06)
    main.box(side === 1 ? lime : '#ff6644', 0, 2.63, side * 23.33, 2.98, 0.15, 0.1, 0.04)
    main.box(graphite, 0, 0.58, side * 23.5, 0.89, 1.16, 0.76, 0.12)
    main.box('#f43d2c', 0, 1.22, side * 23.5, 0.51, 0.21, 0.54, 0.09)
  }
  const reaction = new T.Uniform(0)
  const panels: Tpl[] = [...panelGeos].map(([material, geos]) => ({
    geometry: share(mergeGeometries(geos, false)!),
    material: share(material),
  }))
  if (detail) panels.push(supporters(wind, reaction))
  const built = { wind, reaction, panels, bars: tplOf(barsModel.finish(8, 0x111111)), arch: tplOf(main.finish(), true) }
  surroundCache.set(key, built)
  return built
}

function surrounds(scene: T.Scene, id: number, detail: boolean) {
  const built = buildSurrounds(id, detail)
  for (const tpl of built.panels) scene.add(instantiate(tpl))
  scene.add(instantiate(built.bars), instantiate(built.arch))
  return built
}

export function stadium(scene: T.Scene, field: Bunker[], id: number, detail: boolean) {
  const light = daylight(scene, detail, id)
  const grass = turf(scene)
  addBags(scene, field, id)
  const { wind, reaction } = surrounds(scene, id, detail)
  return (camera: T.Camera, top: boolean, quality: number, time: number, cheer: number) => {
    reaction.value = time > 0 ? cheer : 0
    light(camera, top, quality, time)
    grass(!top && quality === 2)
    wind.value = time
  }
}
