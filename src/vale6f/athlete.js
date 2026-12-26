import * as T from 'three'
import { lightProbe, film } from '../arena/daylight'
import { disposeScene } from '../arena/model'
import valeUrl from './vale.vpk?url'
import { fetchPacked, undeltaI16, undeltaU16, unshuffle, unshuffleF32 } from './codec.js'
import { item } from '../sim/styles'
import { marker, triggerPose } from '../arena/Marker'
import { distantMarker } from '../arena/competitionMarker'
import { paintMask } from './finishes.js'
import { teams } from '../sim/teams'
import { dress } from './uniform.js'
import { detail, prepareDistance } from './detail.js'
import { state } from './motion.js'
import { prepareRules, release } from './paint.js'
import { clear } from '../sim/field'
import { RADIUS } from '../sim/paint'

const V = T.Vector3,
  Z = new V(0, 0, 1)
let asset, assetPromise

function decodeBodyPrim(prim, bin, quant) {
  const vc = prim.vc, ic = prim.ic
  let off = prim.off
  const pos = new Float32Array(vc * 3)
  for (let c = 0; c < 3; c++) {
    const raw = undeltaI16(unshuffle(bin, off, vc * 2, 2))
    off += vc * 2
    for (let i = 0; i < vc; i++) pos[i * 3 + c] = raw[i] / quant.pos
  }
  const nrm = new Float32Array(vc * 3)
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < vc; i++) {
      const v = bin[off + i]
      nrm[i * 3 + c] = (v > 127 ? v - 256 : v) / quant.nrm
    }
    off += vc
  }
  let uv = null
  if (prim.hasUv) {
    uv = new Float32Array(vc * 2)
    for (let c = 0; c < 2; c++) {
      const raw = undeltaU16(unshuffle(bin, off, vc * 2, 2))
      off += vc * 2
      for (let i = 0; i < vc; i++) uv[i * 2 + c] = raw[i] / quant.uv
    }
  }
  const jnt = new Float32Array(vc * 4)
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < vc; i++) jnt[i * 4 + c] = bin[off + i]
    off += vc
  }
  const wgt = new Float32Array(vc * 4)
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < vc; i++) wgt[i * 4 + c] = bin[off + i]
    off += vc
  }
  for (let i = 0; i < vc; i++) {
    const b = i * 4
    const s = wgt[b] + wgt[b + 1] + wgt[b + 2] + wgt[b + 3] || 1
    wgt[b] /= s; wgt[b + 1] /= s; wgt[b + 2] /= s; wgt[b + 3] /= s
  }
  const idx = undeltaU16(unshuffle(bin, off, ic * 2, 2))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nrm, 3))
  if (uv) g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setAttribute('skinIndex', new T.BufferAttribute(jnt, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(wgt, 4))
  g.setIndex(new T.BufferAttribute(idx, 1))
  g.userData.shared = true
  return g
}

async function loadVale() {
  const { meta, bin } = await fetchPacked(valeUrl)
  const bitmaps = {}
  await Promise.all(
    Object.entries(meta.textures).map(async ([key, span]) => {
      const slice = bin.subarray(span.off, span.off + span.len)
      const blob = new Blob([slice], { type: 'image/webp' })
      bitmaps[key] = await createImageBitmap(blob)
    }),
  )
  const texCache = new Map()
  function tex(ref, srgb) {
    if (!ref) return null
    const [key, rx, ry] = ref
    const id = `${key}|${rx}|${ry}|${srgb}`
    if (!texCache.has(id)) {
      const t = new T.Texture(bitmaps[key])
      t.flipY = false
      t.needsUpdate = true
      t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
      if (rx > 1 || ry > 1) {
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.repeat.set(rx, ry)
      }
      t.userData.shared = true
      texCache.set(id, t)
    }
    return texCache.get(id)
  }
  const materials = meta.materials.map((m) => {
    const params = {
      name: m.name,
      color: new T.Color().setRGB(m.color[0], m.color[1], m.color[2]),
      metalness: m.metalness,
      roughness: m.roughness,
      side: m.doubleSided ? T.DoubleSide : T.FrontSide,
    }
    if (m.map) params.map = tex(m.map, true)
    if (m.mrMap) params.roughnessMap = params.metalnessMap = tex(m.mrMap, false)
    if (m.normMap) {
      params.normalMap = tex(m.normMap, false)
      if (m.normScale !== undefined) params.normalScale = new T.Vector2(m.normScale, m.normScale)
    }
    const mat =
      m.clearcoat !== undefined
        ? new T.MeshPhysicalMaterial({
            ...params,
            clearcoat: m.clearcoat,
            clearcoatRoughness: m.clearcoatRoughness,
          })
        : new T.MeshStandardMaterial(params)
    mat.userData.shared = true
    return mat
  })
  const prims = meta.prims.map((p) => ({
    geometry: decodeBodyPrim(p, bin, meta.quant),
    material: materials[p.mat],
  }))
  const ibm = unshuffleF32(bin, meta.ibm.off, meta.joints.length * 16)
  const boneInverses = Array.from(
    { length: meta.joints.length },
    (_, i) => new T.Matrix4().fromArray(ibm, i * 16),
  )
  const jointsSet = new Set(meta.joints)
  return { meta, prims, boneInverses, jointsSet }
}

