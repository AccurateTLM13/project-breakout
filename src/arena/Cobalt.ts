import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder, canvasMap, share } from './model'
import { cord, grid, loft, plate, turned, type Profile, type Surface } from './sculpt'
import { equipment } from './surfaces'

// Side elevation in artwork coordinates. Only the exterior is modeled.
// All surfaces are baked into the game's -Z forward basis at the end.
const blue = '#254891', indigo = '#152e63', midnight = '#0c1731'
const black = '#10131c', onyx = '#1c202b', silver = '#d4d0c6'
const half = Math.PI / 2, tau = Math.PI * 2
const sides = [-1, 1]
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const fade = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))

function stud(b: Builder, x: number, y: number, z: number, r: number, metal = silver) {
  for (const sign of sides) {
    b.tube(black, x, y, z * sign, r * 1.14, .8, half, 0, r * 1.14, 12)
      .tube(metal, x, y, (z + .57) * sign, r * .9, .85, half * sign, 0, r, 12)
      .add(new T.CircleGeometry(r * .4, 6), black, x, y, (z + 1.06) * sign, 0, sign < 0 ? Math.PI : 0)
  }
}

// The mesh follows each flute. Aligning the columns with the diagonal cuts
// keeps their highlights smooth without tessellating the entire cylinder.
function shell(b: Builder, upper: boolean) {
  const r = upper ? 12.7 : 13.3
  const height = upper ? 0 : -20
  const cols = upper ? 15 : 30
  const g = grid(cols, upper ? 36 : 44, (u, v) => {
    const col = Math.round(u * cols), a = tau * v
    let x: number, depth = 0
    const y = r * Math.sin(a)
    if (upper) {
      x = col === cols ? 209 : 66 + col * 5
      const t = clamp((x - 66) / 65)
      const arc = a + (.87 - 1.18 * t) * Math.cos(a) * .79
      const h = r * Math.sin(arc)
      const sweep = Math.max(0, 1 - 4.3 * Math.abs(Math.sin(a))) ** .7
      const recess = clamp(1 - ((h + 3) / 6.7) ** 2)
      depth = (3.15 * sweep + 2.4 * recess) * Math.sin(Math.PI * t) ** .5
      return [x, h, (r - depth) * Math.cos(arc)]
    } else if (col === 0) {
      x = 0
    } else if (col < 23) {
      const t = clamp((10 - y) / 18), f = (col - 1) / 7
      x = 2 + t * 42 + f * 15
      depth = 3.1 * Math.sin(Math.PI * t) ** .8 * Math.sin(Math.PI * f) ** 2
    } else {
      x = 125 + (col - 23) * 12
      for (let i = 0; i < 3; i++) {
        const d = (y - (i - 1) * 5.1) / 2.8
        depth += 1.85 * clamp(1 - d * d) * fade((x - 128 - i * 10) / 38)
      }
    }
    return [x, y + height, (r - depth) * Math.cos(a)]
  }, true)
  // The blue darkens to black at the nose and along the lower rim.
  const pos = g.attributes.position
  const tint = new T.Color(), base = new T.Color(blue), dark = new T.Color('#101424')
  const colors = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i) - height, z = pos.getZ(i)
    const cavity = Math.max(0, r - Math.hypot(y, z))
    tint.copy(base).lerp(dark, fade((x - 166) / 45) * .97)
      .multiplyScalar((.95 + .35 * y / r) * (1 - .19 * cavity))
    colors.push(tint.r, tint.g, tint.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  b.parts.push(g.toNonIndexed())
}

