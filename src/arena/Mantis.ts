import * as T from 'three'
import { Builder, share } from './model'
import { loft, plate, turned, type Profile } from './sculpt'
import { markerFinishes, stud } from './markerStudio'
import type { Design } from './markerDesigns'

// Mantis S1 - sleek low-profile spool marker. Brushed anodized silver body,
// barrel, foregrip and ASA with matte rubber grip panels. Side elevation in
// artwork coordinates: x runs rear to muzzle, y is up and z is width.

const silver = '#b6bbc1', bright = '#eff1f3', graphite = '#33383e'
const black = '#0f1219', onyx = '#1b1e25', steel = '#8b9bac'
const half = Math.PI / 2, sides = [-1, 1]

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

function body(b: Builder, shellProfile: Profile[], relief: number[][]) {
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
    plate(b, bright, 1.1, .35, relief, s * 12.5)
    // Rear vent cuts.
    for (let i = 0; i < 3; i++)
      plate(b, black, 1, .3, [[14 + i * 6, -10], [18 + i * 6, -10],
        [18 + i * 6, -5], [14 + i * 6, -5]], s * 11.2)
  }
  stud(b, 54, -12, 12.2, 2.4)
  stud(b, 196, -8, 12.6, 2.2)
}

function feedneck(b: Builder, anchorX: number) {
  // Clamping collar sits over the breech, just behind the barrel threads.
  b.add(turned([[10, 0], [10, 6.5], [12, 7.8], [20, 7.8], [21, 8.8], [26, 8.8],
    [27, 7.8], [30, 7.8], [30, 0]], 20), graphite, anchorX, 0, 0)
    .tube(bright, anchorX, 26.5, 0, 9.2, 2, 0, 0, 9.2, 20)
    .tube(black, anchorX, 21, 0, 8.3, 3, 0, 0, 8.3, 20)
  // Rear clamp lever folded over the collar.
  plate(b, black, 3, .5, [[196, 18], [206, 18], [208, 21], [202, 24], [195, 22]], 6)
  plate(b, steel, 1.2, .3, [[199, 20], [205, 20], [206, 21.5], [200, 22.5], [198, 21.5]], 7.5)
}

function foregrip(b: Builder, soft: Builder, accent: string) {
  // Nearly vertical fin, thicker at the heel, blended into the body underside.
  plate(b, silver, 20, 1.6, [
    [176, -24], [224, -24], [225, -40], [222, -58], [219, -80], [218, -100],
    [216, -112], [210, -120], [201, -122], [195, -116], [192, -98], [194, -76],
    [196, -54], [192, -40], [180, -32],
  ], 0, Math.PI / 3)
  plate(b, silver, 14, 1, [[180, -23], [226, -23], [220, -42], [202, -46], [186, -40]], 0, Math.PI / 3)
  // Rounded spine down the leading edge.
  plate(b, bright, 4, .5, [[228, -34], [226, -52], [223, -74], [220, -96], [218, -112], [211, -118]], 0, Math.PI / 3)
  plate(b, black, 16, 1, [[196, -114], [210, -114], [207, -123], [197, -123]])
  for (const s of sides) {
    plate(soft, '#272f38', 1.5, .6, [[199,-44],[221,-44],[214,-104],[206,-113],[198,-106],[198,-77]], 10.3*s)
    for (let i = 0; i < 4; i++) {
      const y = -51 - i * 6
      plate(soft, i === 0 ? accent : '#65707b', 1, .25, [[201,y],[218-i*.5,y-3],[217-i*.5,y-5],[201,y-2]], 11.8*s)
    }
  }
}

// The blade is merged into the anodized batch and driven by a named morph
// target, so it can move independently without spending a fifth draw.
export function triggerBlade(b: Builder) {
  plate(b, steel, 8, .7, [[135, -32], [129, -43], [124, -53], [124, -60],
    [128, -62], [132, -54], [139, -44], [142, -37], [142, -32]])
}