function cloneActor() {
  const { meta, prims, boneInverses, jointsSet } = asset
  const nodes = meta.nodes.map((n, i) => {
    const o = jointsSet.has(i) ? new T.Bone() : new T.Group()
    if (n.name) o.name = T.PropertyBinding.sanitizeNodeName(n.name)
    if (n.t) o.position.fromArray(n.t)
    if (n.r) o.quaternion.fromArray(n.r)
    if (n.s) o.scale.fromArray(n.s)
    return o
  })
  meta.nodes.forEach((n, i) => {
    for (const c of n.children) nodes[i].add(nodes[c])
  })
  const bones = meta.joints.map((i) => nodes[i])
  const skeleton = new T.Skeleton(bones, boneInverses)
  const uniformNode = nodes[meta.nodes.findIndex((n) => n.uniform)]
  const bindMatrix = new T.Matrix4()
  for (const { geometry, material } of prims) {
    const mesh = new T.SkinnedMesh(geometry, material)
    mesh.bind(skeleton, bindMatrix)
    uniformNode.add(mesh)
  }
  const root = new T.Group()
  for (const r of meta.roots) root.add(nodes[r])
  return root
}

export async function prepareCharacter() {
  if (!assetPromise) {
    assetPromise = Promise.all([
      prepareRules(),
      prepareDistance(),
      loadVale().then((data) => { asset = data }),
    ]).catch((err) => {
      assetPromise = null
      throw err
    })
  }
  await assetPromise
}

// All catalog models are authored along -Z. Find the front ring of the metal
// batch only, excluding the loader, gloves, decals and moving pump.
const forward = new V(0, 0, -1)
const tips = new WeakMap()
function barrel(model) {
  const metal = model.children.find((m) => m.name.startsWith('Anodized '))
  if (!metal) throw Error('Missing barrel on ' + model.name)
  const geo = metal.geometry
  if (!tips.has(geo)) {
    const pos = geo.attributes.position
    const end = new T.Box3(),
      v = new V()
    let front = Infinity
    for (let i = 0; i < pos.count; i++) front = Math.min(front, pos.getZ(i))
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) < front + 0.0001) end.expandByPoint(v.fromBufferAttribute(pos, i))
    }
    const tip = end.getCenter(new V())
    if (!(tip.z < -0.25 && Math.abs(tip.x) < 0.025 && Math.abs(tip.y) < 0.05))
      throw Error('Invalid muzzle on ' + model.name)
    tips.set(geo, tip)
  }
  return tips.get(geo)
}

// Preserve the 6F grip frame and barrel endpoint. Only scale the longitudinal
// dimension to accommodate the catalog's different barrel lengths.
function align(model, tip) {
  model.rotation.y = -Math.PI / 2
  model.scale.set(0.68, 0.68, (0.4643 - 0.024) / -tip.z)
  model.position.set(0.024, -tip.y * 0.68, -tip.x * 0.68)
}
function attachCatalog(anchor, gear, style, withProxy) {
  anchor.clear()
  const kit = marker(gear, false, style?.finish)
  align(kit, barrel(kit))
  anchor.add(kit)
  if (!withProxy) return
  const geometry = distantMarker(gear)
  const finish = item('finish', style?.finish)
  if (finish.level > 1) {
    // Far models combine the marker and loader into a single vertex-colored mesh.
    const { position, color } = geometry.attributes
    const metal = new T.Color(finish.primary), loader = new T.Color(finish.accent)
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      if (y < -.06) continue
      const tint = y > .08 ? loader : metal
      color.setXYZ(i, tint.r, tint.g, tint.b)
    }
  }
  const proxy = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }))
  geometry.computeBoundingBox()
  align(proxy, new V(0, barrel(kit).y, geometry.boundingBox.min.z))
  anchor.add(proxy)
  const trigger = triggerPose(kit),
    pump = kit.getObjectByName('stroke'),
    label = kit.getObjectByName('livery')
  return function update(p, near, seconds) {
    kit.visible = near
    proxy.visible = !near
    if (!near) return
    if (pump) pump.position.z = p.stroke * 0.084
    if (label) label.scale.x = p.hand
    trigger?.(Math.max(0, 1 - (seconds - p.fired) / 0.09))
  }
}

