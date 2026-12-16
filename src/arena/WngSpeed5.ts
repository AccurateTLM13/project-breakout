import * as T from 'three'
import { Builder, share } from './model'
import { cord, grid, loft, plate, turned, type Profile } from './sculpt'
import { batch, markerFinishes, printSheet, rigSpace, stud } from './markerStudio'
import { ink, reservoirWidth } from './markerLivery'
import { hexFlat, knurledRing, torx } from './wngHardware'
import { COLORS } from '../sim/content'

// Bespoke WNG Speed5 in the spirit of the classic Angel tube guns: a long,
// low stacked-tube body with a teardrop eye cover, clamped low feedneck,
// 45-degree wrap grip, large open trigger guard, vertical foregrip/reg with
// a macroline loop to the rear ASA, and a long two-piece barrel. Candy-red
// anodizing is fixed; the player's selected color trims rings, pinstripes
// and the tank band. Four shared batches keep the review budget.
const red = '#c0102e', redDark = '#78081f'
const black = '#12141b', onyx = '#1d212b'
const silver = '#c7ccd4', steel = '#8b9bac'
const half = Math.PI / 2, tau = Math.PI * 2, sides = [-1, 1]
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const fade = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t) }
const sp = (t: number) => Math.sign(t) * Math.abs(t) ** .29

// Body elevation: [x, bottom, top, half-width]. The stacked tubes read as
// one low slab, wider through the breech, tapering at both faces.
const bodyStations: Profile[] = [
  [0, -16, 9, 9], [5, -25, 12, 12.5], [24, -28, 13, 14.5], [70, -29, 13, 15],
  [120, -29, 13, 15], [150, -28, 14, 14.5], [180, -27, 14, 14],
  [205, -23, 12, 12], [212, -16, 9, 10],
]
function bodyAt(x: number) {
  const s = bodyStations
  let i = 1
  while (i < s.length - 1 && s[i][0] < x) i++
  const a = s[i - 1], b = s[i], u = clamp((x - a[0]) / (b[0] - a[0]))
  const mix = (j: number) => a[j] + (b[j] - a[j]) * u
  const lo = mix(1), hi = mix(2)
  return { lo, hi, w: mix(3), cy: (lo + hi) / 2, hy: (hi - lo) / 2 }
}
// Side surface height matching the superellipse section, groove included,
// so printed livery hugs the shell.
function bodySideZ(x: number, y: number) {
  const s = bodyAt(x), t = Math.min(1, Math.max(-1, (y - s.cy) / s.hy))
  const sn = Math.sign(t) * Math.abs(t) ** (1 / .29)
  const sz = Math.pow(Math.max(0, 1 - sn * sn), .145)
  const groove = 2.1 * Math.exp(-(((y + 3) / 3) ** 2)) *
    Math.pow(Math.sin(Math.PI * clamp((x - 8) / 196)), .7)
  return s.w * sz - groove * sz
}

