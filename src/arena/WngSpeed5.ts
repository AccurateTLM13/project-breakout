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
const sp = (t: number) => Math.sign(t) * Math.abs(t) ** bodyPow

// Body elevation: [x, bottom, top, half-width]. Read off the reference, the
// barrel line runs along the TOP of the receiver: the ram/valve stack hangs
// under it, so the body's crest sits barely a barrel radius above the bore
// while the belly drops nearly three. The belly then sweeps up into the nose,
// turning the receiver into a shroud around the barrel's rear. Section
// exponent .78 keeps a machined flat on the flank with a round crest.
const bodyStations: Profile[] = [
  [0, -45, 8, 13.2], [8, -46.5, 8.5, 14.2], [30, -47.5, 9, 14.8],
  [74, -48, 9, 15], [122, -48, 9, 15], [158, -47.5, 8.8, 14.6],
  [196, -46, 8.5, 14], [218, -42, 9, 12.8], [226, -34, 7, 11.4],
  [234, -22, 4, 9.8],
]
const bodyEnd = 234
const bodyPow = .78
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
  const sn = Math.sign(t) * Math.abs(t) ** (1 / bodyPow)
  const sz = Math.pow(Math.max(0, 1 - sn * sn), bodyPow / 2)
  const groove = 2.1 * Math.exp(-(((y + 3) / 3) ** 2)) *
    Math.pow(Math.sin(Math.PI * clamp((x - 8) / (bodyEnd - 16))), .7)
  return s.w * sz - groove * sz
}

