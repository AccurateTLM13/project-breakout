import * as T from 'three'
import { Builder, canvasMap, share } from './model'
import { loft, plate, turned, type Profile } from './sculpt'
import { batch, markerFinishes, printSheet, rigSpace, stud } from './markerStudio'

// Mantis S1 - sleek low-profile spool marker. Brushed anodized silver body,
// barrel, foregrip and ASA with matte rubber grip panels. Side elevation in
// artwork coordinates: x runs rear to muzzle, y is up and z is width.

const silver = '#b6bbc1', bright = '#eff1f3', graphite = '#33383e'
const black = '#0f1219', onyx = '#1b1e25', steel = '#8b9bac'
const half = Math.PI / 2, sides = [-1, 1]
const unit = .0016
const anchorX = 208, anchorY = 30 // feedneck mouth: the smoked sleeve scales here

// Silhouette stations: x, bottom, top, half-width. The breech pinches just
// ahead of the rear grip and swells again under the feedneck.
const shellProfile: Profile[] = [
  [0, -20, 6, 8], [8, -25, 11, 10], [28, -27, 13.5, 12], [80, -28, 14, 12.8],
  [128, -27, 12.5, 12], [158, -27, 12, 12.4], [186, -27, 14, 12.6],
  [210, -26, 15, 12], [224, -24, 12, 10], [232, -18, 8, 7.5],
]

function barrel(b: Builder, accent: string) {
  // Hourglass: fat shroud, waist, short flare then the long slim section.
  b.add(turned([[230, 12.6], [240, 13.4], [264, 13.0], [292, 11.8], [314, 10.4],
    [334, 10.8], [356, 10.0], [384, 9.4], [414, 9.1], [446, 8.9], [472, 8.9],
    [494, 9.1], [512, 8.7], [530, 8.6], [538, 8.0], [540, 7.2], [540, 0]], 24),
    silver, 0, 0, 0, 0, 0, -half)
    .tube(black, 240, 0, 0, 13.0, 6, 0, half, 13.0, 24)
    .tube(accent, 247, 0, 0, 13.2, 1.3, 0, half, 13.2, 24)
    .tube(onyx, 254, 0, 0, 12.3, 2, 0, half, 12.3, 24)
    .tube(black, 320, 0, 0, 10.1, 2, 0, half, 10.1, 24)
    .tube(black, 536, 0, 0, 8.1, 2.2, 0, half, 8.1, 20)
}

function body(b: Builder) {
  b.add(loft(shellProfile, .42, 32), silver, 0, 0, 0)
  // Forward-sloped back cap wedge and machined collar.
  plate(b, bright, 20, .5, [[0, 5], [14, 11], [20, 9], [6, 1]])
  b.add(turned([[-8, 0], [-8, 3], [-7, 6], [-4, 9], [-1, 10], [2, 9], [3, 7], [3, 0]], 24),
    '#2b3037', 0, 0, 0, 0, 0, -half)
    .tube(graphite, -4, 0, 0, 11.2, 1.6, 0, half, 11.2, 24)
    .tube(black, 1, 0, 0, 9.8, 2.2, 0, half, 9.8, 24)
  // Breech block under the feedneck clamp.
  plate(b, '#9aa0a6', 18, .8, [[188, 13], [218, 15], [220, 10], [190, 8]])
  for (const s of sides) {
    // Bright machined edge along the top silhouette.
    plate(b, bright, 1.4, .2, [[0, 4], [8, 9], [28, 11.5], [80, 12], [128, 10.5],
      [158, 10], [186, 12], [210, 13], [224, 10], [232, 6], [228, 5], [222, 8],
      [208, 11], [186, 10], [158, 8], [128, 8.5], [80, 10], [28, 9.5], [8, 7],
      [1, 2]], s * 10.8)
    // Clean anodized facet plane.
    plate(b, bright, 1.1, .35, [[8, 5], [40, 11], [96, 7], [150, -3],
      [196, -11], [212, -13], [192, -7], [148, 1], [96, 9], [40, 13], [10, 7]], s * 12.5)
    // Rear vent cuts.
    for (let i = 0; i < 3; i++)
      plate(b, black, 1, .3, [[14 + i * 6, -10], [18 + i * 6, -10],
        [18 + i * 6, -5], [14 + i * 6, -5]], s * 11.2)
  }
  stud(b, 54, -12, 12.2, 2.4)
  stud(b, 196, -8, 12.6, 2.2)
}

