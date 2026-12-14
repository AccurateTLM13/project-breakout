import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder, canvasMap, share } from './model'
import { marker } from './Marker'
import { equipment } from './surfaces'
import type { Player } from '../sim/player'

const black = '#252d37',
  charcoal = '#424c56',
  grey = '#63707c',
  white = '#ecf0f3'
const half = Math.PI / 2

// A curved mirrored shield with a nose cutout and a pronounced brow.
const shield = share(new T.PlaneGeometry(2, 2, 16, 5))
const points = shield.attributes.position
for (let i = 0; i < points.count; i++) {
  const u = points.getX(i), v = points.getY(i)
  const y = .023 + .069 * v + .017 * (1 - v) * Math.exp(-u * u * 24) + .006 * u * u
  points.setXYZ(i, -.188 * Math.sin(1.1 * u), y, -.076 - .164 * Math.cos(u * 1.1) + .015 * v * v)
}
shield.computeVertexNormals()

function helmetMesh(trim: string) {
  const b = new Builder()
  b.oval(black, 0, 0.008, 0.01, 0.167, 0.198, 0.192, 14)
    .oval(charcoal, 0, 0.073, 0.018, 0.169, 0.15, 0.178, 12)
    .tube(trim, 0, 0.086, 0.001, 0.177, 0.036, 0.08, 0, 0.177, 16)
    .oval(black, 0, 0.024, -.086, .187, .104, .136, 14)
    .box(charcoal, 0, -0.091, -0.109, 0.287, 0.16, 0.184, 0.046, -0.15)
    .box(black, 0, -0.126, -0.132, 0.199, 0.123, 0.17, 0.041, -0.14)
    .oval(black, 0, .101, -.123, .183, .021, .132, 12, .06)
  for (const s of [-1, 1]) {
    b.box(black, s * 0.158, -0.03, -0.026, 0.045, 0.177, 0.123, 0.021, 0.31)
      .box(trim, s * 0.158, -0.071, -0.117, 0.027, 0.055, 0.137, 0.009, -0.56)
      .tube(grey, s * .169, .027, -.084, .03, .024, 0, half)
      .box(black, s * .037, .012, .202, .043, .012, .149, 0, .98, s * .21, .16)
      .box(trim, s * .05, -.041, .239, .045, .014, .011, 0, .98, s * .21, .16)
    for (let j = 0; j < 3; j++)
      b.box(grey, s * 0.057, -0.085 - j * 0.026, -0.223, 0.075, 0.011, 0.013, 0, 0, -0.2 * s, 0.15 * s)
  }
  return b.geometry()
}
function jerseyMesh(trim: string) {
  const b = new Builder()
  b.oval(black, 0, -.177, 0, .231, .256, .156)
    .add(profile([[.214,-.24],[.233,-.158],[.221,-.142],[.231,-.12],[.226,-.084],
      [.262,.076],[.263,.145],[.212,.202],[.13,.248]], .655), white, 0, 0, 0)
    .tube(black, 0, 0.237, -0.011, 0.145, 0.16)
    .add(profile([[.21,-.323],[.246,-.31],[.245,-.163],[.224,-.15]], .71), black, 0, 0, 0)
    .box(grey, 0, -.217, -.171, .102, .065, .015)
    .box(black, 0, -.217, -.181, .075, .042, .008)
  for (const s of [-1, 1]) {
    b.box(grey, s * 0.13, -0.197, 0.154, 0.13, 0.06, 0.046, 0.009)
      .box(black, s * .085, .05, -.161, .161, .038, .014, 0, 0, 0, s * .26)
      .oval(black, s * .243, .087, 0, .12, .148, .166, 10)
      .oval(trim, s * .252, .158, .008, .11, .075, .163, 9, 0, 0, -s * .42)
    for (let i = 0; i < 2; i++) {
      const x = (0.055 + 0.117 * i) * s
      b.tube(grey, x, -0.237, 0.18, 0.048, 0.25, 0.03, -0.09 * s, .048, 9)
        .tube(black, x, -0.276, 0.18, 0.053, 0.14, 0.03, -0.09 * s, .053, 9)
        .tube(trim, x, -0.108, 0.18, 0.05, 0.024, 0, 0, .05, 9)
    }
  }
  b.parts.forEach((g, i) => {
    const uv = g.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setY(j, (i === 1 ? .003 : .503) + .494 * uv.getY(j))
  })
  return b.geometry()
}

