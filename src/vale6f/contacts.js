import { V as Vector3 } from './math.js'
// Double-buffer world samples. Match calls this once after separation, before paint advances.
export function contacts(object, muzzle) {
  const bone = (name) => object.getObjectByName(name)
  const points = [],
    links = []
  function point(node, x = 0, y = 0, z = 0) {
    const local = new Vector3(x, y, z),
      world = new Vector3()
    points.push(() => world.copy(local).applyMatrix4(node.matrixWorld))
    return world
  }
  function chain(a, b, n, r, end = r) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1)
      links.push({ a, b, t, r: r + (end - r) * t })
    }
  }
  const head = point(bone('head'), 0, 0.09, 0),
    hip = point(bone('pelvis')),
    neck = point(bone('neck'))
  chain(head, head, 1, 0.161)
  chain(hip, neck, 5, 0.204, 0.166)
  for (const side of ['L', 'R']) {
    const joint = (name) => point(bone(name + side))
    const thigh = joint('thigh'),
      knee = joint('shin'),
      foot = joint('foot')
    chain(thigh, knee, 4, 0.141, 0.119)
    chain(knee, foot, 4, 0.116, 0.09)
    chain(foot, point(bone('foot' + side), 0, 0.168, 0), 3, 0.084)
    const arm = joint('upper_arm'),
      elbow = joint('forearm'),
      hand = joint('hand')
    chain(arm, elbow, 4, 0.111, 0.087)
    chain(elbow, hand, 4, 0.088, 0.072)
    chain(hand, joint('middle1'), 2, 0.066)
  }
  chain(point(muzzle, -0.018), point(muzzle, -0.33), 8, 0.026, 0.035)
  chain(point(muzzle, -0.36), point(muzzle, -0.68), 5, 0.062, 0.078)
  chain(point(muzzle, -0.46, 0.13), point(muzzle, -0.6, 0.13), 3, 0.084)
  // The pod harness is weighted entirely to the pelvis.
  const skeleton = object.skeleton ?? object.getObjectByName('Uniform').children[0].skeleton
  function rest(name, x, y, z) {
    const b = bone(name),
      v = new Vector3(x, z, -y).applyMatrix4(skeleton.boneInverses[skeleton.bones.indexOf(b)])
    return point(b, v.x, v.y, v.z)
  }
  for (const x of [-0.092, 0, 0.092]) {
    chain(rest('pelvis', x, 0.158, 0.937), rest('pelvis', x, 0.158, 1.092), 3, 0.071)
  }
  for (const s of [-1, 1]) {
    const suffix = s === 1 ? 'L' : 'R'
    const ribs = rest('chest', s * 0.088, 0, 1.302)
    chain(ribs, ribs, 1, 0.123)
    const heel = rest('foot' + suffix, s * 0.166, 0.041, 0.055)
    chain(heel, heel, 1, 0.066)
    const pad = rest('shin' + suffix, s * 0.138, -0.08, 0.453)
    chain(pad, pad, 1, 0.084)
  }
  // Local coordinates on the rigid loader, regulator and rear air bottle.
  const kit = bone('Marker')
  chain(point(kit, 0.045, 0.115), point(kit, 0.108, 0.115), 2, 0.066)
  chain(point(kit, 0.09, -0.05), point(kit, 0.09, -0.113), 2, 0.038)
  chain(point(kit, -0.164, -0.126), point(kit, -0.303, -0.126), 4, 0.064)
  for (const s of [-1, 1]) {
    const side = s === 1 ? 'L' : 'R'
    function pad(joint, x, y, z, r) {
      const v = rest(joint, s * x, -z, y)
      chain(v, v, 1, r)
    }
    // The underarm fabric spans the chest and the upper arm.
    const body = rest('chest', s * 0.162, 0.075, 1.304)
    const sleeve = rest('upper_arm' + side, s * 0.185, 0.075, 1.304)
    const seam = new Vector3()
    points.push(() => seam.lerpVectors(body, sleeve, 0.48))
    chain(seam, seam, 1, 0.068)
    pad('pelvis', 0.163, 1.071, 0.012, 0.061)
    pad('spine', 0.14, 1.13, 0, 0.092)
    pad('thigh' + side, 0.113, 0.665, -0.043, 0.094)
    pad('shin_bend' + side, 0.132, 0.523, 0.112, 0.056)
    pad('chest', 0.127, 1.295, -0.044, 0.087)
    pad('chest', 0.136, 1.244, 0.044, 0.086)
    pad('chest', 0.094, 1.375, -0.066, 0.078)
    pad('upper_arm' + side, 0.224, 1.28, -0.041, 0.087)
    pad('thigh' + side, 0.13, 0.579, 0.081, 0.086)
    pad('thigh_bend' + side, 0.075, 0.754, -0.057, 0.076)
    pad('shin' + side, 0.162, 0.171, 0, 0.105)
    pad('forearm' + side, 0.351, 1.035, 0.075, 0.071)
  }
  // Left/right limbs, outer pods, padding and seams exchange indices on mirroring.
  const pairs = []
  for (const [first, other, n] of [
    [6, 27, 21],
    [64, 70, 3],
    [73, 76, 3],
    [87, 100, 13],
  ])
    for (let i = 0; i < n; i++) pairs.push([first + i, other + i])
  const buffer = () => links.map(({ r }) => ({ x: 0, y: 0, z: 0, r }))
  let current = buffer(),
    previous = buffer(),
    owner,
    hand
  return (p, seeking = false) => {
    for (const update of points) update()
    ;[previous, current] = [current, previous]
    if (!seeking && owner === p && hand !== p.hand) {
      for (const [a, b] of pairs) [previous[a], previous[b]] = [previous[b], previous[a]]
    }
    for (let i = 0; i < links.length; i++) {
      const { a, b, t } = links[i],
        v = current[i]
      v.x = a.x + (b.x - a.x) * t
      v.y = a.y + (b.y - a.y) * t
      v.z = a.z + (b.z - a.z) * t
      // A seek is a cut. Never sweep contacts from the last displayed frame.
      if (seeking || owner !== p) Object.assign(previous[i], v)
    }
    owner = p
    hand = p.hand
    p.fitted = { shapes: current, previousCenters: previous }
    return current
  }
}