function frame(b: Builder, soft: Builder, accent: string) {
  // Swept-back grip flaring into the rear of the body.
  plate(b, silver, 24, 1.8, [
    [118, -28], [64, -28], [58, -42], [52, -60], [47, -82], [43, -106],
    [41, -128], [40, -144], [66, -144], [71, -124], [74, -104], [78, -86],
    [82, -70], [86, -58], [94, -48], [104, -40], [112, -32],
  ])
  // The hinge stays inside the frame through the full animation.
  plate(b, silver, 16, 1, [[86,-24],[179,-24],[167,-34],[148,-34],
    [144,-39],[124,-39],[116,-34],[101,-35],[90,-45]])
  stud(b, 138, -32, 8.8, 2.4)
  // Thin angled silver trapezoid guard, flush with the grip frame.
  plate(b, silver, 8, .6, [[84, -76], [140, -75], [148, -74, 152, -71],
    [153, -67], [84, -67]], 0, Math.PI / 3)
  plate(b, silver, 8, .6, [[164, -25], [177, -25], [158, -58, 152, -71],
    [147, -73]], 0, Math.PI / 3)
  plate(b, silver, 8, .6, [[86, -72], [94, -70], [98, -40], [90, -38]], 0, Math.PI / 3)
  // Rubber panels, matte charcoal, standing proud of the metal.
  for (const s of sides)
    plate(soft, '#22242a', 4, 1, [[104, -38], [72, -38], [66, -50], [60, -66],
      [55, -88], [51, -110], [49, -128], [49, -136], [62, -136], [66, -124],
      [68, -102], [72, -84], [76, -68], [82, -54], [90, -44], [96, -40]], s * 13.4)
  stud(b, 78, -48, 15.2, 2.4)
  stud(b, 60, -132, 14.8, 2.2)
  // Bridge the swept heel to the catalog tank axis.
  plate(b, silver, 22, 1.35, [[40,-140],[66,-140],[73,-158],[67,-165],[37,-165]])
  stud(b, 52, -152, 12.3, 3)
  for (const side of sides) for (let i = 0; i < 6; i++) {
    const y = -67 - i * 5
    plate(soft, i === 0 ? accent : '#404650', 1, .22,
      [[62-i,y],[75-i,y+3],[74-i,y+1],[62-i,y-2]], 16*side)
  }
  b.add(turned([[-19, 0], [-19, 6], [-17, 9], [-10, 9.5], [-5, 8.5], [5, 8.5],
    [8, 9.5], [14, 9.5], [16, 8.5], [19, 6.5], [19, 0]], 20),
    '#3a4048', 52, -169, 0, 0, 0, -half)
    .tube(accent, 35, -169, 0, 10, 1.3, 0, half, 10, 20)
    .add(turned([[-2, 0], [-2, 7], [0, 9], [4, 9], [6, 7], [6, 0]], 20),
      silver, 30, -169, 0, 0, 0, -half)
}

let brushed: T.MeshStandardMaterial | undefined
export function brushedSilver() {
  if (brushed) return brushed
  const base = markerFinishes().anodized
  brushed = share(base.clone())
  brushed.metalness = .82
  brushed.roughness = .32
  brushed.envMapIntensity = 1.2
  return brushed
}

export function mantisBody(metal: Builder, soft: Builder, design: Design, accent: string) {
  body(metal, design.shell, design.relief)
  barrel(metal, accent)
  foregrip(metal, soft, accent)
  frame(metal, soft, accent)
  const { mount, rise } = design.loader
  feedneck(metal, mount)
  metal.tube(graphite, mount, (rise + 30)/2, 0, 9.4, rise - 22, 0, 0, 9, 20)
    .tube(accent, mount, rise - 4, 0, 9.7, 2, 0, 0, 9.7, 20)
  for (let i = 0; i < 13; i++) for (const side of sides)
    metal.add(new T.CircleGeometry(1, 8), black, 419+i*8, i%2, side*9.15, 0, side < 0 ? Math.PI : 0)
}