function body(b: Builder, accent: string) {
  const g = grid(48, 34, (u, v) => {
    const x = u * bodyEnd, s = bodyAt(x), a = v * tau
    const sz = sp(Math.cos(a))
    const y = s.cy + s.hy * sp(Math.sin(a))
    let z = s.w * sz
    const groove = 2.1 * Math.exp(-(((y + 3) / 3) ** 2)) *
      Math.pow(Math.sin(Math.PI * clamp((x - 8) / (bodyEnd - 16))), .7)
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
  // Rear face: a shallow domed plug with an accent ring, sitting inside the
  // drawn-down tail. The bolt tip exits low, as on the real receiver.
  b.add(new T.CircleGeometry(1, 32).scale(13.6, 27, 1), '#101319', -.4, -18.5, 0, 0, -half, 0)
    .add(new T.CircleGeometry(1, 24).scale(11.4, 23, 1), '#161922', -1.6, -18.5, 0, 0, -half, 0)
    .add(new T.CircleGeometry(1, 20).scale(4.4, 7.4, 1), '#0b0d13', -2.2, -12, 0, 0, -half, 0)
    .add(turned([[-9, 0], [-9, 2.6], [-7.4, 3.9], [-4.6, 3.9], [-3.4, 2.6], [-3.4, 0]], 16), '#c8102e', 0, -27, 0, 0, 0, -half)
  for (const s of sides) {
    // Teardrop eye cover with its Torx screw, ahead of the feedneck.
    plate(b, '#101319', 1.3, .55, [[160, -20], [174, -10, 190, -8], [204, -11],
      [202, -17], [186, -22], [168, -23]], s * 14.3)
    torx(b, 184, -15, s * 14.9, 2.1, s as 1 | -1)
    torx(b, 24, -16, s * 14.2, 2.2, s as 1 | -1)
    // Accent pinstripe running the length of the upper flats.
    const line = (pts: [number, number][], color: string, r: number) =>
      cord(b, color, r, pts.map(([x, y]) => [x, y, s * (bodySideZ(x, y) + .5)]), 20)
    line([[30, -1], [120, 0], [170, -3], [204, -6], [236, -7]], accent, .8)
    line([[16, -9], [90, -9.5], [170, -9.5], [205, -12], [238, -13]], '#2a050c', .7)
    for (const sx of [52, 78, 104])
      plate(b, '#3d060f', .7, .4, [[sx, -20], [sx + 6, -20.5], [sx + 8, -26], [sx + 2, -25.5]], s * 15)
    // Machined lower rail inset separates the stacked tubes.
    plate(b, '#5f0819', 1, .5, [[24, -24], [150, -28], [196, -22], [150, -18], [36, -17]], s * 14.2)
  }
  // Eye-cover band wrapping over the top ahead of the feedneck. Both
  // windings are emitted so the open band reads from either side.
  for (const flip of [0, 1]) b.add(grid(3, 14, (u, v) => {
    const x = 190 + 14 * u, st = bodyAt(x), a = Math.PI * (flip ? .98 - .96 * v : .02 + .96 * v)
    return [x, st.cy + (st.hy + .55) * sp(Math.sin(a)), (st.w + .55) * sp(Math.cos(a))]
  }), '#101319', 0, 0, 0)
}

function barrel(b: Builder) {
  const y = -8
  b.add(turned([[196, 0], [196, 15.4], [208, 16], [213, 14.6], [213, 0]], 28), black, 0, y, 0, 0, 0, -half)
    .add(turned([[211, 0], [211, 12.9], [222, 12.6], [246, 12.3], [252, 13],
      [258, 13], [262, 12.2], [300, 11.8], [318, 12], [324, 12.5], [330, 12.5],
      [334, 11.7], [350, 11.2], [350, 0]], 24), silver, 0, y, 0, 0, 0, -half)
  hexFlat(b, '#aeb6c0', 224, y, 0, 13.2, 9, 'x', 6)
  b.add(turned([[346, 0], [346, 10.4], [360, 10.1], [380, 9.8], [474, 9.4], [498, 9.3],
    [508, 9.9], [515, 10.1], [519, 9.5], [519, 8.1], [511, 8], [511, 0]], 24), '#14161d', 0, y, 0, 0, 0, -half)
    .add(new T.CircleGeometry(7.6, 20), '#05070a', 519.2, y, 0, 0, half, 0)
  for (const a of [.7, 2.3, 3.9, 5.5]) for (let i = 0; i < 7; i++) {
    const t = a + .35 * (i % 2 ? 1 : -1) * (i > 2 ? 1 : 0)
    b.add(new T.CircleGeometry(1.25, 8), '#04060a', 468 + i * 6.6, y + Math.sin(t) * 9.05, Math.cos(t) * 9.05, -t)
  }
}

function feedneck(b: Builder, accent: string) {
  plate(b, red, 23, 1.5, [[152, 1], [160, 8, 176, 10], [194, 9], [202, 3], [198, -4], [156, -4]])
  // One turned stack, as on the reference: a narrow shank that flares into a
  // fat knurled clamp — the clamp is wider than the receiver — and closes in a
  // domed lid. Built as a single solid so the neck never reads as a bolt-on.
  b.add(turned([[6, 0], [6, 8.2], [10, 8.6], [14, 8.9], [18, 9.4], [21, 20.0],
    [24, 21.0], [33, 21.4], [50, 21.4], [53, 20.4], [57, 19.6], [61, 18.4],
    [64, 15.4], [66, 10.4], [67, 4], [67.4, 0]], 28), black, 176, 0, 0)
  knurledRing(b, '#15171f', 176, 38, 0, 21.2, 19, 22, '#05070b')
  b.box('#0d0f14', 196, 42, 0, 13, 5, 7, 1.5, 0, 0, .25)
  b.tube(accent, 176, 52.6, 0, 20.2, 3.2, 0, 0, 20.2, 28)
  torx(b, 176, 42, 21.0, 1.9, 1)
  torx(b, 176, 42, -21.0, 1.9, -1)
}

// A macroline fitting pointing straight down off a grip or ASA underside:
// dark hex nut, bright collar and tapered nipple along -Y.
function downFitting(b: Builder, x: number, y: number, z: number) {
  b.add(turned([[0, 0], [0, 5.6], [1.6, 5.6], [2.2, 4.6], [2.2, 0]], 6), '#12151c', x, y, z, Math.PI, 0, 0)
    .add(turned([[2, 0], [2, 4.6], [3, 4.8], [5, 4.8], [6, 3.4], [9, 3], [9, 0]], 16), silver, x, y, z, Math.PI, 0, 0)
}

function frame(b: Builder, soft: Builder, accent: string) {
  plate(b, '#14171f', 19, 1.5, [[44, -54], [212, -54], [210, -38], [48, -38]])
  // Rear grip: a near-upright paddle with a palm swell, tapered heel and
  // rubber wrap. The reference grip is long: it reaches nearly as far below
  // the bore as the receiver does above it.
  // Frame web: the casting flares off the receiver underside into the grip.
  plate(b, '#1a1d26', 26, 2.5, [
    [50, -44], [232, -44], [228, -58], [120, -62], [82, -74], [56, -68],
  ])
  // Rear tang: the frame's casting runs back under the receiver's tail as a
  // thin shelf, keeping the silhouette full behind the grip to the rear face.
  plate(b, '#1a1d26', 24, 2.2, [
    [2, -46], [56, -46], [63, -56], [62, -67], [10, -67], [0, -57],
  ])
  plate(b, '#161922', 18, 3.4, [
    [54, -52], [47, -72, 46, -94], [26, -176, 24, -198], [20, -214, 36, -222],
    [62, -228, 78, -218], [96, -186, 98, -160], [103, -108, 104, -82],
    [106, -58, 99, -54], [80, -50, 68, -51],
  ])
  plate(soft, '#20232d', 22, 3.6, [
    [60, -58], [53, -76, 52, -96], [32, -176, 31, -196], [26, -208, 40, -216],
    [63, -222, 77, -212], [95, -184, 97, -160], [101, -108, 102, -84],
    [104, -62, 97, -58], [80, -54, 71, -56],
  ])
  for (const s of sides) {
    plate(soft, '#14161c', 1, .6, [[70, -82], [99, -84], [88, -184], [56, -182]], s * 14.8)
    for (const [a, b2, c] of [[[72, -96], [86, -95], [96, -102]], [[68, -118], [82, -117], [92, -124]], [[64, -140], [78, -139], [88, -146]]] as const)
      cord(soft, '#3a3f4c', .9, [[a[0], a[1], s * 14.9], [b2[0], b2[1], s * 14.9], [c[0], c[1], s * 14.9]], 4)
    torx(b, 56, -194, s * 14.0, 2.2, s as 1 | -1)
  }
  for (const [y, fx] of [[-96, 106.6], [-118, 104.9], [-140, 103.2]])
    cord(soft, '#0d0f14', 1.1, [[fx + 1, y, -11], [fx + 3, y - 1.5, 0], [fx + 1, y, 11]], 5)
  plate(b, '#101319', 20, 1.6, [[4, -218], [76, -222], [72, -232], [2, -227]])
  stud(b, 68, -66, 13.4, 3.2)
  stud(b, 98, -74, 13.4, 3.2)
  // Tall open trigger guard: a thin ribbon that springs from the frame rail,
  // drops vertically and sweeps back into the grip. Red blade inside. The
  // reference window is compact — narrower than the foregrip is long.
  plate(b, black, 5.6, .55, [
    [192, -56], [187, -118], [181, -132], [167, -141], [120, -141], [110, -135],
    [110, -126], [156, -127], [172, -118], [176, -100], [178, -56],
  ])
  plate(b, red, 4, .45, [[182, -62], [189, -62], [191, -92], [189, -116], [182, -114], [180, -80]])
  b.tube(black, 185, -63, 0, 2.2, 12, half)
  // Vertical foregrip/regulator ahead of the guard, hung off a bracket that
  // runs forward under the receiver's nose — in the photos it sits ahead of
  // the trigger guard with a window between them. The macroline leaves its
  // base and hangs in a deep loop back to the rear ASA.
  b.oval('#14171f', 233, -112, 0, 11.9, 78, 12.6, 14, 0, 0, .07)
  b.tube('#14171f', 233, -50, 0, 12.4, 16, 0, 0, 12.4, 20)
    .tube('#0a0c11', 244.5, -122, 0, 1.6, 2, 0, half, 1.6, 10)
  downFitting(b, 233, -149, 0)
  // Rear ASA under the heel: its body projects behind the grip's back face,
  // as in the reference, with an on/off knob and the hose returning to it.
  b.add(turned([[-8, 0], [-6, 10.8], [-2, 12.8], [6, 13.8], [58, 13.8], [66, 12.2], [74, 9.6], [78, 0]], 24), black, 0, -226, 0, 0, 0, -half)
    .tube('#1a1e28', 60, -215, 0, 3.2, 10)
  knurledRing(b, '#11141b', 60, -208, 0, 5.6, 8, 12)
  torx(b, 34, -226, 12.4, 2.3, 1)
  torx(b, 34, -226, -12.4, 2.3, -1)
  b.tube(steel, 16, -226, 12.4, 4.2, 2, half, 0, 4.2, 16)
  b.tube(steel, 16, -226, -12.4, 4.2, 2, half, 0, 4.2, 16)
  b.add(new T.CircleGeometry(3.1, 16), '#e8edf0', 16, -226, 13.6)
  b.add(new T.CircleGeometry(3.1, 16), '#e8edf0', 16, -226, -13.6, 0, Math.PI, 0)
  downFitting(b, 34, -234, 0)
  cord(b, '#a30d29', 3.1, [[233, -156, 0], [226, -205, 1], [214, -232, 2], [190, -241, 2], [150, -242, 1], [100, -240, 0], [62, -236, 0]], 28)
  void accent
}

function tank(b: Builder, soft: Builder, accent: string) {
  b.tube(silver, 68, -232, 0, 6, 14, 0, half, 6, 16)
    .tube(onyx, 74, -232, 0, 9, 8, 0, half, 9, 20)
    .tube(accent, 62, -232, 0, 17.3, 15, 0, half, 17.3, 24)
    .tube(steel, 48, -232, 0, 16.8, 12, 0, half, 16.8, 16)
    .tube(steel, 76, -223, 8, 4, 2, half, 0, 4, 16)
  soft.add(turned([[-170, 0], [-169, 10], [-165, 19], [-157, 27], [-147, 34], [-133, 36],
    [-108, 38], [-40, 38], [-16, 38], [3, 36], [20, 33], [29, 28],
    [33, 22], [37, 18], [40, 17], [40, 0]], 24), '#24232b', 0, -232, 0, 0, 0, -half)
  for (const x of [-126, -84, -37, 3]) {
    const r = x === 3 ? 36.6 : x === -126 ? 37.3 : 38.3
    soft.add(turned([[-3, r - 1], [-2, r + .6], [2, r + .6], [3, r - 1]], 24), '#101116', x, -232, 0, 0, 0, -half)
  }
}

const hopperProfile: Profile[] = [
  [48, 80, 104, 2], [52, 76, 112, 17], [60, 66, 122, 26], [74, 58, 132, 35],
  [96, 55, 138, 41], [120, 51, 141, 46], [144, 50, 142, 49], [168, 50, 142, 49],
  [192, 51, 138, 46], [216, 57, 128, 39], [234, 66, 118, 31], [246, 75, 108, 22],
  [254, 84, 98, 12], [257, 94, 94, 3],
]
const seamY = (x: number) => 86 + (x - 162) * .03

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
        const x = 198 + pad + (s > 0 ? u : 1 - u) * (34 - 2 * pad) + v * 6
        return [x, y, s * (reservoirWidth(hopperProfile, x, y) + 1.1 + pad * .25)]
      }), color, 0, 0, 0)
  }
  for (const [x, y] of [[64, 102], [108, 62], [226, 96]])
    stud(b, x, y, reservoirWidth(hopperProfile, x, y), 2.1, steel)
  // Tilted lid with a bright lip, hinge and latch.
  b.add(turned([[-10, 0], [-10, 36], [-4, 40], [1, 41], [3, 38], [3, 0]], 32).scale(.85, 1, .85), '#14161f', 155, 139, 0, 0, 0, .06)
    .add(new T.TorusGeometry(33, .6, 5, 32), '#8f96a5', 155, 141.5, 0, half, 0, .06)
    .box('#14161f', 120, 134, 0, 12, 6, 22, 2, 0, 0, .06)
    .tube('#222634', 192, 130, 0, 3.2, 24, half)
  // Rear control pad: dial, speedo needle and status light.
  b.box('#101218', 52, 92, 0, 10, 36, 36, 4.5)
    .box('#2b2f38', 47, 92, 0, 3, 32, 31, 1.4)
    .box('#0e1016', 45.6, 92, 0, 2.4, 29, 27, 1)
    .tube('#454c58', 44.2, 88, 0, 9, 1.2, 0, half, 9, 28)
    .tube('#1c1e27', 43.2, 88, 0, 7.8, 1.2, 0, half, 7.8, 28)
    .oval('#63e6a8', 44, 100, 0, 1.3, 1.6, 1.6)
    .box('#9aa3ab', 43, 91.5, 0, .7, 5, 1.2)
    .add(new T.TorusGeometry(4.6, .55, 5, 18, 5.05).rotateZ(2.19), '#9aa3ab', 43, 88, 0, 0, -half)
}