function feedneck(b: Builder) {
  // Clamping collar sits over the breech, just behind the barrel threads.
  b.add(turned([[10, 0], [10, 6.5], [12, 7.8], [20, 7.8], [21, 8.8], [26, 8.8],
    [27, 7.8], [30, 7.8], [30, 0]], 20), graphite, anchorX, 0, 0)
    .tube(bright, anchorX, 26.5, 0, 9.2, 2, 0, 0, 9.2, 20)
    .tube(black, anchorX, 21, 0, 8.3, 3, 0, 0, 8.3, 20)
  // Rear clamp lever folded over the collar.
  plate(b, black, 3, .5, [[196, 18], [206, 18], [208, 21], [202, 24], [195, 22]], 6)
  plate(b, steel, 1.2, .3, [[199, 20], [205, 20], [206, 21.5], [200, 22.5], [198, 21.5]], 7.5)
}

function foregrip(b: Builder, accent: string) {
  // Nearly vertical fin, thicker at the heel, blended into the body underside.
  plate(b, silver, 20, 1.6, [
    [176, -28], [224, -28], [225, -40], [222, -58], [219, -80], [218, -100],
    [216, -112], [210, -120], [201, -122], [195, -116], [192, -98], [194, -76],
    [196, -54], [192, -40], [180, -32],
  ], 0, Math.PI / 3)
  plate(b, silver, 14, 1, [[180, -26], [226, -26], [220, -42], [202, -46], [186, -40]], 0, Math.PI / 3)
  // Rounded spine down the leading edge.
  plate(b, bright, 4, .5, [[228, -34], [226, -52], [223, -74], [220, -96], [218, -112], [211, -118]], 0, Math.PI / 3)
  plate(b, black, 16, 1, [[196, -114], [210, -114], [207, -123], [197, -123]])
  for (const s of sides)
    plate(b, accent, 1, .3, [[202, -56], [207, -56], [204, -80], [199, -80]], s * 9.6)
}

// The blade is merged into the anodized batch and driven by a named morph
// target, so it can move independently without spending a fifth draw.
function triggerBlade(b: Builder) {
  plate(b, steel, 8, .7, [[136, -36], [129, -46], [124, -56], [122, -66],
    [126, -70], [131, -62], [136, -52], [141, -42], [140, -36]])
}

function frame(b: Builder, soft: Builder, accent: string) {
  // Swept-back grip flaring into the rear of the body.
  plate(b, silver, 24, 1.8, [
    [118, -28], [64, -28], [58, -42], [52, -60], [47, -82], [43, -106],
    [41, -128], [40, -144], [66, -144], [71, -124], [74, -104], [78, -86],
    [82, -70], [86, -58], [94, -48], [104, -40], [112, -32],
  ])
  // Thin angled silver trapezoid guard, flush with the grip frame.
  plate(b, silver, 8, .6, [[84, -76], [140, -75], [148, -74, 152, -71],
    [153, -67], [84, -67]], 0, Math.PI / 3)
  plate(b, silver, 8, .6, [[164, -25], [177, -25], [158, -58, 152, -71],
    [147, -73]], 0, Math.PI / 3)
  plate(b, silver, 8, .6, [[86, -72], [94, -70], [98, -40], [90, -38]], 0, Math.PI / 3)
  // Rubber panels, matte charcoal, standing proud of the metal.
  for (const s of sides)
    plate(soft, '#22242a', 4, 1, [[112, -38], [72, -38], [66, -50], [60, -66],
      [55, -88], [51, -110], [49, -128], [49, -136], [62, -136], [66, -124],
      [68, -102], [72, -84], [76, -68], [82, -54], [90, -44], [98, -40]], s * 13.4)
  stud(b, 78, -48, 15.2, 2.4)
  stud(b, 60, -132, 14.8, 2.2)
  // Compact ASA with a chrome lip, seated against the grip heel.
  b.add(turned([[-19, 0], [-19, 6], [-17, 9], [-10, 9.5], [-5, 8.5], [5, 8.5],
    [8, 9.5], [14, 9.5], [16, 8.5], [19, 6.5], [19, 0]], 20),
    '#3a4048', 52, -150, 0, 0, 0, -half)
    .tube(accent, 35, -150, 0, 10, 1.3, 0, half, 10, 20)
    .add(turned([[-2, 0], [-2, 7], [0, 9], [4, 9], [6, 7], [6, 0]], 20),
      silver, 30, -150, 0, 0, 0, -half)
}

function sleeve(b: Builder) {
  // Smoked clamping sleeve on the feedneck.
  b.add(turned([[0, 0], [0, 8.6], [1.5, 9.4], [8.5, 9.4], [10, 8.6],
    [10, 0]], 20), '#303649', 0, 0, 0)
}

let brushed: T.MeshStandardMaterial | undefined
function brushedSilver() {
  if (brushed) return brushed
  const base = markerFinishes().anodized
  brushed = share(base.clone())
  brushed.metalness = .82
  brushed.roughness = .32
  brushed.envMapIntensity = 1.2
  return brushed
}

