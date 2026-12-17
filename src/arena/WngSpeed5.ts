import * as T from 'three'
import { Builder, share } from './model'
import { cord, grid, loft, plate, turned, type Profile } from './sculpt'
import { batch, markerFinishes, printSheet, rigSpace, stud } from './markerStudio'
import { ink, reservoirWidth } from './markerLivery'
import { knurledRing, torx } from './wngHardware'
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

// Body elevation: [x, bottom, top, half-width]. Read off the LCD reference
// (rectified on its barrel axis): everything stacks on one high line — the
// fat bolt chamber crests ~25 units above the bore, steps down at x178 to a
// slimmer valve tube whose top edge is flush with the barrel's, then the
// belly sweeps up into the cone that hands off to the thin barrel at x311.
const bodyStations: Profile[] = [
  [0, -18, 2, 10], [8, -32, 14, 14], [20, -44, 22, 15.6],
  [36, -50, 25, 16.2], [74, -52.5, 25.5, 16.2], [122, -52, 25, 16],
  [158, -51.5, 24, 15.8], [178, -51, 16, 15.4], [200, -52, 13, 15],
  [250, -52.2, 12.4, 14.4], [290, -51, 12.4, 13.4], [310, -50.5, 12.4, 12.8],
  [326, -35, 12.4, 11.8], [336, -16, 12.4, 10.7], [344, -8.4, 12.4, 10.4],
]
const bodyEnd = 344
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
  // Rear face: the bolt chamber's back is one smooth dome, so the "face" is a
  // small domed plug low on the curve, with the bolt knob exiting behind it.
  b.add(new T.CircleGeometry(1, 32).scale(9.2, 7.3, 1), '#101319', -.4, -6, 0, 0, -half, 0)
    .add(new T.CircleGeometry(1, 24).scale(7.4, 5.5, 1), '#161922', -1.6, -6, 0, 0, -half, 0)
    .add(new T.CircleGeometry(1, 20).scale(3.6, 6, 1), '#0b0d13', -2.2, -2, 0, 0, -half, 0)
    .add(turned([[-13, 0], [-13, 2.4], [-12.1, 3.6], [-10.2, 3.6], [-9.4, 2.4], [-6, 2.2], [0, 2.6], [0, 0]], 12), silver, 0, -7, 0, 0, 0, -half)
    .add(turned([[-9, 0], [-9, 2.6], [-7.4, 3.9], [-4.6, 3.9], [-3.4, 2.6], [-3.4, 0]], 16), '#c8102e', 0, -6, 0, 0, 0, -half)
  for (const s of sides) {
    // Accent pinstripes running the length of the upper flats, out onto the
    // cone toward the bore line.
    const line = (pts: [number, number][], color: string, r: number) =>
      cord(b, color, r, pts.map(([x, y]) => [x, y, s * (bodySideZ(x, y) + .5)]), 20)
    line([[30, 2], [120, 2], [170, 0], [220, -2], [300, -2]], accent, .8)
    line([[16, -6], [90, -7], [170, -8], [240, -9], [300, -9]], '#2a050c', .7)
    // Machined lower rail inset separates the stacked tubes.
    plate(b, '#5f0819', 1, .5, [[24, -28], [160, -32], [220, -26], [160, -22], [36, -21]], s * 15.4)
  }
}

function barrel(b: Builder) {
  const y = 2
  b.add(turned([[196, 0], [196, 14.6], [208, 15], [213, 13.6], [213, 0]], 28), black, 0, y, 0, 0, 0, -half)
    .add(turned([[330, 0], [330, 10.8], [340, 10.5], [344, 10.4], [380, 10.2], [430, 10],
      [474, 9.6], [498, 9.4], [508, 10], [515, 10.2], [530, 9.6],
      [530, 8.2], [522, 8.1], [522, 0]], 24), '#14161d', 0, y, 0, 0, 0, -half)
  b.add(new T.CircleGeometry(7.6, 20), '#05070a', 530.2, y, 0, 0, half, 0)
  for (const a of [.7, 2.3, 3.9, 5.5]) for (let i = 0; i < 7; i++) {
    const t = a + .35 * (i % 2 ? 1 : -1) * (i > 2 ? 1 : 0)
    b.add(new T.CircleGeometry(1.25, 8), '#04060a', 470 + i * 7, y + Math.sin(t) * 9.6, Math.cos(t) * 9.6, -t)
  }
}