function body(b: Builder) {
  shell(b, true)
  shell(b, false)
  // Scalloped waist, shoulders and the raised saddle below the loader.
  plate(b, indigo, 13, 1.7, [
    [2, -17], [62, -14], [74, -14, 74, 0], [207, 0], [207, -20], [2, -20],
  ])
  plate(b, blue, 17.6, 2.1, [
    [126, 9], [138, 9, 141, 18], [166, 18], [170, 9, 181, 9], [179, 2], [128, 2],
  ])
  plate(b, indigo, 18, 1.4, [
    [1, -24], [207, -24], [207, -34], [1, -34],
  ])
  for (const s of sides) {
    const cover = [[107, -30], [127, -21, 126, -12], [126, -6, 133, -6],
      [149, -6, 157, 5], [168, 5], [173, 5, 173, 1], [173, -2, 169, -3],
      [133, -24], [120, -32]]
    plate(b, midnight, 2, .75, cover, s * 11.9)
    plate(b, '#2b4d93', 1.4, .42, cover, s * 12.8)
  }
  stud(b, 132, -12, 14, 3.65)
  b.add(turned([[-.65, 0], [-.65, 11.7], [.15, 13.15], [2, 13.1]], 32), indigo, 0, -20, 0, 0, 0, -half)
    .tube(black, -.7, -20, 0, 9.7, 1, 0, half, 9.7, 26)
    .tube(onyx, -1.45, -20, 0, 7.9, .8, 0, half, 7.9, 24)
    .tube(black, -2, -20, 0, 4.1, .5, 0, half, 4.1, 6)
    .tube(indigo, 66.1, 0, 0, 12.65, .4, 0, half, 12.65, 28)
    .add(turned([[43, 0], [43, 7.9], [44, 8.6], [47, 8.6], [48, 7.1], [50, 7.1],
      [51, 8.6], [53, 8.6], [54, 7.1], [56, 7.1], [57, 8.6], [69, 8.6]], 28), black, 0, 0, 0, 0, 0, -half)
    .tube(onyx, 42.95, 0, 0, 6, .4, 0, half, 6, 24)
    .tube(black, 42.68, 0, 0, 4.4, .4, 0, half, 4.4, 20)
    .add(turned([[11, 2.5], [15, 2.5], [15, 5.6], [16.2, 5.7], [16.6, 4.6],
      [17.2, 5.6], [18, 5.2], [18, 0]], 24), silver, 95, 0, 0)
  // Two overlapping cobalt collars with recessed silver hardware.
  b.tube(black, 154, 38, 0, 12.5, 42, 0, 0, 12.5, 28)
  for (const [y, h] of [[23, 10], [37, 14]]) {
    b.add(turned([[-h / 2, 13], [1 - h / 2, 15.2], [h / 2 - .9, 15.2],
      [h / 2, 14.3], [h / 2, 12]], 28), blue, 154, y, 0)
    b.box(indigo, 141, y, 0, 13, h - 1, 20, 3.5)
    stud(b, 139, y, 10, 3.2)
  }
}

function front(b: Builder) {
  for (const y of [-20, 0]) b.tube(black, 209, y, 0, 12.8, 1.3, 0, half, 12.8, 20)
  b.add(turned([[208, 10], [218, 10], [240, 8], [251, 6.5], [253, 5], [253, 0]]),
    black, 0, -20, 0, 0, 0, -half)
  b.add(turned([[208, 11.5], [228, 11.5], [246, 10.1], [262, 9.4], [297, 9.1],
    [309, 9.15], [316, 10.1], [339, 10.1], [344, 9.4], [345, 8.6], [346, 9], [504, 9],
    [509, 9.4], [517, 9.4], [519, 8.5], [519, 7.2], [518, 6.9], [507, 6.9], [507, 0]], 20),
    '#151821', 0, 0, 0, 0, 0, -half)
  for (const a of [0, Math.PI, half, -half]) {
    for (let i = 0; i < 14; i++) {
      const t = a + .2 * Math.sin(i * .49)
      b.add(new T.CircleGeometry(1.1, 8), '#010106', 354 + i * 10.9, Math.sin(t) * 9.04, Math.cos(t) * 9.04, -t)
    }
  }
}