function prints(size: number) {
  const { patch, bake } = printSheet()
  patch(0, 0, 1024, 390, (u, v) => {
    const x = 46 + u * 146, y = -24 + 24 * v
    return [x, y, bodySideZ(x, y) + 1.8]
  }, 24, 8)
  patch(0, 400, 400, 410, (u, v) => {
    const px = 64 + 34 * u, py = -166 + 30 * v
    const dx = px - 81, dy = py + 150
    return [67 + dx * .99452 + dy * .10453, -150 - dx * .10453 + dy * .99452, 14.2]
  }, 12, 6)
  patch(413, 401, 600, 350, (u, v) => {
    const t = (u - .5) * 1.7
    return [44 - (96 + (v - .5) * 38), -232 + 38.5 * Math.sin(t), 38.5 * Math.cos(t)]
  }, 24, 6)
  patch(0, 0, 1024, 390, (u, v) => {
    const x = 186 + u * 56, y = 74 + 24 * v
    const z = reservoirWidth(hopperProfile, x, y) + 1.2
    return [162 + (x - 162) * size, 48 + (y - 48) * size, z * size]
  }, 16, 6)
  return bake()
}

interface Template { group: T.Group; smokeBase?: T.BufferGeometry }
const templates = new Map<string, Template>()
const bareTemplates = new Map<string, T.Group>()