// The lower half of the map wraps around the lathed shirt, starting at the spine.
// Accessory vertices sample the plain knit so the shirt stays in the same draw.
function teamPrint(trim: string) {
  return share(canvasMap(1024, 1024, c => {
    c.fillStyle = '#e1e5e8'
    c.fillRect(0, 0, 1024, 512)
    c.translate(0, 512)
    c.fillStyle = trim
    c.fillRect(0, 0, 1024, 512)
    for (const side of [-1, 1]) {
      c.save()
      c.translate(512, 0)
      c.scale(side, 1)
      for (let j = 0; j < 24; j++) {
        c.fillStyle = j % 6 ? '#080e233d' : '#eef4ff55'
        c.beginPath()
        c.moveTo(82 + j * 13, 0)
        c.lineTo(91 + j * 13, 0)
        c.lineTo(-16 + j * 14, 455)
        c.fill()
      }
      c.lineWidth = 73
      c.strokeStyle = '#1a2332'
      c.beginPath()
      c.moveTo(395, -30)
      c.lineTo(285, 215)
      c.lineTo(78, 460)
      c.stroke()
      c.lineWidth = 7
      c.strokeStyle = '#f7f9fc'
      c.stroke()
      c.restore()
    }
    c.fillStyle = '#131b24'
    c.fillRect(0, 393, 1024, 119)
    c.fillRect(353, 132, 318, 101)
    c.font = 'italic 800 80px "Barlow Condensed",sans-serif'
    c.fillStyle = '#fbfcf1'
    c.textAlign = 'center'
    c.fillText('BREAKOUT', 512, 211, 290)
    for (const j of [0,1,2]) c.fillRect(475 + 28 * j, 279, 18, 35)
    for (let i = -86; i < 512; i += 6) {
      c.fillStyle = '#090e1b28'
      c.fillRect(0, i, 1024, 1.5)
    }
  }))
}
function armRigMesh(trim: string) {
  const b = new Builder()
  for (const s of [-1, 1]) {
    b.oval(charcoal, s * 0.278, -0.014, -0.054, 0.108, 0.184, 0.119, 8, 0.4)
      .oval(trim, s * 0.276, 0.039, -0.074, 0.112, 0.079, 0.125, 8, 0.48)
      .box(white, s * .313, .057, -.181, .046, .018, .013, 0, 0, -s * .41)
      .oval(black, s * 0.263, -0.127, -0.133, 0.095, 0.098, 0.124, 8, 0.22)
  }
  for (let i = 0; i < 3; i++) {
    b.box(grey, .105, -.03 + i * .026, -.561, .076, .014, .019)
      .box(i === 2 ? trim : grey, -.072 + i * .039, -.035, -.394 - .034 * i, .022, .119, .023, 0, 0, .72)
  }
  b.oval(charcoal, 0.246, -0.021, -0.22, 0.077, 0.178, 0.083, 8, -0.69)
    .oval(charcoal, -0.061, -0.04, -0.302, 0.077, 0.095, 0.277, 8, 0.19, -0.8)
    .oval(black, 0.116, 0.017, -0.493, 0.099, 0.085, 0.091)
    .oval(black, 0.202, 0.04, -0.345, 0.083, 0.097, 0.09)
  return b.geometry()
}
function distantKit(trim: string, pump: boolean) {
  const b = new Builder()
  b.oval(black, 0.21, 0.071, -0.15, 0.094, 0.082, 0.17)
    .box(black, 0.2, 0.134, -0.432, 0.086, 0.133, 0.32, 0.02)
    .box(trim, 0.2, 0.173, -0.425, 0.089, 0.037, 0.29)
    .tube(black, 0.2, 0.166, -0.689, 0.028, 0.345, half)
    .tube(trim, 0.2, 0.166, -0.805, 0.03, 0.028, half)
    .tube(grey, 0.2, 0.239, -0.403, 0.035, 0.143)
    .oval(charcoal, 0.2, 0.316, -0.42, 0.096, 0.089, 0.162)
    .oval(trim, 0.2, 0.316, -0.42, 0.1, 0.025, 0.164)
  if (pump) b.box(trim, .2, .123, -.633, .107, .063, .155)
    .box(black, .2, .124, -.638, .11, .066, .102)
  return b.geometry()
}
function profile(rings: number[][], depth: number) {
  const geo = new T.LatheGeometry(rings.map(([r, y]) => new T.Vector2(r, y)), 12)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const wave = Math.sin(pos.getX(i) * 29 + y * 17 + pos.getZ(i) * 8)
    pos.setY(i, y + wave * .007)
  }
  return geo.scale(1, 1, depth)
}
function legUpperMesh(s: number, trim: string) {
  const a = new Builder()
  a.add(profile([[.097,-.393],[.113,-.322],[.14,-.305],[.117,-.279],[.141,-.246],
    [.133,-.226],[.14,-.156],[.129,-.074],[.106,.061]], 1.14), charcoal, 0, 0, 0)
    .box(black, s * .119, -.168, .016, .054, .153, .188, .014)
    .box(trim, s * .145, -.11, -.024, .012, .038, .132, 0, -.17)
    .box(grey, s * .116, -.181, -.088, .018, .096, .016, 0, -.35)
  return a.geometry()
}
function legLowerMesh(trim: string) {
  const b = new Builder()
  b.add(profile([[.068,-.373],[.086,-.309],[.095,-.281],[.084,-.259],[.108,-.22],
    [.097,-.201],[.114,-.167],[.11,-.086],[.102,.043]], 1.13), charcoal, 0, 0, 0)
    .oval(black, 0, .002, -.054, .12, .135, .115, 9)
    .oval(grey, 0, -.009, -.108, .09, .096, .068, 8)
    .box(trim, 0, -.042, -.169, .083, .017, .019)
  for (let i = 0; i < 3; i++)
    b.box(charcoal, 0, .017 + i * .019, -.178 + i * .005, .105 - i * .018, .012, .012)
  return b.geometry()
}
function bootMesh(trim: string) {
  const b = new Builder()
  b.oval(black, 0, 0, -.046, .098, .091, .175, 10, -.23)
    .oval('#525964', 0, -.061, -.057, .103, .036, .183, 10)
    .box(trim, 0, -.025, .108, .046, .037, .017)
  for (let i = 0; i < 3; i++)
    b.box(grey, 0, .051 - i * .014, -.121 - i * .018, .09, .009, .012, 0, 0, i % 2 ? -.1 : .1)
  return b.geometry()
}