function frame(b: Builder, soft: Builder) {
  plate(b, '#182e60', 17, 1.1, [
    [1, -35.8], [206, -35.8], [201, -48], [178, -48], [166, -45, 155, -45],
    [132, -44, 121, -46, 116, -60], [105, -74], [67, -73], [66, -48, 44, -48],
    [37, -48, 34, -47, 30, -46], [17, -41, 1, -41],
  ])
  b.box(black, 115, -34.9, 0, 185, 1, 20, .4)
    .box(onyx, 193, -45, 0, 25, 11, 22, 2.4)
  // The curved, open loop is a single ribbon, with a separate tapered blue blade.
  plate(b, black, 6.6, .64, [
    [108, -94], [115, -96, 116, -101, 128, -101], [145, -101],
    [172, -101, 168, -68, 171, -53], [172, -48, 177, -47], [177, -45], [158, -45],
    [167, -47, 168.5, -50, 168.5, -57], [167, -86, 164, -99.5, 144, -99.5],
    [129, -99.5], [113, -99.5, 120, -93, 110, -92],
  ])
  plate(b, blue, 5.7, .6, [
    [121, -44], [125, -44], [112, -59, 126, -69, 126, -77],
    [128, -94], [124, -82, 125, -75, 115, -75], [112, -69], [112, -55, 121, -44],
  ])
  stud(b, 128, -43, 9.85, 1.75, onyx)
  plate(b, midnight, 18.5, 2.2, [
    [63, -41], [112, -41], [96, -149], [43, -149], [64, -75, 73, -59, 63, -49],
  ])
  plate(soft, '#202029', 22, 2.55, [
    [62, -39], [110, -39], [110, -51], [107, -69, 113, -77, 109, -84],
    [106, -87, 107, -90, 110, -91], [101, -100, 101, -113, 104, -118],
    [98, -125, 96, -134, 97, -144], [44, -144],
    [48, -112, 63, -81, 66, -62], [68, -51, 62, -49],
  ])
  for (const s of sides) {
    plate(soft, '#17181f', 1, .7, [[65, -40], [108, -40], [107, -50], [70, -50], [65, -49]], 13.2 * s)
    plate(b, onyx, 1, .5, [[70, -54], [84, -52, 90, -56, 88, -66], [69, -62]], s * 13.45)
    plate(b, black, 1, .6, [[66, -100], [79, -92, 84, -80], [81, -105]], s * 13.2)
    for (let j = 0; j < 2; j++)
      cord(b, black, .95, [[73 + 5 * j, -62, s * 14.4], [76 + 5 * j, -58, s * 14.5],
        [79 + 5 * j, -56, s * 14.4]], 4)
  }
  stud(b, 66.5, -44, 14.6, 3.65)
  stud(b, 104, -44, 14.6, 3.65)
  stud(b, 66, -141.7, 13.4, 3.4)
  b.add(turned([[-144, 0], [-144, 6], [-141, 11.2], [-126, 11.2], [-123, 13.1], [-106, 13.1],
    [-104, 12.6], [-99, 12.6], [-94, 11.2], [-90, 11.2], [-87, 12.5], [-69, 12.5],
    [-68, 12], [-67, 13.2], [-63, 13.2], [-62, 12.5], [-49, 12.5]]), black, 193, 0, 0)
  for (let j = 0; j < 5; j++)
    b.add(turned([[-2, 12.2], [-1, 13.1], [1, 13.1], [2, 12.2]]), onyx, 193, -70 - 4 * j, 0)
  plate(b, black, 19, 1.6, [
    [42, -148], [88, -148], [100, -150, 105, -161], [40, -161],
  ])
  b.add(turned([[29, 12], [30, 13.8], [37, 13.8], [38, 13.1], [94, 13.1],
    [97, 11], [99, 11], [99, 0]]), black, 0, -169, 0, 0, 0, -half)
    .tube(onyx, 103, -169, 0, 10.8, 11, 0, half, 10.8, 14)
  stud(b, 74, -154, 11.8, 2.45)
  stud(b, 54, -169, 13.4, 5.2)
  cord(b, '#0d1016', 3.05, [[106, -169, 0], [133, -169, 1.2],
    [153, -164, 2.8], [165, -151, 2.2], [168, -134, 1]], 24)
  b.tube(silver, 177, -118, 1, 4.3, 18, 0, half, 4.3, 10)
    .add(turned([[-20, 0], [-20, 4], [-19, 5.1], [-16, 5.1], [-15, 4.8], [-14, 5.3],
      [-8, 5.3], [-7, 4.2], [1, 4.2], [2.8, 3.6], [2.8, 0]], 12), silver, 168, -118, 1)
}

