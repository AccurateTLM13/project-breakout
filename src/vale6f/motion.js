import kinematicsUrl from './kinematics.vpk?url'
import { fetchPacked, unshuffleF32 } from './codec.js'
import { M, V, Q } from './math.js'
import { contacts } from './contacts.js'
import { exchange } from './exchange.js'
import { DT } from '../sim/content'
import { bore } from './bore.js'
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0)
let rig, bind, ready
export function prepareRules() {
  if (!ready) {
    ready = fetchPacked(kinematicsUrl).then(({ meta, bin }) => {
      let off = 0
      const take = (count) => {
        const arr = unshuffleF32(bin, off, count)
        off += count * 4
        return arr
      }
      const bindF = take(meta.counts.bind)
      const rotF = take(meta.counts.rot)
      const posF = take(meta.counts.pos)
      const timeF = take(meta.counts.time)
      bind = Array.from({ length: meta.counts.bind / 16 }, (_, i) => {
        const m = new M()
        m.elements.set(bindF.subarray(i * 16, i * 16 + 16))
        return m
      })
      const decoded = {}
      for (const [id, [kind, start, count]] of Object.entries(meta.dataMap)) {
        if (kind === 0) {
          decoded[id] = Array.from({ length: count }, (_, i) => {
            const q = new Q()
            q.copy([rotF[start + i * 4], rotF[start + i * 4 + 1], rotF[start + i * 4 + 2], rotF[start + i * 4 + 3]])
            return q
          })
        } else if (kind === 1) {
          decoded[id] = Array.from({ length: count }, (_, i) =>
            new V(posF[start + i * 3], posF[start + i * 3 + 1], posF[start + i * 3 + 2]),
          )
        } else {
          decoded[id] = timeF.subarray(start, start + count)
        }
      }
      for (const clip of Object.values(meta.clips))
        for (const track of clip.tracks) {
          track.times = decoded[track.input]
          track.keys = decoded[track.output]
        }
      rig = meta
    }).catch((err) => {
      ready = null
      throw err
    })
  }
  return ready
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
  const clipNames = Object.keys(rig.clips)
  const clipIds = new Map(clipNames.map((n, i) => [n, i]))
  const times = new Map(),
    tmpQ = new Q(),
    tmpV = new V(),
    svBefore = new V(),
    svFwd = new V(),
    svAxis = new V(),
    svHead = new V(),
    svErr = new V(),
    svTip = new V(),
    svMuz = new V(),
    sqAlign = new Q(),
    sqBlend = new Q(),
    smInv = new M()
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
  // Pack active clip state into a caller-supplied number array for compact
  // replay storage (avoids per-tick per-player object & string allocations).
  function packInto(p, out) {
    out.push(p.releasing ? 1 : 0, active.size)
    for (const [name, weight] of active) out.push(clipIds.get(name), weight, times.get(name))
    return transfer.snapshot()
  }
  function unpackFrom(p, buf, off, savedTransfer) {
    p.releasing = buf[off++] === 1
    const count = buf[off++]
    active.clear()
    times.clear()
    for (let i = 0; i < count; i++) {
      const name = clipNames[buf[off++]]
      active.set(name, buf[off++])
      times.set(name, buf[off++])
    }
    transfer.seek(savedTransfer)
    p.exit = undefined
    solve(p, true)
    return off
  }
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
    for (let j = 0; j < shoulders.length; j++) shoulders[j].position.copy(rest[j])
    mix()
    const offset = (active.get('Crouching') || 0) * 0.65 * p.lean
    object.position.set(p.x + offset * Math.cos(p.yaw), 0, p.z + offset * Math.sin(p.yaw))
    object.quaternion.setFromAxisAngle(Y, Math.PI - p.yaw)
    object.scale.x = p.hand

    // Rotate the complete upper body, keeping both hands locked to the marker.
    const aim = p.releasing
      ? 1
      : 1 -
        ((active.get('Running') || 0) +
          (active.get('Dive') || 0) +
          (active.get('Slide') || 0) +
          (active.get('Idle') || 0) +
          (active.get('HitReaction') || 0))
    if (aim > 0.0001) {
      const head = skull
      const before = head.getWorldPosition(svBefore)
      svFwd.set(
        Math.sin(p.yaw) * Math.cos(p.pitch),
        Math.sin(p.pitch),
        -Math.cos(p.yaw) * Math.cos(p.pitch),
      )
      chest.parent.updateWorldMatrix(true, false)
      smInv.elements.set(chest.parent.matrixWorld.elements)
      smInv.invert()
      muzzle.updateWorldMatrix(true, false)
      svAxis.copy(X).transformDirection(muzzle.matrixWorld).transformDirection(smInv)
      svFwd.transformDirection(smInv)
      sqAlign.setFromUnitVectors(svAxis, svFwd)
      sqBlend.copy([0, 0, 0, 1]).slerp(sqAlign, aim)
      chest.quaternion.premultiply(sqBlend)
      // Pitch about the head to avoid displacing the mask behind cover.
      const headPos = head.getWorldPosition(svHead)
      before.sub(headPos)
      object.position.add(before)
      // Set the two shoulder origins together to preserve the support hand on the grip.
      const { tip } = bore(p)
      svTip.copy(tip)
      svMuz.copy(muzzle.getWorldPosition(svHead))
      svErr.copy(svTip).sub(svMuz)
      smInv.elements.set(chest.matrixWorld.elements)
      smInv.invert()
      svErr.transformDirection(smInv, false)
      if (svErr.norm() > 0.13 * aim) {
        svErr.normalize()
        svErr.set(svErr.x * 0.13 * aim, svErr.y * 0.13 * aim, svErr.z * 0.13 * aim)
      }
      for (let j = 0; j < shoulders.length; j++) shoulders[j].position.add(svErr)
    }
    object.updateMatrixWorld(true)
    transfer.apply(p)

    fit(p, seeking)
    if (p.releasing) {
      const { x, y, z } = muzzle.getWorldPosition(svMuz)
      p.exit = { x, y, z }
    }
  }
  return { object, nodes, active, pose, snapshot, seek, packInto, unpackFrom }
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