function build(accent: string, bare = false) {
  const metal = new Builder(), soft = new Builder(), gloss = new Builder()
  body(metal, accent)
  barrel(metal)
  feedneck(metal, accent)
  frame(metal, soft, accent)
  if (!bare) tank(metal, soft, accent)
  if (!bare) hopper(gloss, accent)
  const group = new T.Group()
  group.name = 'WNG Speed5'
  const { anodized, rubber, smoke } = markerFinishes()
  batch(group, 'Anodized wng', metal.geometry(), anodized)
  batch(group, 'Rubber and neoprene', soft.geometry(), rubber)
  if (!bare) {
    batch(group, 'Smoke', gloss.geometry(), smoke)
    batch(group, 'livery', prints(1), ink('wng', 'WNG Speed5', accent))
  }
  return { group, smokeBase: bare ? undefined : (group.getObjectByName('Smoke') as T.Mesh).geometry }
}

/** Art review only: the bare marker (no loader or air system) for silhouette
 *  scoring against tankless reference photography. Never used in play. */
export function wngSpeed5Bare(accent: string) {
  let group = bareTemplates.get(accent)
  if (!group) {
    group = build(accent, true).group
    bareTemplates.set(accent, group)
  }
  return group.clone()
}

export function wngSpeed5(color: number, size: number) {
  const accent = COLORS[color]
  let t = templates.get(accent)
  if (!t) { t = build(accent); templates.set(accent, t) }
  const model = t.group.clone()
  // Anchor the hopper scale at the feedneck top, in rig space.
  const anchorY = 48 * .0016, anchorZ = (119 - 176) * .0016
  const smokeMesh = model.getObjectByName('Smoke') as T.Mesh
  smokeMesh.geometry = share(t.smokeBase!.clone()
    .scale(size, size, size)
    .translate(0, anchorY * (1 - size), anchorZ * (1 - size)))
  const livery = model.getObjectByName('livery') as T.Mesh
  livery.geometry = share(rigSpace(prints(size)))
  return model
}