let blank: T.MeshStandardMaterial | undefined
function emptyPrint() {
  if (blank) return blank
  const map = share(canvasMap(64, 64, c => c.clearRect(0, 0, 64, 64)))
  blank = share(new T.MeshStandardMaterial({ map, metalness: .05, roughness: .5, alphaTest: .36 }))
  return blank
}

function prints() {
  // Blank print layer for the silhouette pass: the wordmark comes back later.
  const { patch, bake } = printSheet()
  patch(264, 70, 300, 200, (u, v) => [60 + 30 * u, -10 + 8 * v, 14.6])
  return bake()
}

const kits = new Map<string, T.Group>()
function build(accent: string) {
  const model = new T.Group()
  const metal = new Builder(), soft = new Builder(), smoke = new Builder()
  body(metal)
  barrel(metal, accent)
  feedneck(metal)
  foregrip(metal, accent)
  frame(metal, soft, accent)
  sleeve(smoke)
  const { rubber, smoke: smoked } = markerFinishes()

  // Merge the trigger blade last, then author the pulled pose as a morph delta
  // in the same baked space as the rest of the kit.
  const blade = new Builder()
  triggerBlade(blade)
  const geometry = blade.geometry()
  const pulled = geometry.clone()
  pulled.applyMatrix4(new T.Matrix4().makeTranslation(130, -36, 0)
    .multiply(new T.Matrix4().makeRotationZ(-.14))
    .multiply(new T.Matrix4().makeTranslation(-130, 36, 0)))
  const offset = metal.parts.reduce((n, part) => n + part.attributes.position.count, 0)
  metal.parts.push(geometry)
  const merged = metal.geometry()
  const delta = new Float32Array(merged.attributes.position.count * 3)
  const from = geometry.attributes.position, to = pulled.attributes.position
  for (let i = 0; i < from.count; i++) {
    const j = (offset + i) * 3
    delta[j] = (to.getZ(i) - from.getZ(i)) * unit
    delta[j + 1] = (to.getY(i) - from.getY(i)) * unit
    delta[j + 2] = -(to.getX(i) - from.getX(i)) * unit
  }
  const morph = new T.BufferAttribute(delta, 3)
  morph.name = 'trigger'
  merged.morphAttributes.position = [morph]
  merged.morphTargetsRelative = true
  const anodizedMesh = new T.Mesh(share(rigSpace(merged)), share(brushedSilver()))
  anodizedMesh.name = 'Anodized silver'
  model.add(anodizedMesh)

  batch(model, 'Rubber and neoprene', soft.geometry(), rubber)
  // Bake the sleeve to the feedneck mouth, then keep its geometry local to
  // that point so the per-loader uniform scale pivots on the mount.
  const at = new T.Vector3(0, anchorY * unit, -(anchorX - 119) * unit)
  const baked = rigSpace(smoke.geometry().translate(anchorX, anchorY, 0))
  baked.translate(-at.x, -at.y, -at.z)
  const collar = new T.Mesh(share(baked), share(smoked))
  collar.name = 'Smoke'
  collar.position.copy(at)
  model.add(collar)
  batch(model, 'livery', prints(), emptyPrint())
  return model
}

export function mantis(size: number, accent: string) {
  let template = kits.get(accent)
  if (!template) {
    template = build(accent)
    kits.set(accent, template)
  }
  const model = template.clone()
  model.name = 'Mantis S1'
  const collar = model.getObjectByName('Smoke')!
  collar.scale.setScalar(size)
  return model
}

// Simplified field proxy. The envelope, foregrip, grip, ASA and sleeve follow
// the hero silhouette so the distant bounds match at every loader size.
export function mantisDistant(size: number) {
  const b = new Builder()
  b.add(loft([[-9, -26, -4, 8], [0, -25, 8, 9], [40, -27, 13, 11.5],
    [120, -27, 12, 12.5], [200, -27, 14, 12], [232, -22, 8, 8]], .6, 6),
  '#c9ced4', 0, 0, 0)
    .tube('#c9ced4', 390, 0, 0, 9, 300, 0, half, 9, 6)
    .box('#3a4048', 70, -95, 0, 40, 118, 24, 0, 0, 0, -.2)
    .box('#c9ced4', 205, -74, 0, 34, 90, 20, 0, 0, 0, -.1)
    .box(black, 52, -150, 0, 38, 18, 22)
    .add(loft([[-8, 0, 4, 3], [-3, 0, 9, 7], [0, 0, 12, 9],
      [5, 0, 10, 7], [9, 2, 5, 3]], .8, 6).scale(size, size, size),
      '#303649', anchorX, anchorY, 0)
  return rigSpace(b.geometry())
}