function tank(b: Builder, soft: Builder) {
  b.add(turned([[-28, 15], [-9, 15], [-8, 17], [11, 17], [12, 15], [25, 15],
    [26, 12], [32, 12]]), silver, 0, -169, 0, 0, 0, -half)
    .tube('#205b98', 2, -169, 0, 17.4, 16, 0, half, 17.4, 24)
    .tube('#40718b', -13, -169, 0, 17, 13, 0, half, 17, 8)
    .tube(silver, -10, -148, 0, 6, 13)
    .tube(onyx, -10, -140, 0, 15, 6, 0, 0, 14, 28)
    .tube(silver, -10, -137, 0, 15.5, 2.5, 0, 0, 15.5, 28)
    .tube('#ededdf', -10, -135.5, 0, 13.5, 1.3, 0, 0, 13.5, 28)
    .box(black, -8, -134.75, 2, 1.2, .4, 12, 0, 0, .73)
  for (let i = 0; i <= 14; i++) {
    const a = (i - 7) * .31
    b.box(i < 4 ? '#c64428' : black, -10 + 11 * Math.sin(a), -134.68, 11 * Math.cos(a), .78, .35, 2.45, 0, 0, a)
  }
  soft.add(turned([[-208, 0], [-207, 15], [-203, 28], [-196, 40], [-187, 49], [-174, 54],
    [-152, 56], [-90, 56], [-69, 55.7], [-52, 53], [-36, 48], [-28, 41],
    [-24, 32], [-21, 27], [-18, 26], [-18, 0]], 28), '#24232b', 0, -169, 0, 0, 0, -half)
  for (const x of [-171, -133, -91, -55]) {
    const r = x === -55 ? 54 : x === -171 ? 55 : 56.3
    soft.add(turned([[-3, r - 1], [-2, r + .6], [2, r + .6], [3, r - 1]], 28), '#101116', x, -169, 0, 0, 0, -half)
  }
}

// The rear lid rises above a flat back, while the nose curls under on the right.
// Interpolate the same cross sections for the shell, seam and curved graphics.
const outline: Profile[] = [
  [35, 90, 124, 1], [36, 82, 131, 18], [40, 77, 137, 27], [45, 74, 141, 33],
  [51, 71, 146, 38], [61, 67, 151, 43], [75, 63, 159, 48], [92, 60, 168, 51],
  [109, 57, 176, 53], [123, 53, 178, 53.5], [140, 51, 178, 53],
  [157, 51, 176, 51.5], [176, 55, 172, 49], [190, 61, 169, 46],
  [208, 70, 165, 41], [225, 82, 160, 32], [237, 95, 154, 24],
  [244, 107, 149, 17], [248, 116, 142, 10], [250, 123, 135, 5], [250.5, 129, 130, .2],
]
function hopperWidth(x: number, y: number) {
  const i = outline.findIndex(row => row[0] >= x)
  const a = outline[i - 1], b = outline[i], u = (x - a[0]) / (b[0] - a[0])
  const mix = (j: number) => a[j] + (b[j] - a[j]) * u
  const lo = mix(1), hi = mix(2)
  return mix(3) * clamp(1 - Math.abs((2 * y - lo - hi) / (hi - lo)) ** 2.5) ** .4
}
const seam = (x: number) => 115 - 6 * fade((x - 52) / 75) + 22 * fade((x - 125) / 117)