// Rigid skin weights keep the pads and soles solid while both legs share a single draw.
function legRig(trim: string) {
  const asset = part('legs|' + trim, () => {
    const pieces = [-1, 1].flatMap(s => [legUpperMesh(s, trim), legLowerMesh(trim), bootMesh(trim)])
    pieces.forEach((g, bone) => {
      const length = g.attributes.position.count * 4
      const index = new Uint16Array(length), weight = new Float32Array(length)
      for (let i = 0; i < length; i += 4) {
        index[i] = bone
        weight[i] = 1
      }
      g.setAttribute('skinIndex', new T.BufferAttribute(index, 4))
      g.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
    })
    return mergeGeometries(pieces)
  })
  const skin = new T.SkinnedMesh(asset.geometry, asset.material)
  const bones = Array.from({length: 6}, () => new T.Bone())
  skin.add(...bones)
  skin.bind(new T.Skeleton(bones))
  skin.frustumCulled = false
  return skin
}
const axis = new T.Vector3(), pole = new T.Vector3(), down = new T.Vector3(0, -1, 0)
function segment(bone: T.Bone, tip: T.Vector3) {
  axis.subVectors(tip, bone.position)
  bone.scale.y = axis.length() / .368
  bone.quaternion.setFromUnitVectors(down, axis.normalize())
}

// Stance distance is measured in metres. The planted foot moves opposite the
// root until toe-off. During recovery it swings back with a rounded contact.
function plant(bones: T.Bone[], i: number, stride: number, run: number, low: number,
  height: number, dx: number, dz: number, lean: number, slide: number, dive: number) {
  const side = i ? 1 : -1
  const hip = bones[3*i], knee = bones[3*i+1], ankle = bones[3*i+2]
  const contact = .323
  const phase = (stride / 2.38 + .5 * i) % 1
  const swing = Math.max(0, (phase - contact) / (1 - contact))
  const step = (contact / 2 - phase + swing * swing * (3 - 2 * swing)) * 2.38 * run
  const lift = Math.sin(Math.PI * swing) ** 2 * run
  const spread = .206 + .093 * low - run * .058
  hip.position.set(side * .128 + lean * .13, height, .037 + dive * .34)
  ankle.position.set(side * spread + dx * step, .099 + lift * .235,
    side * (.11 - .09 * run) + dz * step + dive * .78 + slide * (i ? -.58 : .25))
  ankle.rotation.set(-lift * .34 + slide * .12, -side * (.13 + .21 * low) - dx * .33, 0)
  axis.subVectors(ankle.position, hip.position)
  const lengthSq = axis.lengthSq()
  axis.normalize()
  pole.set(side * (.27 + .46 * low), -.7 * dive, -1)
  pole.addScaledVector(axis, -axis.dot(pole)).normalize()
  knee.position.lerpVectors(hip.position, ankle.position, .5)
    .addScaledVector(pole, Math.sqrt(Math.max(0, .39 ** 2 - lengthSq * .25)))
  knee.position.y = Math.max(.14, knee.position.y)
  segment(hip, knee.position)
  segment(knee, ankle.position)
}