function palette(team, style) {
  if (!style || style.team === 'raptors') return team
  const { primary, accent } = item('team', style.team)
  return { ...team, primary, accent }
}
export function createCharacter(arena, probe, game) {
  let fp
  const prints = new Map()
  const actors = arena.crew.map((_, i) => actor(i))
  function actor(i) {
    const object = cloneActor()
    const player = game.players[i]
    const team = teams[player.side ? game.spec.away : game.spec.home]
    const style = game.spec.style
    const personal = i === 0 ? style : undefined
    dress(object, palette(team, player.side ? undefined : style), player.athlete, prints)
    paintMask(object, personal)

    object.traverse((o) => {
      if (o.isMesh) {
        if (arena.software && o.material.metalness > 0.5) {
          o.material = o.material.clone()
          o.material.userData = { ...o.material.userData, shared: false }
          o.material.envMap = probe
          o.material.envMapIntensity = 0.55
        }
        o.frustumCulled = false
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    arena.scene.add(object)
    // Copy the solved hierarchy once per visible frame. The renderer otherwise
    // walks the same skinned hierarchy a second time, even for invisible objects.
    const update = object.updateMatrixWorld.bind(object)
    let resolved = false
    object.updateMatrixWorld = (force) => {
      if (!resolved) update(force)
    }
    const lod = detail(object, i, personal)
    const anchor = object.getObjectByName('Marker')
    let index = player.gear.marker
    let sync = attachCatalog(anchor, player.gear, personal, true)
    function weapon(p, nearKit, seconds) {
      if (p.gear.marker !== index) {
        disposeScene(anchor)
        index = p.gear.marker
        sync = attachCatalog(anchor, p.gear, personal, true)
        update(true)
      }
      sync(p, nearKit, seconds)
    }
    let targets
    function present(p) {
      const rig = state(p)
      targets ??= rig.nodes.map((n) => object.getObjectByName(n.name))
      copyPose(object, rig, targets)
      update(true)
      resolved = true
    }
    return { object, lod, present, weapon }
  }
  function show(p, hide, time, alpha) {
    const a = actors[p.id]
    if (!p.fitted) {
      a.object.visible = false
      return false
    }
    const runner = arena.crew[p.id]
    runner.root.visible = false
    const age = time - p.outTime
    a.object.visible = runner.shadow.visible = !hide && (p.alive || (age >= 0 && age < 0.65))
    if (!a.object.visible) return true
    a.present(p)
    const tier = a.lod(arena.cam, false)
    a.weapon(p, tier >= 2, time)
    // Preserve the existing contact shadow without animating the hidden stock mesh.
    const x = p.previousX + (p.x - p.previousX) * alpha,
      z = p.previousZ + (p.z - p.previousZ) * alpha
    const low = Math.max(0, 1.58 - p.height)
    const slide = p.pose === 'Slide' ? Math.min(1, low * 1.15) : 0
    const dive = p.pose === 'Dive' ? Math.min(1, low) : 0
    const run = Math.min(1, p.speed / 4.8) * (1 - Math.max(slide, dive))
    runner.shadow.position.set(x + 0.05, 0.013, z + 0.068)
    runner.shadow.scale.set(0.64 + low * 0.144, 0.47 + run * 0.19, 1)
    runner.shadow.rotation.z = -(p.previousYaw + (p.yaw - p.previousYaw) * alpha)

    return true
  }
  function mount() {
    if (fp?.model === arena.model) return
    fp = { model: arena.model, tip: barrel(arena.model) }
  }
  function firstPersonExit() {
    const obj = fp.model
    obj.updateWorldMatrix(true, false)
    const tip = fp.tip.clone().applyMatrix4(obj.matrixWorld)
    const axis = forward.clone().transformDirection(obj.matrixWorld)
    {
      // The first-person overlay has its own FOV. Match its projection before rendering world paint.
      const ratio = arena.view.projectionMatrix.elements[5] / arena.cam.projectionMatrix.elements[5]
      const scale = new V(ratio, ratio, 1)
      tip.multiply(scale).applyMatrix4(arena.cam.matrixWorld)
      axis.multiply(scale).transformDirection(arena.cam.matrixWorld)
    }
    return { tip, axis }
  }

  const radius = 0.009,
    round = new V(radius, radius, radius)
  function project(obj, game, b, lag, firstPerson) {
    const age = Math.max(0, b.age - lag)
    if (age > 0.075) return
    const path = release(b)
    if (!path) return
    const local = b.by === firstPerson
    const { tip, axis } = local
      ? firstPersonExit()
      : { tip: new V().copy(path.tip), axis: new V().copy(path.axis) }
    const u = age / 0.075,
      s = u * u * (3 - 2 * u)
    const raw = obj.position.clone()
    const start = tip.clone().addScaledVector(axis, radius)
    const velocity = new V(b.vx, b.vy, b.vz).normalize()
    // Limit viewmodel parallax to the first few centimeters of travel.
    const along = age * 74,
      lead = local ? 0.115 * (1 - Math.exp(-along / 0.115)) : along
    const pos = start
      .clone()
      .addScaledVector(axis, lead)
      .addScaledVector(velocity, along - lead)
      .lerp(raw, s)
    const dir = axis
      .clone()
      .lerp(velocity, local ? 1 - Math.exp(-along / 0.115) : s)
      .normalize()
    const blocked =
      !clear(game.field, path.eye, path.hand, RADIUS) || !clear(game.field, path.hand, path.tip, RADIUS)

    obj.position.copy(pos)
    obj.quaternion.setFromUnitVectors(Z, dir)
    if (blocked) obj.scale.setScalar(0)
    else obj.scale.lerpVectors(round, obj.scale, s)
  }
  return { show, mount, project }
}

function copyPose(object, rig, targets) {
  function apply(to, from) {
    to.position.fromArray(from.position)
    to.quaternion.fromArray(from.quaternion)
    to.scale.fromArray(from.scale)
  }
  apply(object, rig.object)
  for (let i = 0; i < targets.length; i++) if (targets[i]) apply(targets[i], rig.nodes[i])
}

// Reuse the match asset, print maps and material rules. Render on interaction only.
export function previewCharacter(canvas, athlete, gear) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(30, 1, 0.01, 10)
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  film(renderer)
  scene.environment = lightProbe()
  const sun = new T.DirectionalLight(0xfff6e8, 2.3)
  sun.position.set(-3, 4, 3)
  scene.add(sun, new T.HemisphereLight(0xffffff, 0x435072, 1))
  const pose = { x: 0, z: 0, yaw: Math.PI, hand: 1, lean: 0, pitch: 0 }
  const rig = state(pose)
  rig.pose(pose, 'Idle', 0.4)
  let object,
    angle = 0,
    distance = 2
  const target = new V()
  function draw() {
    if (!object || !canvas.clientWidth || !canvas.clientHeight) return
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
    camera.position
      .set(Math.sin(angle), 0.055, Math.cos(angle))
      .multiplyScalar(distance / Math.min(camera.aspect, 1))
      .add(target)
    camera.lookAt(target)
    renderer.render(scene, camera)
  }
  const resize = new ResizeObserver(draw)
  resize.observe(canvas)
  function clearObject() {
    if (object) {
      scene.remove(object)
      disposeScene(object)
    }
  }
  function show(style, slot) {
    clearObject()
    object = cloneActor()
    dress(object, palette(teams[0], style), athlete, new Map())
    paintMask(object, style)
    const gun = object.getObjectByName('Marker')
    attachCatalog(gun, gear, style, false)
    gun.visible = slot !== 'mask'
    copyPose(
      object,
      rig,
      rig.nodes.map((n) => object.getObjectByName(n.name)),
    )
    scene.add(object)
    object.updateMatrixWorld(true)
    distance = slot === 'mask' ? 0.84 : slot === 'team' ? 2.25 : 1.95
    angle = slot === 'finish' ? 1.27 : slot === 'team' ? Math.PI + 0.32 : -0.56
    target.set(0, 1.32, 0)
    if (slot === 'mask') {
      const lens = object.getObjectByName('Uniform').children.find((m) => m.material.name === 'Fire lens')
      lens.computeBoundingBox()
      lens.boundingBox.getCenter(target).applyMatrix4(lens.matrixWorld)
      target.y -= 0.033
    } else if (slot === 'finish') new T.Box3().setFromObject(gun).getCenter(target)
    draw()
  }
  return {
    show,
    turn(delta) {
      angle += delta
      draw()
    },
    dispose() {
      resize.disconnect()
      clearObject()
      scene.environment.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