function hopper(b: Builder, gloss: Builder) {
  const g = loft(outline, .8, 28)
  const colors = [], pos = g.attributes.position, tone = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    const d = y - seam(x)
    tone.set('#191927').lerp(smoke, fade((d + 1) / 10))
      .multiplyScalar(.73 + .33 * fade((y - 77) / 64))
    // A soft reflected band broken up by the darker facets of the smoked shell.
    const band = fade((y - 78) / 10) * fade((seam(x) - y) / 6)
    tone.multiplyScalar(1 + band * (1.15 + .64 * Math.sin(x * .09)) * fade((172 - x) / 24))
    colors.push(tone.r, tone.g, tone.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  gloss.parts.push(g.toNonIndexed())
  for (const s of sides) {
    const line = (offset: number) => outline.slice(1, -1).map(([x]) => {
      const y = seam(x) + offset
      return [x, y, s * hopperWidth(x, y)]
    })
    cord(gloss, '#0b0c13', 1.1, line(0), 32)
    cord(gloss, '#313649', .56, line(-1.6), 32)
    // Lower smoked window and its inset trim follow the curvature of the casing.
    for (const [pad, color] of [[0, '#0a0b13'], [2, '#2a2d3c'], [4, '#171b27']] as const) {
      gloss.add(grid(7, 4, (u, v) => {
        const y = 77 + pad + v * (34 - pad * 2)
        const x = 172 + pad + (s > 0 ? u : 1 - u) * (43 - 2 * pad) + v * 9
        return [x, y, s * (hopperWidth(x, y) + 1.2 + pad * .24)]
      }), color, 0, 0, 0)
    }
  }
  for (const [x, y] of [[48, 127], [52, 84], [143, 65], [226, 123]]) {
    stud(b, x, y, hopperWidth(x, y), 2.15, '#807f7c')
  }
  b.add(loft([[155, 66, 82, 1], [164, 59, 94, 27], [175, 59, 100, 32],
    [215, 71, 105, 27], [225, 77, 106, 23], [237, 99, 110, 8], [237.5, 104, 106, 1]], .57, 20),
    black, 0, 0, 0)
  // Back face and inset control pad, seen at close range by the view camera.
  b.box(black, 37, 105, 0, 9, 51, 39, 4.4)
    .box('#2c2f37', 32, 105, 0, 3, 45, 34, 1.4)
    .box('#11121b', 30.7, 105, 0, 2.4, 41, 30, 1.1)
    .tube('#3e454e', 29.6, 101, 0, 9.3, 1.1, 0, half, 9.3, 28)
    .tube('#1d1e27', 28.75, 101, 0, 8.2, 1.1, 0, half, 8.2, 28)
    .oval('#6de6aa', 29.4, 116, 0, 1.4, 1.65, 1.65)
    .box('#949ca1', 28, 104.7, 0, .6, 4.8, 1.1)
    .add(new T.TorusGeometry(4.7, .56, 5, 18, 5.05).rotateZ(2.19), '#949ca1', 28, 101, 0, 0, -half)
  for (const z of [-11, 11]) {
    b.tube('#757787', 29.6, 88, z, 1.25, 1.1, 0, half)
      .tube(black, 28.9, 88, z, .68, .5, 0, half, .68, 6)
  }
  // Stacked concentric highlights suggest the translucent lip without alpha sorting.
  gloss.add(turned([[-12, 0], [-12, 38], [-5, 41], [1, 41.6], [2, 41], [2, 0]], 32),
    '#161821', 79, 161, 0, 0, 0, .445)
    .add(turned([[1.6, 40], [2.3, 42.7], [4.2, 42.7], [5.1, 41.6],
      [5.2, 39], [4.5, 38.2], [4.5, 0]], 32), '#747475', 79, 161, 0, 0, 0, .445)
    .add(turned([[4.4, 37], [5, 37.3], [5.5, 36.4], [5.5, 34], [5.1, 33], [5.2, 0]], 32),
      '#373946', 79, 161, 0, 0, 0, .445)
    .add(new T.TorusGeometry(41.3, .52, 5, 32), '#b1aa99', 76.9, 165.65, 0, half, 0, .445)
    .box(black, 119, 177, 0, 11, 6, 24, 2.6, 0, 0, .22)
    .tube(onyx, 119, 179, 0, 3.35, 26, half)
    .box('#313139', 38.7, 145, 0, 13, 4.5, 19, 1.8, 0, 0, .445)
}
const smoke = new T.Color('#2d2d36')

let ink: T.MeshStandardMaterial | undefined
function graphics() {
  if (ink) return ink
  const map = share(canvasMap(1024, 1024, c => {
    // Oval and script on the loader.
    c.translate(512, 97)
    const foil = c.createLinearGradient(0, -76, 0, 76)
    for (const [at, color] of [[0, '#96958f'], [.35, '#fffde3'], [.7, '#c4bfac'], [1, '#80796f']] as const)
      foil.addColorStop(at, color)
    c.fillStyle = foil
    c.beginPath()
    c.ellipse(0, 0, 244, 81, 0, 0, tau)
    c.fill()
    c.strokeStyle = '#171823'
    c.lineWidth = 11
    c.stroke()
    c.fillStyle = '#213465'
    c.font = '900 98px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText('H A L O', 0, 34, 351)
    c.save()
    c.translate(-450, 109)
    c.transform(1.85, 0, -.25, 1.82, 24, 0)
    const letters = new Path2D(
      'M9 53 Q-4 8 44 10 L92 11 L78 28 L53 25 L51 54 L80 47 L70 66 L51 67 L48 96 Q71 106 89 88 Q73 127 39 112 Q13 100 2 120 Q0 95 29 92 L32 68 L17 72 L27 54 L34 54 L36 25 Q8 21 9 53 Z ' +
      'M91 56 L124 38 L143 49 L134 63 L117 53 L109 58 L109 94 L125 101 L140 90 L141 99 L117 115 L91 102 Z ' +
      'M144 24 L165 7 L170 12 L165 92 L179 102 L163 115 L146 103 L150 32 Z ' +
      'M183 28 L195 12 L208 24 L195 39 Z M182 54 L199 43 L206 51 L203 94 L214 104 L199 115 L184 103 L187 61 Z ' +
      'M217 52 L232 40 L240 46 L260 38 L280 50 L278 100 L251 114 L237 109 L236 126 L250 134 L232 143 L217 134 L220 59 Z M239 55 L237 99 L250 103 L259 96 L261 58 L248 51 Z ' +
      'M287 58 L314 39 L349 50 L339 63 L310 51 L302 59 L344 82 L344 99 L320 115 L282 103 L293 91 L324 103 L330 95 L287 72 Z ' +
      'M352 57 L383 39 L405 55 L402 71 L370 86 L378 99 Q394 105 409 90 Q398 122 369 112 L351 98 Z M370 74 L389 64 L379 51 L370 58 Z')
    c.scale(1.13, 1)
    c.lineJoin = 'round'
    c.lineWidth = 13
    c.strokeStyle = '#12101a'
    c.stroke(letters)
    c.fillStyle = '#b3b2ac'
    c.fill(letters, 'evenodd')
    c.restore()
    // Gold grip and tail emblems.
    c.setTransform(1, 0, -.27, 1, 145, 540)
    const emblem = new Path2D('M75 35H321Q369 35 369 83V251H285V309H75Q27 309 27 261V83Q27 35 75 35Z')
    c.lineJoin = 'round'
    c.strokeStyle = '#edb635'
    c.lineWidth = 21
    c.stroke(emblem)
    c.fillStyle = '#13131a'
    c.fill(emblem)
    c.fillStyle = '#ffc03b'
    c.fill(new Path2D('M102 63H295Q337 63 337 103V220H148V245H252V282H102Q61 282 61 242V103Q61 63 102 63Z M148 159H249Q249 127 217 127H148Z'), 'evenodd')
    c.resetTransform()
    c.strokeStyle = '#d1cfc0'
    c.lineWidth = 6
    c.beginPath()
    c.roundRect(540, 590, 465, 125, 50)
    c.stroke()
    c.font = 'italic bold 48px Arial, sans-serif'
    c.fillStyle = '#dedbce'
    c.fillText('SMART  ⊕  PARTS', 772, 669, 410)
    c.fillStyle = '#626774'
    c.font = 'italic 900 112px Arial, sans-serif'
    c.fillText('EGO', 772, 886)
  }))
  ink = share(new T.MeshStandardMaterial({ map, metalness: .26, roughness: .36, alphaTest: .38 }))
  return ink
}

function prints(size: number) {
  const pieces: T.BufferGeometry[] = []
  function patch(x: number, y: number, w: number, h: number, f: Surface, cols = 1, rows = 1) {
    for (const s of sides) {
      const g = grid(cols, rows, (u, v) => {
        const [a, b, c] = f(s < 0 ? 1 - u : u, v)
        return [a, b, c * s]
      })
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, (x + w * uv.getX(i)) / 1024, 1 - (y + h * (1 - uv.getY(i))) / 1024)
      pieces.push(g)
    }
  }
  patch(0, 0, 1024, 500, (u, v) => {
    const x = 65 + u * 81, y = 116 + v * 38
    return [154 + (x - 154) * size, 50 + (y - 50) * size, (hopperWidth(x, y) + .85) * size]
  }, 16, 8)
  patch(0, 525, 535, 348, (u, v) => [50 + 45 * u, -134 + 23 * v, 13.8])
  patch(0, 525, 535, 348, (u, v) => {
    const y = (v - .5) * 9.4
    return [1 + 13.5 * u, -20 + y, Math.sqrt(13.5 ** 2 - y ** 2)]
  }, 1, 6)
  patch(523, 563, 501, 180, (u, v) => {
    const t = (u - .5) * 1.73
    return [-112 - (v - .5) * 29, -169 + 56.8 * Math.sin(t), 56.8 * Math.cos(t)]
  }, 24)
  patch(530, 762, 494, 180, (u, v) => [180.5 + 24 * u, -49.6 + 9 * v, 11.25])
  return mergeGeometries(pieces)
}