// Athlete parts depend only on trim/ally/side, so they are built once per variant and shared.
const partCache = new Map<string, { geometry: T.BufferGeometry; material: T.Material }>()
function part(key: string, build: () => T.BufferGeometry) {
  let hit = partCache.get(key)
  if (!hit) {
    hit = { geometry: share(build()), material: share(equipment(key.startsWith('helmet') ? 'shell' : 'cloth')) }
    partCache.set(key, hit)
  }
  return new T.Mesh(hit.geometry, hit.material)
}
export function helmet(trim: string, ally: boolean) {
  const mask = part(`helmet|${trim}`, () => helmetMesh(trim))
  const lens = new T.MeshStandardMaterial({
    color: ally ? 0xffac20 : 0x45c8ff, metalness: .91, roughness: .105, envMapIntensity: 1.6,
    emissive: ally ? 0x532200 : 0x04304e, emissiveIntensity: .48,
  })
  mask.add(new T.Mesh(shield, lens))
  return mask
}
export function jersey(trim: string) {
  const shirt = part(`jersey|${trim}`, () => jerseyMesh(trim))
  const material = shirt.material as T.MeshStandardMaterial
  if (!material.userData.printed) {
    material.map = teamPrint(trim)
    material.userData.printed = true
  }
  return shirt
}
// At close range the athlete carries the same catalog asset as the view rig.
// The proxy shares the arm geometry in one batch on software devices.
function armRig(trim: string, p: Player, detail: boolean) {
  const pump = !!p.marker.pump
  const arms = part('arms|' + trim + (detail ? '' : '|' + pump), () => detail
    ? armRigMesh(trim) : mergeGeometries([armRigMesh(trim), distantKit(trim, pump)]))
  if (!detail) return { arms }
  const proxy = part('proxy|' + trim + pump, () => distantKit(trim, pump))
  const kit = marker(p.gear, false)
  kit.position.set(.192, .141, -.388)
  kit.scale.setScalar(.81)
  arms.add(proxy, kit)
  return { arms, proxy, kit, action: kit.getObjectByName('stroke'), label: kit.getObjectByName('livery') }
}

const back = share(new T.PlaneGeometry(.275, .268, 6, 4))
const print = back.attributes.position
for (let i = 0; i < print.count; i++) {
  const x = print.getX(i), y = print.getY(i) + .063
  print.setXYZ(i, x, y, .177 - 1.09 * x * x - .12 * Math.max(0, .064 - y) - .46 * Math.max(0, y - .145))
}
back.computeVertexNormals()

const labelCache = new Map<string, T.Texture>()
function labelTexture(name: string, number: number, trim: string) {
  const key = `${trim}|${name}|${number}`
  let tex = labelCache.get(key)
  if (!tex) {
    tex = share(
      canvasMap(128, 128, (c) => {
        c.textAlign = 'center'
        c.fillStyle = '#11141d'
        c.font = 'italic 800 22px "Barlow Condensed", sans-serif'
        c.fillText(name.toUpperCase(), 64, 27, 120)
        c.font = 'italic 800 104px "Barlow Condensed",sans-serif'
        c.fillText(String(number).padStart(2, '0'), 63, 114)
      }),
    )
    labelCache.set(key, tex)
  }
  return tex
}
const shadowGeo = share(new T.PlaneGeometry(2, 2))
let shadowMat: T.Material | undefined
function contact() {
  shadowMat ??= share(new T.MeshBasicMaterial({
    map: share(canvasMap(64, 64, c => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, '#060d14c9')
      g.addColorStop(.56, '#05111b76')
      g.addColorStop(1, '#06090d00')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    })),
    transparent: true, depthWrite: false,
  }))
  return new T.Mesh(shadowGeo, shadowMat)
}