function feedneck(b: Builder, accent: string) {
  plate(b, red, 23, 1.5, [[146, 20], [153, 25, 166, 27], [183, 26], [191, 22], [187, 16], [150, 16]])
  // One turned stack, as on the reference: a narrow shank that flares into a
  // fat knurled clamp — the clamp is wider than the receiver — and closes in a
  // domed lid. Built as a single solid so the neck never reads as a bolt-on.
  b.add(turned([[6, 0], [6, 8.2], [10, 8.6], [14, 8.9], [18, 9.4], [22, 20.5],
    [25, 23.2], [34, 23.6], [50, 23.6], [53, 22.6], [57, 21.6], [61, 20.2],
    [64, 16.6], [66, 10.6], [69, 4], [70, 0]], 28), black, 166, 0, 0)
  knurledRing(b, '#15171f', 166, 40, 0, 25, 20, 22, '#05070b')
  b.box('#0d0f14', 186, 44, 0, 13, 5, 7, 1.5, 0, 0, .25)
  // Clamp lever tab reaching forward off the clamp's top, as on the reference.
  plate(b, '#0d0f14', 7, 1, [[190, 54], [203, 50], [206, 44], [192, 46]], 0)
  b.tube(accent, 166, 55, 0, 23.6, 3.2, 0, 0, 23.6, 28)
  torx(b, 166, 42, 24.6, 1.9, 1)
  torx(b, 166, 42, -24.6, 1.9, -1)
}

// A macroline fitting pointing straight down off a grip or ASA underside:
// dark hex nut, bright collar and tapered nipple along -Y.
function downFitting(b: Builder, x: number, y: number, z: number) {
  b.add(turned([[0, 0], [0, 5.6], [1.6, 5.6], [2.2, 4.6], [2.2, 0]], 6), '#12151c', x, y, z, Math.PI, 0, 0)
    .add(turned([[2, 0], [2, 4.6], [3, 4.8], [5, 4.8], [6, 3.4], [9, 3], [9, 0]], 16), silver, x, y, z, Math.PI, 0, 0)
}

