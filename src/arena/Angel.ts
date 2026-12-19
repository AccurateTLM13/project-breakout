import * as T from 'three'
import { Builder, canvasMap, share } from './model'
import { cord, plate } from './sculpt'
import { batch, markerFinishes, stud } from './markerStudio'

// Angel — rose/anodized speedball marker. Long ported barrel, rectangular body,
// top rail, feed neck, grip frame with trigger guard and macroline hose.
// Coordinates follow the game convention: barrel points toward +X (front), body
// in the middle, grip hangs down at the rear. In KitPreview the camera is rotated
// so the barrel reads left, matching the reference photo.
const copper = '#b87a5c',
  black = '#10131c',
  steel = '#8b9bac',
  dark = '#1c202b'

const half = Math.PI / 2
const sides = [-1, 1]

function barrel(b: Builder) {
  // Long ported barrel pointing right (+X), body junction at x=100, muzzle at x=270
  b.tube(copper, 185, 0, 0, 9, 170, 0, half, 9, 24)
  // Rear barrel collar where it meets the body
  b.tube(steel, 112, 0, 0, 11.5, 5, 0, half, 11.5, 24)
  // Muzzle cap
  b.tube(black, 270, 0, 0, 9.5, 3, 0, half, 9.5, 24)
  // Porting holes drilled along the top of the barrel
  for (let i = 0; i < 16; i++) {
    const x = 112 + i * 11
    b.box(black, x, 7, 0, 2, 1.5, 2)
  }
}

function body(b: Builder) {
  // Main rectangular body
  b.box(copper, 50, -10, 0, 100, 20, 18)
  // Top rail running along the body
  b.box(steel, 50, 2, 0, 95, 4, 14)
  // Feed neck / hopper mount on top toward the rear
  b.box(copper, 18, 10, -1, 18, 12, 16)
  b.tube(steel, 27, 16, 0, 9.5, 2, 0, half, 9.5, 20)
}

function frame(b: Builder) {
  // Grip frame — hangs down from the rear of the body
  plate(b, copper, 13, 1, [
    [10, 0], [60, 0], [60, -22], [48, -28], [48, -62],
    [38, -67], [30, -62], [25, -56], [25, -22], [10, -22],
  ])
  // Trigger guard — open loop below the body
  plate(b, black, 6, .5, [
    [25, -14], [58, -14], [62, -22, 65, -38], [62, -58],
    [58, -64], [52, -68], [42, -68], [36, -64], [32, -58],
    [28, -48], [28, -24], [25, -18],
  ])
  // Grip panels — left and right sides of the frame
  for (const s of sides) {
    plate(b, dark, 6, .5, [
      [25, -22], [58, -22], [62, -38], [58, -62], [38, -67],
      [30, -62], [27, -50], [27, -30],
    ], s * 10)
  }
  // Trigger blade
  plate(b, copper, 4, .5, [
    [30, -50], [48, -50], [50, -54], [48, -58], [30, -58],
  ])
  // Frame screws
  stud(b, 25, -18, 7, 2, black)
  stud(b, 58, -18, 7, 2, black)
}

function airSystem(b: Builder) {
  // Air fitting (ASA) at the bottom front of the grip
  b.tube(steel, 35, -72, 0, 5.5, 10, 0, half, 5.5, 20)
  // Macroline hose from the fitting down and back
  cord(b, black, 2.5, [
    [35, -82, 0], [42, -92, 4], [55, -100, 7], [70, -102, 9],
  ])
  // Hose fitting at the end
  b.box(steel, 75, -102, 8, 7, 3, 4)
}

// "ANGEL" wordmark on the grip panel, baked to an alpha-tested canvas map.
let livery: T.MeshStandardMaterial | undefined
function graphics() {
  if (livery) return livery
  const map = share(canvasMap(512, 512, c => {
    c.fillStyle = '#0b0e08'
    c.fillRect(0, 0, 512, 512)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#d8d8d8'
    c.font = '900 46px Arial, sans-serif'
    c.fillText('ANGEL', 256, 250)
    c.strokeStyle = '#101421'
    c.lineWidth = 4
    c.strokeText('ANGEL', 256, 250)
  }))
  livery = share(new T.MeshStandardMaterial({ map, metalness: .07, roughness: .61, alphaTest: .36 }))
  return livery
}

export function angel(_size: number) {
  const model = new T.Group()
  model.name = 'Angel'
  const metal = new Builder(), soft = new Builder(), gloss = new Builder()

  barrel(metal)
  body(metal)
  frame(metal)
  airSystem(metal)

  const { anodized, rubber, smoke } = markerFinishes()
  batch(model, 'Anodized angel', metal.geometry(), anodized)
  if (soft.parts.length) batch(model, 'Rubber and neoprene', soft.geometry(), rubber)
  if (gloss.parts.length) batch(model, 'Smoke', gloss.geometry(), smoke)

  // Team print target for distant players; sits on the right grip panel.
  const label = new T.Mesh(new T.PlaneGeometry(40, 16), graphics())
  label.position.set(48, -42, 10.1)
  label.rotation.y = half
  label.name = 'livery'
  model.add(label)

  return model
}