export function cobalt(size: number) {
  const model = new T.Group()
  model.name = 'Cobalt ’05'
  const metal = new Builder(), soft = new Builder(), gloss = new Builder(), cap = new Builder()
  body(metal)
  front(metal)
  frame(metal, soft)
  tank(metal, soft)
  hopper(cap, gloss)
  // Anchor all three hopper sizes at the same point on the neck.
  function resize(g: T.BufferGeometry) {
    return g.scale(size, size, size).translate(154 * (1 - size), 50 * (1 - size), 0)
  }
  metal.parts.push(resize(cap.geometry()))
  const unit = .0016
  function batch(name: string, g: T.BufferGeometry, material: T.Material) {
    g.translate(-119, 0, 0).rotateY(half).scale(unit, unit, unit)
    const mesh = new T.Mesh(share(g), share(material))
    mesh.name = name
    model.add(mesh)
  }
  const anodized = equipment('shell')
  anodized.metalness = .59
  anodized.roughness = .36
  anodized.normalScale.setScalar(.3)
  anodized.map = null
  anodized.roughnessMap = null
  batch('Anodized cobalt', metal.geometry(), anodized)
  const rubber = equipment('cloth')
  rubber.normalScale.setScalar(.36)
  rubber.roughnessMap = null
  batch('Rubber and neoprene', soft.geometry(), rubber)
  batch('Smoke', resize(gloss.geometry()), new T.MeshStandardMaterial({
    vertexColors: true, metalness: .28, roughness: .245, envMapIntensity: .78,
  }))
  batch('livery', prints(size), graphics())
  return model
}