export class Runner {
  root = new T.Group()
  torso = new T.Group()
  mask: T.Mesh
  arms: T.Mesh
  equipment: ReturnType<typeof armRig>
  legs: T.SkinnedMesh
  shadow: T.Mesh
  constructor(scene: T.Scene, p: Player, detail = false) {
    const trim = p.side ? '#ff532b' : '#cefa22'
    const mask = helmet(trim, !p.side),
      shirt = jersey(trim)
    this.mask = mask
    mask.position.set(0, 0.402, -0.049)
    this.equipment = armRig(trim, p, detail)
    this.arms = this.equipment.arms
    this.arms.position.y = 0.096
    this.torso.add(mask, shirt, this.arms)
    this.root.add(this.torso)
    this.legs = legRig(trim)
    this.root.add(this.legs)
    this.torso.add(new T.Mesh(back, new T.MeshLambertMaterial({
      map: labelTexture(p.athlete.name, p.athlete.number, trim), alphaTest: .4,
    })))
    this.shadow = contact()
    this.shadow.rotation.x = -half
    scene.add(this.shadow, this.root)
  }
  setShadows(live: boolean) {
    this.root.traverse(o => {
      if (o instanceof T.Mesh) {
        o.castShadow = live
        o.receiveShadow = true
      }
    })
  }
  update(p: Player, hide: boolean, time: number, alpha = 1, close = false) {
    const t = time - p.outTime
    this.root.visible = this.shadow.visible = !hide && (p.alive || (t >= 0 && t < 0.65))
    if (!this.root.visible) return
    const { kit, proxy, action, label } = this.equipment
    if (kit && proxy) {
      kit.visible = close
      proxy.visible = !close
      if (action) action.position.z = p.stroke * .084
      if (label) label.scale.x = p.hand
    }
    const mix = (a: number, b: number) => a + (b - a) * alpha
    const stride = mix(p.previousStride, p.stride)
    const x = mix(p.previousX, p.x), z = mix(p.previousZ, p.z)
    const yaw = mix(p.previousYaw, p.yaw), pitch = mix(p.previousPitch, p.pitch)
    const eye = mix(p.previousCenters[0].y, p.eye.y)
    const low = Math.max(0, 1.58 - p.height), flex = low * .8
    const slide = p.pose === 'Slide' ? Math.min(1, low * 1.15) : 0
    const dive = p.pose === 'Dive' ? Math.min(1, low) : 0
    const running = Math.min(1, p.speed / 4.8) * (1 - Math.max(slide, dive))
    const phase = stride * Math.PI / 1.19
    const sway = Math.sin(phase) * running
    const bob = -.024 * Math.cos(phase * 2 - 1.9) * running
    const breath = Math.sin(time * 3.4 + p.id) * .005 * (1 - running)
    const lean = p.lean
    const carry = Math.sin(Math.PI * p.reload / p.loader.seconds)
    this.root.position.set(x, 0, z)
    this.root.rotation.y = -yaw
    const forward = .1 + running * .235 + flex * .34 + dive * .8 - slide * .51
    this.torso.position.set(.42 * lean, eye - .395 + bob + breath + dive * .29,
      .31 * Math.sin(forward))
    this.torso.rotation.set(-forward, lean * .1 + sway * .12, -lean * .57 - sway * .048)
    this.mask.rotation.x = forward + pitch * .78
    this.mask.rotation.z = .38 * lean
    const swing = p.mobile ? Math.min(1, p.speed * .19) : 0
    this.arms.rotation.x = pitch * .86 + forward - swing * (.48 + .1 * sway) - carry * .52
    this.arms.rotation.z = p.stroke * .17 * p.hand + carry * .65 * p.hand
    this.arms.position.z = p.stroke * (close ? .026 : .07) + swing * .071
    this.arms.position.y = .096 - carry * .08 + bob * .5
    this.arms.scale.x = p.hand
    if (!p.alive) this.arms.rotation.x += Math.min(1, t * 4.5) * 1.28
    const speed = Math.max(.01, p.speed)
    const dx = (Math.cos(yaw) * p.vx + Math.sin(yaw) * p.vz) / speed
    const dz = (-Math.sin(yaw) * p.vx + Math.cos(yaw) * p.vz) / speed
    for (let i = 0; i < 2; i++)
      plant(this.legs.skeleton.bones, i, stride, running, low, .823 - .55 * low + bob,
        dx, dz, lean, slide, dive)
    this.shadow.position.set(x + .05, .013, z + .068)
    this.shadow.scale.set(.64 + flex * .18, .47 + running * .19, 1)
    this.shadow.rotation.z = -yaw
  }
}