function frame(b: Builder, soft: Builder, accent: string) {
  plate(b, '#14171f', 19, 1.5, [[80, -52], [240, -52], [238, -40], [84, -40]])
  // Rear grip: the LCD's grip is a wide slab whose back edge hangs nearly
  // vertical off the receiver's rear underside, the rake carried by the front
  // edge instead. The whole furniture set sits a half-grip shallower than the
  // 05's and one grip-width further forward.
  // Frame web: the casting flares off the receiver underside into the grip.
  plate(b, '#1a1d26', 26, 2.5, [
    [70, -46], [238, -46], [234, -58], [150, -62], [104, -72], [80, -64],
  ])
  plate(b, '#161922', 18, 3.4, [
    [66, -50], [64, -80], [64, -120], [64, -158], [64, -184], [76, -191],
    [96, -198], [114, -190], [128, -164], [132, -140], [136, -108],
    [138, -76], [139, -54], [112, -46], [98, -47],
  ])
  plate(soft, '#20232d', 22, 3.6, [
    [72, -54], [68, -80], [66, -120], [66, -158], [66, -182], [78, -192],
    [96, -199], [114, -192], [126, -166], [130, -142], [134, -108],
    [136, -78], [136, -56], [110, -48], [98, -49],
  ])
  for (const s of sides) {
    plate(soft, '#14161c', 1, .6, [[88, -78], [116, -80], [106, -162], [76, -160]], s * 14.8)
    for (const [a, b2, c] of [[[88, -92], [102, -91], [112, -98]], [[84, -114], [98, -113], [108, -120]], [[80, -136], [94, -135], [104, -142]]] as const)
      cord(soft, '#3a3f4c', .9, [[a[0], a[1], s * 14.9], [b2[0], b2[1], s * 14.9], [c[0], c[1], s * 14.9]], 4)
    torx(b, 80, -174, s * 14.0, 2.2, s as 1 | -1)
  }
  for (const [y, fx] of [[-92, 120], [-114, 118], [-136, 116]])
    cord(soft, '#0d0f14', 1.1, [[fx + 1, y, -11], [fx + 3, y - 1.5, 0], [fx + 1, y, 11]], 5)
  plate(b, '#101319', 20, 1.6, [[60, -188], [110, -192], [106, -200], [58, -196]])
  stud(b, 96, -60, 13.4, 3.2)
  stud(b, 124, -66, 13.4, 3.2)
  // Tall open trigger guard: a thin ribbon that springs from the frame rail,
  // drops vertically and sweeps back into the grip's front face. Red blade
  // inside. The LCD's window is big: the front strand climbs into the cone
  // junction.
  plate(b, black, 5.6, .55, [
    [230, -50], [224, -124], [218, -148], [202, -168], [178, -172], [152, -173],
    [136, -166], [132, -152], [134, -130], [160, -128], [178, -114], [184, -94],
    [186, -50],
  ])
  plate(b, red, 4, .45, [[136, -58], [143, -58], [145, -92], [143, -114], [136, -112], [134, -76]])
  b.tube(black, 226, -56, 0, 2.2, 12, half)
  // Vertical foregrip/regulator below the cone junction, a fatter shorter
  // lozenge than the 05 wore. The macroline leaves its base and hangs in a
  // shallow loop back to the ASA under the grip heel.
  b.oval('#14171f', 228, -100, 0, 17, 54, 16.5, 14, 0, 0, .07)
  b.tube('#14171f', 228, -46, 0, 13, 12, 0, 0, 13, 20)
    .tube('#0a0c11', 245, -116, 0, 1.6, 2, 0, half, 1.6, 10)
  downFitting(b, 228, -160, 0)
  // Rear ASA under the heel: a short horizontal body with an on/off knob and
  // the hose returning to it.
  b.add(turned([[0, 0], [2, 10.8], [6, 12.8], [14, 13.8], [24, 13.8], [28, 12.2], [30, 9.6], [30, 0]], 24), black, 92, -178, 0, 0, 0, -half)
    .tube('#1a1e28', 108, -172, 0, 3.2, 10)
  knurledRing(b, '#11141b', 108, -166, 0, 5.6, 8, 12)
  torx(b, 100, -178, 12.4, 2.3, 1)
  torx(b, 100, -178, -12.4, 2.3, -1)
  b.tube(steel, 100, -178, 12.4, 4.2, 2, half, 0, 4.2, 16)
  b.tube(steel, 100, -178, -12.4, 4.2, 2, half, 0, 4.2, 16)
  b.add(new T.CircleGeometry(3.1, 16), '#e8edf0', 100, -178, 13.6)
  b.add(new T.CircleGeometry(3.1, 16), '#e8edf0', 100, -178, -13.6, 0, Math.PI, 0)
  downFitting(b, 108, -194, 0)
  cord(b, '#a30d29', 3.1, [[228, -162, 0], [224, -178, 1], [210, -187, 2], [190, -189, 2], [162, -187, 1], [132, -186, 0], [112, -187, 0]], 28)
  void accent
}

function tank(b: Builder, soft: Builder, accent: string) {
  // The bottle rides under the grip with its regulator stack meeting the ASA
  // under the heel — the ASA body at x92..122 hangs from it.
  b.tube(silver, 116, -200, 0, 6, 30, 0, half, 6, 16)
    .tube(onyx, 122, -196, 0, 9, 10, 0, half, 9, 20)
    .tube(accent, 110, -232, 0, 17.3, 15, 0, half, 17.3, 24)
    .tube(steel, 96, -232, 0, 16.8, 12, 0, half, 16.8, 16)
    .tube(steel, 124, -223, 8, 4, 2, half, 0, 4, 16)
  soft.add(turned([[-122, 0], [-121, 10], [-117, 19], [-109, 27], [-99, 34], [-85, 36],
    [-60, 38], [8, 38], [32, 38], [51, 36], [68, 33], [77, 28],
    [81, 22], [85, 18], [88, 17], [88, 0]], 24), '#24232b', 0, -232, 0, 0, 0, -half)
  for (const x of [-78, -36, 11, 51]) {
    const r = x === 51 ? 36.6 : x === -78 ? 37.3 : 38.3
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
  const anchorY = 48 * .0016, anchorZ = (119 - 166) * .0016
  const smokeMesh = model.getObjectByName('Smoke') as T.Mesh
  smokeMesh.geometry = share(t.smokeBase!.clone()
    .scale(size, size, size)
    .translate(0, anchorY * (1 - size), anchorZ * (1 - size)))
  const livery = model.getObjectByName('livery') as T.Mesh
  livery.geometry = share(rigSpace(prints(size)))
  return model
}
