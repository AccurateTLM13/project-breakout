import rig from './kinematics.json' with { type: 'json' }
import { M, V, Q } from './math.js'
import { contacts } from './contacts.js'
import { exchange } from './exchange.js'
import { DT } from '../sim/content'
import { bore } from './bore.js'
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0)
const bind = rig.bind.map((a) => {
  const m = new M()
  m.elements.set(a)
  return m
})
// Decode once. No mesh, scene graph library, clock or external assets at runtime.
for (const clip of Object.values(rig.clips))
  for (const track of clip.tracks) {
    const rot = track.path === 'rotation',
      n = rot ? 4 : 3,
      data = rig.data[track.output]
    track.times = rig.data[track.input]
    track.keys = track.times.map((_, i) =>
      rot ? new Q().copy(data.slice(i * n, i * n + n)) : new V(...data.slice(i * n, i * n + n)),
    )
  }
class Joint {
  constructor({ name, translation, scale, rotation } = {}) {
    this.name = name
    this.children = []
    this.position = new V(...(translation || []))
    this.scale = new V(...(scale || [1, 1, 1]))
    this.quaternion = new Q()
    if (rotation) this.quaternion.copy(rotation)
    this.matrixWorld = new M()
  }
  attach(child) {
    child.parent = this
    this.children.push(child)
  }
  update() {
    const m = this.matrixWorld.compose(this.position, this.quaternion, this.scale)
    if (this.parent) {
      const a = m.elements,
        b = this.parent.matrixWorld.elements
      // Parent and child never alias.
      mat4.multiply(a, b, a)
    }
  }
  updateMatrixWorld() {
    this.update()
    for (const c of this.children) c.updateMatrixWorld()
  }
  updateWorldMatrix() {
    this.parent?.updateWorldMatrix()
    this.update()
  }
  getWorldPosition(v) {
    this.updateWorldMatrix()
    return v.setFromMatrixPosition(this.matrixWorld)
  }
}
import { mat4 } from 'gl-matrix'
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const states = new WeakMap()
export function state(p) {
  if (!states.has(p)) states.set(p, create())
  return states.get(p)
}
function create() {
  const object = new Joint(),
    nodes = rig.nodes.map((n) => new Joint(n))
  rig.nodes.forEach((n, i) => n.children?.forEach((c) => nodes[i].attach(nodes[c])))
  for (const node of nodes) if (!node.parent) object.attach(node)
  object.skeleton = { bones: rig.joints.map((i) => nodes[i]), boneInverses: bind }
  object.getObjectByName = (name) => nodes.find((n) => n.name === name)
  const muzzle = new Joint({ translation: [0.4643, 0, 0] })
  object.getObjectByName('Marker').attach(muzzle)
  const chest = object.getObjectByName('chest')
  const times = new Map(),
    tmpQ = new Q(),
    tmpV = new V()
  // Evaluate STEP and LINEAR channels on their own timelines before blending.
  function mix() {
    let total = 0
    for (const [name, weight] of active) {
      const t = times.get(name)
      for (const track of rig.clips[name].tracks) {
        const { times: keys, keys: values, node, path, step } = track
        let i = 0,
          hi = keys.length
        while (i + 1 < hi) {
          const mid = (i + hi) >> 1
          if (keys[mid] <= t) i = mid
          else hi = mid
        }
        const f = step || i + 1 === keys.length ? 0 : Math.max(0, (t - keys[i]) / (keys[i + 1] - keys[i]))
        const rot = path === 'rotation',
          dest = rot ? nodes[node].quaternion : nodes[node].position
        const out = total ? (rot ? tmpQ : tmpV) : dest
        out.copy(values[i])
        if (f) rot ? out.slerp(values[i + 1], f) : out.lerp(values[i + 1], f)
        if (total)
          rot ? dest.slerp(out, weight / (weight + total)) : dest.lerp(out, weight / (weight + total))
      }
      total += weight
    }
  }
  const shoulders = ['clavicleL', 'clavicleR'].map((name) => object.getObjectByName(name))
  const rest = shoulders.map((o) => o.position.clone())
  const transfer = exchange(object)
  const fit = contacts(object, muzzle)
  const skull = object.getObjectByName('head')
  const active = new Map()
  let owner,
    last,
    fade = 0,
    start = new Map()
  function pose(p, clip, t, blend = false) {
    transfer.before(p)
    if (owner !== p || !blend) {
      times.clear()
      active.clear()
      last = null
      owner = p
    }
    if (last !== clip) {
      start = new Map(active)
      fade = last ? 0 : 1
      last = clip
      if (!active.has(clip)) times.set(clip, 0)
      active.set(clip, 0)
    }
    fade = Math.min(1, fade + DT / (clip === 'Shooting' ? 0.095 : 0.155))
    const w = fade * fade * (3 - 2 * fade)
    for (const [name] of active) {
      const a = rig.clips[name],
        weight = (start.get(name) || 0) * (1 - w) + (name === clip ? w : 0)
      if (weight < 0.00001) {
        times.delete(name)
        active.delete(name)
        continue
      }
      active.set(name, weight)

      times.set(
        name,
        Math.min(name === clip ? t : times.get(name) + (name === 'Running' ? DT : 0), a.duration - 0.00001),
      )
    }
    solve(p)
  }
  // Record the blend, not a guessed stance. A frame can contain several
  // outgoing clips, each on its own timeline, even during a hand change.
  function snapshot(p) {
    const clips = []
    for (const [name, weight] of active) clips.push(name, weight, times.get(name))
    return { clips, transfer: transfer.snapshot(), releasing: p.releasing }
  }
  function seek(p, saved) {
    active.clear()
    times.clear()
    const { clips } = saved
    for (let i = 0; i < clips.length; i += 3) {
      active.set(clips[i], clips[i + 1])
      times.set(clips[i], clips[i + 2])
    }
    transfer.seek(saved.transfer)
    p.releasing = saved.releasing
    p.exit = undefined
    solve(p, true)
  }
  function solve(p, seeking = false) {
    shoulders.forEach((o, j) => o.position.copy(rest[j]))
    mix()
    const offset = (active.get('Crouching') || 0) * 0.65 * p.lean
    object.position.set(p.x + offset * Math.cos(p.yaw), 0, p.z + offset * Math.sin(p.yaw))
    object.quaternion.setFromAxisAngle(Y, Math.PI - p.yaw)
    object.scale.x = p.hand

    // Rotate the complete upper body, keeping both hands locked to the marker.
    const aim = p.releasing
      ? 1
      : 1 - ['Running', 'Dive', 'Slide', 'Idle', 'HitReaction'].reduce((s, k) => s + (active.get(k) || 0), 0)
    if (aim > 0.0001) {
      const head = skull
      const before = head.getWorldPosition(new V())
      const forward = new V(
        Math.sin(p.yaw) * Math.cos(p.pitch),
        Math.sin(p.pitch),
        -Math.cos(p.yaw) * Math.cos(p.pitch),
      )
      chest.parent.updateWorldMatrix(true, false)
      const inv = chest.parent.matrixWorld.clone().invert()
      muzzle.updateWorldMatrix(true, false)
      const axis = X.clone().transformDirection(muzzle.matrixWorld).transformDirection(inv)
      chest.quaternion.premultiply(
        new Q().slerp(new Q().setFromUnitVectors(axis, forward.transformDirection(inv)), aim),
      )
      // Pitch about the head to avoid displacing the mask behind cover.
      const headShift = before.sub(head.getWorldPosition(new V()))
      object.position.add(headShift)
      // Set the two shoulder origins together to preserve the support hand on the grip.
      const { tip } = bore(p)
      const err = new V().copy(tip).sub(muzzle.getWorldPosition(new V()))
      const local = chest.matrixWorld.clone().invert()
      const shift = err.transformDirection(local, false)
      if (shift.norm() > 0.13 * aim) {
        shift.normalize()
        shift.set(shift.x * 0.13 * aim, shift.y * 0.13 * aim, shift.z * 0.13 * aim)
      }
      shoulders.forEach((o) => o.position.add(shift))
    }
    object.updateMatrixWorld(true)
    transfer.apply(p)

    fit(p, seeking)
    if (p.releasing) {
      const { x, y, z } = muzzle.getWorldPosition(new V())
      p.exit = { x, y, z }
    }
  }
  return { object, nodes, active, pose, snapshot, seek }
}
// Invert the authored smoothstep so the release and recovery follow simulation height.
function phase(x) {
  return 0.5 - Math.sin(Math.asin(1 - 2 * clamp(x, 0, 1)) / 3)
}
export function stance(p, game, live = false, original = false) {
  if (!p.alive) return ['HitReaction', Math.min(1.39, game.seconds - p.outTime)]
  if (p.pose === 'Dive' || p.pose === 'Slide') {
    const dive = p.pose === 'Dive',
      duration = dive ? 0.7 : 0.6
    const elapsed = 1 - p.motion / (dive ? 0.7 : 0.54)
    if (!live && original) return [p.pose, elapsed * duration]
    // Preserve the authored landing, retime the descent to follow Match's rapid eye-height change.
    const h = (1.571 - p.height) / (dive ? 1.161 : 0.927)
    let u = clamp(h, 0, 1)
    if (dive) for (let i = 0; i < 4; i++) u = clamp(h + 0.043 * Math.sin(Math.PI * u), 0, 1)
    return [p.pose, duration * Math.max(phase(u) * 0.62, elapsed)]
  }
  if (p.pose === 'Crouch' || (p.pose === 'Stand' && p.height < 1.55))
    return ['Crouching', (1 + 18 * phase((1.58 - p.height) / 0.72)) / 30]
  if (Math.abs(p.lean) > 0.05)
    return [p.lean * p.hand > 0 ? 'LeanRight' : 'LeanLeft', (2 + 12 * phase(Math.abs(p.lean))) / 30]
  if (!live || game.seconds - p.fired < 0.15) return ['Shooting', Math.max(0, game.seconds - p.fired)]
  if (p.speed > 1.3) return ['Running', (p.stride / 3.15) % (2 / 3)]
  return p.focus ? ['Aiming', 1.1] : ['Idle', (game.seconds + p.id * 0.14) % 3.2]
}