function body(b: Builder, accent: string) {
  const g = grid(42, 30, (u, v) => {
    const x = u * 212, s = bodyAt(x), a = v * tau
    const sz = sp(Math.cos(a))
    const y = s.cy + s.hy * sp(Math.sin(a))
    let z = s.w * sz
    const groove = 2.1 * Math.exp(-(((y + 3) / 3) ** 2)) *
      Math.pow(Math.sin(Math.PI * clamp((x - 8) / 196)), .7)
    z -= Math.sign(z) * groove * Math.abs(sz)
    return [x, y, z]
  }, true)
  const pos = g.attributes.position, colors = []
  const base = new T.Color(red), rear = new T.Color('#5f0819'),
    low = new T.Color(redDark), tone = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    tone.copy(base)
      .lerp(rear, fade((64 - x) / 64) * .55)
      .lerp(low, fade((-10 - y) / 18) * .45)
      .multiplyScalar(.88 + .16 * clamp((y + 29) / 42) + (y < -16 ? -.06 : 0))
    colors.push(tone.r, tone.g, tone.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  b.parts.push(g.toNonIndexed())
  // Stepped rear cap and accent ring: the face the view camera lives on.
  b.add(turned([[-9, 0], [-9, 9], [-7, 12.5], [-3, 13.5], [1, 13.5], [1, 0]], 24), black, 0, -4, 0, 0, 0, -half)
    .tube('#0d0f16', -6, -4, 0, 11, 2.4, 0, half, 11, 24)
    .tube(accent, -1.5, -4, 0, 12.8, 2.2, 0, half, 12.8, 24)
    .tube('#05070b', -9.5, -4, 0, 4.6, 1.6, 0, half, 4.6, 6)
    .tube(silver, -10.2, -4, 0, 1.8, .8, 0, half, 1.8, 12)
    // Translucent red bolt tip protruding from the rear face.
    .add(turned([[-16, 0], [-16, 3.5], [-14, 5], [-11, 5], [-10, 3.5], [-10, 0]], 16), '#c8102e', 0, -4, 0, 0, 0, -half)
  for (const s of sides) {
    // Teardrop eye cover with its Torx screw, ahead of the feedneck.
    plate(b, '#101319', 1.3, .55, [[152, -15], [166, -5, 182, -3], [196, -6],
      [194, -12], [178, -17], [160, -18]], s * 14.3)
    torx(b, 176, -10, s * 14.9, 2.1, s as 1 | -1)
    torx(b, 24, -12, s * 14.2, 2.2, s as 1 | -1)
    // Accent pinstripe running the length of the upper flats.
    cord(b, accent, .8, [[30, 4, s * 14.8], [120, 5, s * 15], [170, 3, s * 14.2], [200, -2, s * 12]], 20)
    cord(b, '#2a050c', .7, [[16, -8, s * 14.9], [90, -8.5, s * 15.1], [170, -8, s * 14.3], [205, -10, s * 12.3]], 20)
    for (const sx of [52, 78, 104])
      plate(b, '#3d060f', .7, .4, [[sx, -16], [sx + 6, -16.5], [sx + 8, -22], [sx + 2, -21.5]], s * 15)
    // Machined lower rail inset separates the stacked tubes.
    plate(b, '#5f0819', 1, .5, [[24, -20], [150, -24], [196, -18], [150, -14], [36, -13]], s * 14.2)
  }
  // Eye-cover band wrapping over the top ahead of the feedneck. Both
  // windings are emitted so the open band reads from either side.
  for (const flip of [0, 1]) b.add(grid(3, 14, (u, v) => {
    const x = 165 + 14 * u, st = bodyAt(x), a = Math.PI * (flip ? .98 - .96 * v : .02 + .96 * v)
    return [x, st.cy + (st.hy + .55) * sp(Math.sin(a)), (st.w + .55) * sp(Math.cos(a))]
  }), '#101319', 0, 0, 0)
}

function barrel(b: Builder) {
  const y = -3
  b.add(turned([[196, 0], [196, 13.6], [208, 14.2], [213, 13], [213, 0]], 28), black, 0, y, 0, 0, 0, -half)
    .add(turned([[211, 0], [211, 11.5], [222, 11.2], [246, 10.9], [252, 11.6],
      [258, 11.6], [262, 10.8], [300, 10.4], [318, 10.6], [324, 11.1], [330, 11.1],
      [334, 10.3], [350, 9.9], [350, 0]], 24), silver, 0, y, 0, 0, 0, -half)
  hexFlat(b, '#aeb6c0', 224, y, 0, 11.7, 9, 'x', 6)
  b.add(turned([[346, 0], [346, 9.4], [360, 9.1], [380, 8.9], [498, 8.4], [524, 8.3],
    [534, 8.9], [541, 9.1], [545, 8.5], [545, 7.1], [537, 7], [537, 0]], 24), '#14161d', 0, y, 0, 0, 0, -half)
    .add(new T.CircleGeometry(6.8, 20), '#05070a', 545.2, y, 0, 0, half, 0)
  for (const a of [.7, 2.3, 3.9, 5.5]) for (let i = 0; i < 7; i++) {
    const t = a + .35 * (i % 2 ? 1 : -1) * (i > 2 ? 1 : 0)
    b.add(new T.CircleGeometry(1.15, 8), '#04060a', 490 + i * 6.8, y + Math.sin(t) * 8.15, Math.cos(t) * 8.15, -t)
  }
}

function feedneck(b: Builder, accent: string) {
  plate(b, red, 23, 1.5, [[126, 9], [134, 15, 150, 17], [168, 16], [176, 10], [172, 3], [130, 3]])
  b.tube(black, 150, 15, 0, 13.2, 9, 0, 0, 13.2, 24)
    .add(turned([[15, 0], [15, 11.6], [21, 12.2], [23, 11.6], [31, 11.6], [33, 12.2], [42, 11.6], [42, 0]], 24), black, 150, 0, 0)
  knurledRing(b, '#15171f', 150, 40, 0, 13.8, 9, 18, '#05070b')
  b.box('#0d0f14', 164, 41, 0, 12, 4.5, 7, 1.5, 0, 0, .25)
  b.tube(accent, 150, 46.8, 0, 12.4, 2.6, 0, 0, 12.4, 24)
    .tube(black, 150, 50, 0, 10.6, 10, 0, 0, 10.6, 20)
  torx(b, 150, 40, 13.3, 1.7, 1)
  torx(b, 150, 40, -13.3, 1.7, -1)
}

// A macroline fitting pointing straight down off a grip or ASA underside:
// dark hex nut, bright collar and tapered nipple along -Y.
function downFitting(b: Builder, x: number, y: number, z: number) {
  b.add(turned([[0, 0], [0, 5.6], [1.6, 5.6], [2.2, 4.6], [2.2, 0]], 6), '#12151c', x, y, z, Math.PI, 0, 0)
    .add(turned([[2, 0], [2, 4.6], [3, 4.8], [5, 4.8], [6, 3.4], [9, 3], [9, 0]], 16), silver, x, y, z, Math.PI, 0, 0)
}

function frame(b: Builder, soft: Builder, accent: string) {
  plate(b, '#14171f', 19, 1.5, [[14, -37], [210, -37], [206, -27], [18, -27]])
  // 45-degree rear grip: metal spine, rubber wrap, paneled sides.
  plate(b, '#161922', 18, 2, [[56, -29], [115, -41], [77, -151], [23, -139], [50, -69], [58, -42]])
  plate(soft, '#20232d', 22, 2.4, [[63, -38], [108, -48], [75, -143], [32, -134], [57, -65]])
  for (const s of sides) {
    plate(soft, '#14161c', 1, .6, [[63, -54], [97, -61], [73, -132], [40, -125]], s * 12.6)
    for (const [a, b2, c] of [[[65, -66], [81, -66], [91, -72]], [[61, -86], [77, -85], [87, -92]], [[56, -105], [73, -105], [83, -111]]] as const)
      cord(soft, '#3a3f4c', .9, [[a[0], a[1], s * 13.6], [b2[0], b2[1], s * 13.6], [c[0], c[1], s * 13.6]], 4)
    torx(b, 54, -134, s * 12.9, 2.2, s as 1 | -1)
  }
  for (const [y, fx] of [[-70, 99.4], [-92, 91.7], [-114, 84.1]])
    cord(soft, '#0d0f14', 1.1, [[fx + 1, y, -11], [fx + 3, y - 1.5, 0], [fx + 1, y, 11]], 5)
  plate(b, '#101319', 20, 1.6, [[21, -138], [78, -150], [77, -170], [17, -157]])
  stud(b, 68, -48, 13.4, 3.2)
  stud(b, 98, -54, 13.4, 3.2)
  // Large open trigger guard as one ribbon, with a red blade inside.
  plate(b, black, 5.6, .55, [
    [112, -44], [100, -79], [95, -96], [127, -101], [158, -101], [161, -97],
    [165, -70], [163, -44], [154, -44], [155, -71], [151, -88], [129, -90],
    [108, -83], [104, -52],
  ])
  plate(b, red, 4, .45, [[129, -45], [133, -45], [137, -70], [135.5, -87], [132, -85], [129, -62]])
  b.tube(black, 130, -47, 0, 2.2, 12, half)
  // Vertical foregrip ahead of the guard; the macroline leaves its base.
  b.oval('#14171f', 174, -73, 0, 11.5, 39, 12.5, 14, 0, 0, .07)
  b.tube('#14171f', 174, -36, 0, 11.5, 10, 0, 0, 11.5, 20)
    .tube('#0a0c11', 185.5, -80, 0, 1.6, 2, 0, half, 1.6, 10)
  downFitting(b, 174, -113, 0)
  // Rear ASA with on/off knob; hose returns to its underside.
  b.add(turned([[16, 0], [19, 11.5], [28, 13.4], [76, 13.4], [86, 12], [93, 9.5], [95, 0]], 24), black, 0, -169, 0, 0, 0, -half)
    .tube('#1a1e28', 84, -158, 0, 3.2, 10)
  knurledRing(b, '#11141b', 84, -151, 0, 5.6, 8, 12)
  torx(b, 52, -169, 12.6, 2.3, 1)
  torx(b, 52, -169, -12.6, 2.3, -1)
  b.tube(steel, 30, -169, 12.6, 4.2, 2, half, 0, 4.2, 16)
  b.tube(steel, 30, -169, -12.6, 4.2, 2, half, 0, 4.2, 16)
  b.add(new T.CircleGeometry(3.1, 16), '#e8edf0', 30, -169, 13.8)
  b.add(new T.CircleGeometry(3.1, 16), '#e8edf0', 30, -169, -13.8, 0, Math.PI, 0)
  downFitting(b, 60, -180, 0)
  cord(b, '#a30d29', 3.1, [[174, -120, 0], [173, -148, 1], [170, -174, 2], [126, -190, 2], [86, -190, 1], [66, -185, 0]], 28)
  void accent
}

function tank(b: Builder, soft: Builder, accent: string) {
  b.tube(silver, 6, -169, 0, 6, 14, 0, half, 6, 16)
    .tube(onyx, 12, -169, 0, 9, 8, 0, half, 9, 20)
    .tube(accent, 0, -169, 0, 17.3, 15, 0, half, 17.3, 24)
    .tube(steel, -14, -169, 0, 16.8, 12, 0, half, 16.8, 16)
    .tube(steel, 14, -160, 8, 4, 2, half, 0, 4, 16)
  soft.add(turned([[-232, 0], [-231, 10], [-227, 19], [-219, 27], [-209, 34], [-195, 36],
    [-170, 38], [-102, 38], [-78, 38], [-59, 36], [-42, 33], [-33, 28],
    [-29, 22], [-25, 18], [-22, 17], [-22, 0]], 24), '#24232b', 0, -169, 0, 0, 0, -half)
  for (const x of [-188, -146, -99, -59]) {
    const r = x === -59 ? 36.6 : x === -188 ? 37.3 : 38.3
    soft.add(turned([[-3, r - 1], [-2, r + .6], [2, r + .6], [3, r - 1]], 24), '#101116', x, -169, 0, 0, 0, -half)
  }
}

const hopperProfile: Profile[] = [
  [36, 80, 104, 2], [40, 76, 112, 17], [48, 66, 122, 26], [62, 58, 132, 35],
  [84, 55, 138, 41], [108, 51, 141, 46], [132, 50, 142, 49], [156, 50, 142, 49],
  [180, 51, 138, 46], [204, 57, 128, 39], [222, 66, 118, 31], [234, 75, 108, 22],
  [242, 84, 98, 12], [245, 94, 94, 3],
]
const seamY = (x: number) => 86 + (x - 150) * .03

function hopper(b: Builder, accent: string) {
  // Low segment count + flat normals give the faceted Halo-style shell.
  const g = loft(hopperProfile, .8, 18)
  const pos = g.attributes.position, colors = [], tone = new T.Color()
  const upper = new T.Color('#41465a'), base = new T.Color('#171923')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    tone.copy(base).lerp(upper, fade((y - seamY(x) + 2) / 12))
      .multiplyScalar(.8 + .3 * fade((y - 52) / 80))
    const band = fade((y - 74) / 12) * fade((seamY(x) - y) / 5)
    tone.multiplyScalar(1 + band * (1 + .6 * Math.sin(x * .09)) * fade((245 - x) / 35) * .8)
    colors.push(tone.r, tone.g, tone.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  b.parts.push(flat)
  for (const s of sides) {
    const line = (offset: number) => hopperProfile.slice(1, -1).map(([x]) => {
      const y = seamY(x) + offset
      return [x, y, s * reservoirWidth(hopperProfile, x, y)]
    })
    cord(b, '#0a0b12', 1.05, line(0), 32)
    cord(b, accent, .5, line(1.8), 32)
    cord(b, '#4a5064', .5, line(-1.8), 32)
    for (const [pad, color] of [[0, '#0a0b13'], [1.8, '#2a2d3c'], [3.6, '#161a26']] as const)
      b.add(grid(7, 4, (u, v) => {
        const y = 64 + pad + v * (20 - pad * 2)
        const x = 186 + pad + (s > 0 ? u : 1 - u) * (34 - 2 * pad) + v * 6
        return [x, y, s * (reservoirWidth(hopperProfile, x, y) + 1.1 + pad * .25)]
      }), color, 0, 0, 0)
  }
  for (const [x, y] of [[52, 102], [96, 62], [214, 96]])
    stud(b, x, y, reservoirWidth(hopperProfile, x, y), 2.1, steel)
  // Tilted lid with a bright lip, hinge and latch.
  b.add(turned([[-10, 0], [-10, 36], [-4, 40], [1, 41], [3, 38], [3, 0]], 32).scale(.85, 1, .85), '#14161f', 143, 139, 0, 0, 0, .06)
    .add(new T.TorusGeometry(33, .6, 5, 32), '#8f96a5', 143, 141.5, 0, half, 0, .06)
    .box('#14161f', 108, 134, 0, 12, 6, 22, 2, 0, 0, .06)
    .tube('#222634', 180, 130, 0, 3.2, 24, half)
  // Rear control pad: dial, speedo needle and status light.
  b.box('#101218', 40, 92, 0, 10, 36, 36, 4.5)
    .box('#2b2f38', 35, 92, 0, 3, 32, 31, 1.4)
    .box('#0e1016', 33.6, 92, 0, 2.4, 29, 27, 1)
    .tube('#454c58', 32.2, 88, 0, 9, 1.2, 0, half, 9, 28)
    .tube('#1c1e27', 31.2, 88, 0, 7.8, 1.2, 0, half, 7.8, 28)
    .oval('#63e6a8', 32, 100, 0, 1.3, 1.6, 1.6)
    .box('#9aa3ab', 31, 91.5, 0, .7, 5, 1.2)
    .add(new T.TorusGeometry(4.6, .55, 5, 18, 5.05).rotateZ(2.19), '#9aa3ab', 31, 88, 0, 0, -half)
}

function prints(size: number) {
  const { patch, bake } = printSheet()
  patch(0, 0, 1024, 390, (u, v) => {
    const x = 46 + u * 146, y = -24 + 24 * v
    return [x, y, bodySideZ(x, y) + 1.8]
  }, 24, 8)
  patch(0, 400, 400, 410, (u, v) => {
    const px = 58 + 36 * u, py = -133 + 30 * v
    const dx = px - 85, dy = py + 43
    return [85 + dx * .97815 + dy * .20791, -43 - dx * .20791 + dy * .97815, 14.2]
  }, 12, 6)
  patch(413, 401, 600, 350, (u, v) => {
    const t = (u - .5) * 1.7
    return [-18 - (96 + (v - .5) * 38), -169 + 38.5 * Math.sin(t), 38.5 * Math.cos(t)]
  }, 24, 6)
  patch(0, 0, 1024, 390, (u, v) => {
    const x = 174 + u * 56, y = 74 + 24 * v
    const z = reservoirWidth(hopperProfile, x, y) + 1.2
    return [150 + (x - 150) * size, 48 + (y - 48) * size, z * size]
  }, 16, 6)
  return bake()
}

interface Template { group: T.Group; smokeBase: T.BufferGeometry }
const templates = new Map<string, Template>()

function build(accent: string) {
  const metal = new Builder(), soft = new Builder(), gloss = new Builder()
  body(metal, accent)
  barrel(metal)
  feedneck(metal, accent)
  frame(metal, soft, accent)
  tank(metal, soft, accent)
  hopper(gloss, accent)
  const group = new T.Group()
  group.name = 'WNG Speed5'
  const { anodized, rubber, smoke } = markerFinishes()
  batch(group, 'Anodized wng', metal.geometry(), anodized)
  batch(group, 'Rubber and neoprene', soft.geometry(), rubber)
  batch(group, 'Smoke', gloss.geometry(), smoke)
  batch(group, 'livery', prints(1), ink('wng', 'WNG Speed5', accent))
  return { group, smokeBase: (group.getObjectByName('Smoke') as T.Mesh).geometry }
}

export function wngSpeed5(color: number, size: number) {
  const accent = COLORS[color]
  let t = templates.get(accent)
  if (!t) { t = build(accent); templates.set(accent, t) }
  const model = t.group.clone()
  // Anchor the hopper scale at the feedneck top, in rig space.
  const anchorY = 48 * .0016, anchorZ = (119 - 150) * .0016
  const smokeMesh = model.getObjectByName('Smoke') as T.Mesh
  smokeMesh.geometry = share(t.smokeBase.clone()
    .scale(size, size, size)
    .translate(0, anchorY * (1 - size), anchorZ * (1 - size)))
  const livery = model.getObjectByName('livery') as T.Mesh
  livery.geometry = share(rigSpace(prints(size)))
  return model
}
