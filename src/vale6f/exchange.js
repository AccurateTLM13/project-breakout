import { M, Q, V } from './math.js'
const mirror = new M().makeScale(-1, 1, 1),
  sideFlip = new M().makeScale(1, 1, -1)
const pos = (m) => new V().setFromMatrixPosition(m)
const rot = (m) => new Q().setFromRotationMatrix(new M().extractRotation(m))
// Lateral displacement keys in marker space, millimeters. Index zero is the
// tenth tick of the transfer. The two hands pass on opposite sides of the guard.
const clearanceKeys = [
  [7, 7, 7, 18, 38, 58, 60, 48, 30, 10, 0],
  [0, 23, 42, 44, 43, 21, 0],
]
const smooth = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t))
const local = (node, world) => {
  const m = node.parent.matrixWorld.clone().invert().multiply(world)
  m.decompose(node.position, node.quaternion, node.scale)
  node.updateMatrixWorld(true)
}
// Preserve both segment lengths and the current elbow bend plane.
function reach(arm, fore, hand, target, wrist) {
  const a = pos(arm.matrixWorld),
    b = pos(fore.matrixWorld),
    c = pos(hand.matrixWorld)
  const upper = b.clone().sub(a),
    lower = c.clone().sub(b)
  const u = upper.norm(),
    v = lower.norm(),
    axis = target.clone().sub(a)
  const d = Math.min(u + v - 0.0001, Math.max(Math.abs(u - v) + 0.0001, axis.norm()))
  axis.normalize()
  const along = (u * u - v * v + d * d) / (2 * d)
  const pole = upper.clone().addScaledVector(axis, -upper.dot(axis)).normalize()
  const elbow = a
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, u * u - along * along)))
  const turn = (joint, from, to) => {
    const q = new Q().setFromUnitVectors(from.normalize(), to.normalize())
    const parent = rot(joint.parent.matrixWorld)
    joint.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent))
    joint.updateMatrixWorld(true)
  }
  turn(arm, upper, elbow.clone().sub(a))
  turn(fore, pos(hand.matrixWorld).sub(elbow), a.addScaledVector(axis, d).sub(elbow))
  hand.quaternion.copy(rot(fore.matrixWorld).invert().multiply(wrist))
  hand.updateMatrixWorld(true)
}
export function exchange(object) {
  const kit = object.getObjectByName('Marker'),
    skeleton = object.skeleton ?? object.getObjectByName('Uniform').children[0].skeleton
  const bones = skeleton.bones,
    named = (name) => object.getObjectByName(name)
  const bind = new Map(bones.map((b, i) => [b, skeleton.boneInverses[i]]))
  const nodes = bones.filter((b) => b.name !== 'marker')
  const arms = ['L', 'R'].map((s) => ['upper_arm', 'forearm', 'hand'].map((k) => named(k + s)))
  let owner,
    hand,
    frame = 0,
    start,
    restore = []
  function before(p) {
    if (owner !== p) start = null
    else if (hand !== p.hand) {
      const inv = object.matrixWorld.clone().invert()
      const pose = new Map()
      // Re-express the outgoing pose in the incoming side's rest axes.
      for (const b of nodes) {
        const opposite = named(b.name.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L')))
        pose.set(
          b,
          mirror
            .clone()
            .multiply(inv)
            .multiply(opposite.matrixWorld)
            .multiply(bind.get(opposite))
            .multiply(mirror)
            .multiply(bind.get(b).clone().invert()),
        )
        // Preserve joint centers, not the translation offset of asymmetric rest bones.
        pose.get(b).setPosition(pos(opposite.matrixWorld).applyMatrix4(inv).applyMatrix4(mirror))
      }
      const marker = mirror.clone().multiply(inv).multiply(kit.matrixWorld).multiply(sideFlip)
      start = {
        marker,
        wrists: arms.map((arm) => pose.get(arm[2])),
        local: nodes.map((b) => (pose.get(b.parent) || new M()).clone().invert().multiply(pose.get(b))),
      }
      frame = 0
    }
    owner = p
    hand = p.hand
    undo()
  }
  function undo() {
    for (const [node, p, q, s] of restore) {
      node.position.copy(p)
      node.quaternion.copy(q)
      node.scale.copy(s)
    }
    restore = []
  }
  function apply(p) {
    if (!start) return
    const t = ++frame / 30
    if (t >= 1) {
      start = null
      return
    }
    restore = [...nodes, kit].map((n) => [n, n.position.clone(), n.quaternion.clone(), n.scale.clone()])
    const inv = object.matrixWorld.clone().invert()
    const end = inv.clone().multiply(kit.matrixWorld)
    const wrists = arms.map(([, , b]) => inv.clone().multiply(b.matrixWorld))
    const w = smooth(t),
      lift = Math.sin(Math.PI * t) ** 2
    const place = pos(start.marker).lerp(pos(end), w)
    place.y -= 0.094 * lift
    place.z -= 0.048 * lift
    const q = rot(start.marker).slerp(rot(end), w)
    // Roll around the bore so firing during a transfer never needs to undo a pitch dip.
    q.multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -0.115 * lift))
    if (p.releasing) {
      const forward = new V(1, 0, 0).applyQuaternion(rot(end))
      q.premultiply(new Q().setFromUnitVectors(new V(1, 0, 0).applyQuaternion(q), forward))
    }
    const marker = new M().compose(place, q, new V(1, 1, 1))
    const phase = [smooth((t - 0.43) / 0.51), smooth((t - 0.04) / 0.5)]
    for (let i = 0; i < nodes.length; i++) {
      const b = nodes[i],
        m = start.local[i]
      const weight = /^(index|middle|ring|little|thumb)/.test(b.name)
        ? phase[b.name.endsWith('R') ? 1 : 0]
        : w
      b.position.lerp(pos(m), 1 - weight)
      b.quaternion.slerp(rot(m), 1 - weight)
    }
    // Solve in the same unreflected model coordinates as the wrist goals.
    const placement = object.position.clone(),
      rotation = object.quaternion.clone(),
      scale = object.scale.clone()
    object.position.set(0, 0, 0)
    object.quaternion.identity()
    object.scale.setScalar(1)
    object.updateMatrixWorld(true)
    for (let i = 0; i < arms.length; i++) {
      const arm = arms[i],
        from = start.wrists[i]
      // Incoming trigger hand moves first. The other hand follows underneath.
      const r = phase[i]
      const a = start.marker.clone().invert().multiply(from),
        b = end.clone().invert().multiply(wrists[i])
      const at = pos(a).lerp(pos(b), r)
      const clearance = Math.sin(Math.PI * r) ** 2
      at.y -= clearance * (i ? 0.028 : 0.07)
      at.z += (i ? 0.062 : -0.062) * clearance
      // Marker-local side clearance as curled fingertips pass the trigger guard.
      const offset = clearanceKeys[i]
      at.z += (i ? 1 : -1) * offset[Math.max(0, Math.min(offset.length - 1, frame - 10))] * 0.001
      // Support the side of the trigger frame until the departing fingertips clear.
      if (i && (frame === 14 || frame === 15)) at.x += 0.012
      at.applyMatrix4(marker)
      const wrist = q.clone().multiply(rot(a).slerp(rot(b), r))
      reach(...arm, at, wrist)
    }
    local(kit, marker)
    object.position.copy(placement)
    object.quaternion.copy(rotation)
    object.scale.copy(scale)
    object.updateMatrixWorld(true)
  }
  // The outgoing matrices are immutable for the entire transfer. Keep one
  // set per swap, independent of the live skeleton and the last seek.
  function snapshot() {
    return start ? { start, frame } : null
  }
  function seek(saved) {
    undo()
    start = saved?.start
    frame = saved ? saved.frame - 1 : 0 // apply advances before solving
  }
  return { before, apply, snapshot, seek }
}
