import * as T from 'three'
import { COBALT, ANGEL, MANTIS, VANGUARD, COLORS, MARKERS, type Gear } from '../sim/content'
import { Builder } from './model'
import { cord, grid, loft, plate, turned, type Profile } from './sculpt'
import { batch, hopperScale, rigSpace, markerFinishes, stud, tank } from './markerStudio'
import { graphics, ink, reservoirWidth, type Identity } from './markerLivery'
import { mantisDistant } from './Mantis'
import { importedDistant } from './importedMarker'
import vanguardS1 from './imported/vanguard-s1'

const half = Math.PI / 2, sides = [-1, 1]
const black = '#10141d', rubber = '#252935', steel = '#8b9bac', silver = '#cdd5dc', graphite = '#343d50'

// Original side elevations in the same artwork space as Cobalt. Each station
// controls the silhouette and the highlights across the shoulders of the shell.
interface Design {
  id: Identity
  shell: Profile[]
  metal: string
  tip: number
  loader: { mount: number; rise: number; length: number; height: number; nose: number }
  relief: number[][]
}
const designs: Record<string, Design> = {
  'Vector 10': {
    id: 'vector', metal: '#405069', tip: 507,
    shell: [[0,-29,9,12],[5,-34,15,16],[38,-34,15,16],[83,-34,11,14],[115,-34,12,15],
      [134,-34,17,16],[168,-34,17,16],[185,-34,13,14],[211,-34,13,14],[216,-29,11,12]],
    relief: [[8,4],[55,-20],[119,-12],[149,7],[172,7],[126,-22],[55,-29]],
    loader: { mount: 151, rise: 48, length: 1, height: 1, nose: 0 },
  },
  'Arc Lite': {
    id: 'arc', metal: '#333e51', tip: 471,
    shell: [[17,-23,3,9],[26,-30,9,12],[65,-34,15,15],[109,-34,17,15],
      [145,-34,16,15],[171,-34,10,13],[191,-34,12,13],[207,-32,10,12],[213,-20,8,10]],
    relief: [[23,-17],[72,26,157,2],[182,-5,200,-24],[158,0,112,-6],[54,-10,30,-24]],
    loader: { mount: 143, rise: 47, length: .92, height: .92, nose: 9 },
  },
  'Flux S': {
    id: 'flux', metal: '#9aaabc', tip: 537,
    shell: [[-8,-31,10,12],[-4,-34,15,15],[25,-34,15,15],[57,-34,11,14],[126,-34,11,14],
      [139,-34,16,16],[170,-34,16,16],[181,-34,12,14],[224,-34,12,14],[230,-29,10,12]],
    relief: [[1,3],[35,3],[48,-9],[155,-9],[170,3],[216,3],[203,-8],[179,-8],[164,-21],[29,-21]],
    loader: { mount: 156, rise: 48, length: 1.05, height: .97, nose: -6 },
  },
  'Whisper S1': {
    id: 'whisper', metal: '#364659', tip: 462,
    shell: [[11,-16,0,7],[16,-24,7,11],[36,-31,10,14],[71,-35,11,16],[123,-36,15,16],
      [154,-36,15,15],[186,-34,12,15],[208,-32,12,14],[222,-24,8,11],[226,-14,6,10]],
    relief: [[19,-8],[68,-27,111,-7],[158,16,214,-14],[160,2,114,-17],[70,-35,19,-8]],
    loader: { mount: 154, rise: 43, length: 1.06, height: .78, nose: -9 },
  },
  'X9 Poppet': {
    id: 'x9', metal: '#525a70', tip: 503,
    shell: [[-2,-32,9,13],[2,-34,15,16],[57,-34,15,16],[74,-34,8,14],[110,-34,8,14],
      [121,-34,18,16],[180,-34,18,16],[194,-34,12,14],[218,-34,12,14],[224,-31,10,12]],
    relief: [[5,4],[38,4],[52,-10],[99,-10],[121,8],[148,8],[119,-21],[38,-21]],
    loader: { mount: 147, rise: 51, length: 1, height: .98, nose: 6 },
  },
  "'98 Cocker": {
    id: 'classic', metal: '#4f6472', tip: 495,
    shell: [[-15,-34,-11,12],[-11,-36,-8,14],[47,-36,-8,14],[66,-36,-12,12],[147,-36,-12,12],
      [173,-36,-8,14],[240,-36,-8,14],[244,-33,-10,12]],
    relief: [[-7,-16],[33,-16],[47,-24,66,-24],[136,-24],[148,-24,172,-16],[228,-16],[215,-27],[7,-27]],
    loader: { mount: 181, rise: 68, length: .99, height: 1, nose: 3 },
  },
  'Relay P': {
    id: 'relay', metal: '#3b4e67', tip: 469,
    shell: [[23,-25,5,10],[29,-34,12,13],[47,-34,16,16],[124,-34,14,16],
      [151,-34,11,14],[170,-33,9,13],[186,-25,9,11],[190,-15,7,10]],
    relief: [[34,-4],[59,7],[130,7],[169,-18],[123,-6],[66,-6],[34,-14]],
    loader: { mount: 119, rise: 44, length: .91, height: .81, nose: 8 },
  },
  'Meridian P': {
    id: 'meridian', metal: '#b6bcc4', tip: 546,
    shell: [[-7,-29,6,12],[0,-34,12,15],[75,-34,10,14],[114,-34,15,16],[140,-34,15,16],
      [161,-34,10,14],[214,-34,10,14],[219,-31,8,12]],
    relief: [[2,-5],[43,-5],[57,-14],[144,-14],[157,-5],[204,-5],[191,-22],[15,-22]],
    loader: { mount: 129, rise: 52, length: 1, height: .99, nose: -5 },
  },
}

function shell(b: Builder, d: Design, accent: string) {
  const { id, metal, tip, shell: shape } = d
  const arc = id === 'arc', classic = id === 'classic', slim = id === 'whisper'
  const polished = id === 'flux' || id === 'meridian'
  const rear = shape[0][0], front = shape[shape.length - 1][0]
  const y = classic ? 5 : 0
  // Sample additional rings along the authored profile to cut shallow channels
  // into both sides. Darken the valleys, leaving bright, rounded shoulders.
  const stations: Profile[] = []
  for (let i = 1; i < shape.length; i++) {
    const a = shape[i-1], b = shape[i]
    const steps = Math.ceil((b[0] - a[0]) / 6)
    for (let j = 0; j < steps; j++)
      stations.push(a.map((v, k) => v + (b[k] - v) * j / steps) as Profile)
  }
  stations.push(shape[shape.length-1])
  const power = slim || arc ? .89 : classic ? .95 : .55
  const curve = (t: number) => Math.sign(t) * Math.abs(t) ** power
  const shell = grid(stations.length + 1, 32, (u, v) => {
    const i = Math.round(u * (stations.length+1))
    const [x, bottom, top, w] = stations[T.MathUtils.clamp(i-1, 0, stations.length-1)]
    const cy = (bottom + top)/2
    if (!i || i > stations.length) return [x, cy, 0]
    const a = 2 * Math.PI * v
    const y = cy + (top-bottom) * curve(Math.sin(a)) / 2
    const t = (x-rear)/(front-rear)
    const wave = slim || arc ? Math.sin(t*6) * 5 : classic ? 0 : 4*Math.cos(t*9)
    const flute = Math.max(0, 1 - ((y - top + 10 + wave)/4)**2)
    const scoop = Math.max(0, 1 - ((y - bottom - 5)/3)**2)
    const depth = (flute*2.35 + scoop*1.6) * Math.sin(Math.PI*t)
    return [x, y, (w-depth)*curve(Math.cos(a))]
  }, true)
  const p = shell.attributes.position, colors = []
  const falloff = 1 / (front - rear)
  const base = new T.Color(metal), edge = new T.Color(arc ? accent : black), tint = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    // Baked two-tone fade and a shaded undercut survive the software fallback.
    const fade = arc ? .86 * (1 - x / 240) : Math.max(0, (x - 140) / 125)
    const recess = Math.max(0, 1 - Math.abs(y - 4) / 4) * Math.sin((x-rear) * falloff * Math.PI)
    tint.copy(base).lerp(edge, fade).multiplyScalar(.94 + y / 74 - .13 * recess)
    colors.push(tint.r, tint.g, tint.b)
  }
  shell.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  b.parts.push(shell.toNonIndexed())
  // Finish the rear with a stepped, recessed face visible in first person.
  const axis = classic ? -22 : slim ? -8 : -7
  b.add(turned([[rear-11,0],[rear-11,9],[rear-9,12],[rear-6,12],[rear-5,10],
    [rear-3,10],[rear-2,13],[rear+4,13],[rear+4,0]], 24), black, 0, axis, 0, 0, 0, -half)
    .tube(accent, rear - 4, axis, 0, 11, 2.5, 0, half, 11, 24)
    .tube(steel, rear - 11, axis, 0, 7, 1, 0, half, 7, 20)
    .tube(black, rear - 12, axis, 0, 4, 1.6, 0, half, 4, 6)
  for (const s of sides) {
    // Nested silhouettes catch a narrow rim light, with a dark gasket below.
    plate(b, black, 8, .85, d.relief, 11.8*s)
    plate(b, polished ? graphite : accent, 1.4, .56, d.relief, 16.1*s)
  }
  if (classic) {
    b.add(turned([[-25,0],[-25,9],[-22,12],[2,12],[3,13],[219,13],[222,12],[247,12],[247,0]], 28),
      graphite, 0, y, 0, 0, 0, -half)
    plate(b, metal, 21, 1.4, [[-13,-17],[-13,2],[237,2],[244,-17]])
    plate(b, graphite, 24, 1.5, [[-39,14],[-14,14],[-14,-33],[-31,-33],[-34,-19]])
    b.tube(silver, -37, y, 0, 6, 13, 0, half)
    for (const x of [4, 8, 12, 221, 225]) b.tube(accent, x, y, 0, 13.45, 1.8, 0, half, 13.45, 24)
    for (const s of sides) cord(b, steel, 1.65, [[-31,-9,s*14],[42,-8,s*15],[237,-9,s*15],[247,-20,s*10]])
    b.box(steel, 249, -17, 0, 17, 39, 26, 3)
      .tube(black, 271, -23, 0, 9, 42, 0, half, 8, 18)
      .tube(accent, 287, -23, 0, 9.3, 3, 0, half, 9.3, 18)
  } else if (id === 'x9' || id === 'vector' || id === 'relay') {
    const count = id === 'x9' ? 5 : 3
    for (const s of sides) for (let i = 0; i < count; i++) {
      const x = (id === 'relay' ? 66 : 24) + 13 * i
      plate(b, i === 0 && id === 'x9' ? silver : graphite, 1.9, .7,
        [[x,-1],[x+6,-1],[x+19,-22],[x+13,-22]], 17.4*s)
    }
  } else if (polished) {
    for (const s of sides) for (let i = 0; i < 3; i++)
      cord(b, i === 1 ? accent : steel, .78, [[18,-10-i*3,17*s],[46,-15-i*3,17*s],
        [135,-15-i*3,17*s],[175,-10-i*3,17*s]], 14)
  } else {
    for (const s of sides) cord(b, silver, .79, [[48,-16,16*s],[80,-15,16*s],
      [125,arc ? 1 : -6,16*s],[168,0,15*s],[192,-9,14*s]])
  }
  stud(b, classic ? 203 : 145, classic ? -21 : -13, 17, 2.7)
  stud(b, classic ? -20 : rear + 16, classic ? -19 : -11, classic ? 13 : 16.6, 2.4)
  // A continuous turned outline, recessed face and staggered dark dots.
  const start = front - 9, collar = start + (tip-start)*.39
  b.add(turned([[start,0],[start,12],[start+14,12],[start+17,11],[collar-9,10],[collar-8,9],
    [collar+9,9],[collar+12,9.7],[tip-18,8.8],[tip-15,9.5],[tip-2,9.5],
    [tip,8.8],[tip,7],[tip-11,7],[tip-11,0]], 24), polished ? graphite : black, 0, y, 0, 0, 0, -half)
  b.add(turned([[start+4,11],[start+9,12.5],[collar-19,10.5],[collar-16,10.5],[collar-12,9.6]], 24),
    metal, 0, y, 0, 0, 0, -half)
  for (const x of [collar-6, collar+3, tip-15])
    b.tube(x === collar+3 ? steel : accent, x, y, 0, x === tip-15 ? 9.65 : 10.6, x === collar-6 ? 7 : 2, 0, half, x === tip-15 ? 9.65 : 10.6, 24)
  for (let i = 0; i < 11; i++) for (let j = 0; j < 4; j++) {
    const a = j * half + .35 * Math.sin(i*.6)
    b.add(new T.CircleGeometry(1.24, 8), '#03040a', tip-28-i*10, y+Math.sin(a)*9.46, Math.cos(a)*9.46, -a)
  }
}

function frame(b: Builder, soft: Builder, d: Design, accent: string, pump: boolean) {
  const { id, metal } = d
  const light = id === 'arc' || id === 'relay'
  const end = pump ? 171 : light ? 201 : 210
  plate(b, graphite, 17, 1.6, [[31,-30],[end,-30],[end,-46],[157,-44],
    [128,-45,118,-55],[106,-67],[67,-67],[65,-47,47,-44],[32,-43]])
  plate(b, black, 10, .72, [[103,-91],[117,-103,139,-103],[167,-103,167,-81],
    [168,-46],[162,-43],[154,-43],[161,-47,161,-60],[161,-81],[161,-98,140,-98],
    [126,-98],[111,-98,106,-86]])
  plate(b, id === 'classic' ? silver : accent, 5, .56,
    [[120,-46],[130,-46],[116,-66,129,-89],[123,-87],[109,-65,120,-46]])
  plate(b, metal, 20, 1.6, [[63,-43],[114,-43],[98,-151],[42,-151],[64,-74,63,-43]])
  plate(soft, rubber, 23, 2.2, [[64,-49],[108,-49],[113,-65,105,-76],
    [102,-82,107,-89],[108,-93,103,-100],[97,-111,98,-141],[46,-141],
    [64,-79,64,-59]])
  for (const s of sides) {
    plate(soft, black, 1, .5, [[69,-56],[101,-56],[91,-135],[54,-135]], 13.8*s)
    for (let i = 0; i < 8; i++) {
      const x = 72-i*1.2, y = -59-i*5
      cord(soft, i === 1 ? accent : '#434858', .96,
        [[x,y-3,14.6*s],[x+12,y,14.6*s],[x+24,y-3,14.6*s]], 5)
    }
  }
  stud(b, 64, -139, 13.8, 3.3)
  stud(b, 101, -51, 13.7, 2.9)
  stud(b, 130, -38, 10, 2.65)
  plate(b, black, 22, 1.45, [[41,-146],[100,-146],[107,-163],[38,-163]])
  b.add(turned([[25,0],[25,11],[32,13],[38,13],[40,12],[93,12],[99,10],[100,0]], 20),
    graphite, 0, -169, 0, 0, 0, -half)
    .tube(accent, 44, -169, 0, 12.6, 4, 0, half, 12.6, 20)
  if (!pump) {
    const x = light ? 187 : 196
    const bottom = light ? -121 : -140
    b.add(turned([[bottom,0],[bottom,9],[bottom+3,13],[bottom+13,13],[-61,12],[-57,15],[-42,15],[-42,0]], 20),
      metal, x, 0, 0)
    soft.add(turned([[bottom+10,12],[bottom+13,14],[-86,13],[-63,15],[-60,13]], 20), rubber, x, 0, 0)
    for (let j = 0; j < 6; j++)
      soft.tube(j === 0 ? accent : black, x, -64-j*6, 0, 15.3-j*.25, 2.6, 0, 0, 15.2-j*.25, 22)
    if (id === 'classic' || id === 'x9') {
      cord(b, black, 3.4, [[95,-169,0],[139,-168,4],[159,-161,6],[171,-141,4],[182,-124,0]])
      b.tube(steel, 180, -124, 0, 4.9, 14, 0, half)
    }
  }
}

function stroke(b: Builder, slide: Builder, compact: boolean, accent: string) {
  b.tube(steel, 214, -22, 0, 8, 148, 0, half, 8, 20)
  const start = compact ? 238 : 231, end = compact ? 321 : 342
  slide.add(turned([[start,0],[start,19],[start+6,23],[start+17,23],[start+25,20],
    [end-19,20],[end-10,24],[end-4,24],[end,20],[end,0]], 24), black, 0, -32, 0, 0, 0, -half)
  for (let i = 0; i < (compact ? 6 : 9); i++) {
    const x = start+12+10*i
    slide.add(turned([[-4,19],[-2,23],[2,23],[4,19]], 20),
      i === 1 ? accent : compact ? graphite : '#515664', x, -32, 0, 0, 0, -half)
  }
  slide.tube(accent, end-6, -32, 0, 24.4, 3, 0, half, 24.4, 24)
}

export function loaderProfile(n: number): Profile[] {
  return [
    [0,42,76,1],[2,35,84,17],[6,32,91,26],[14,29,100,34],[26,25,109,40],
    [45,20,118,45],[66,14,123,49],[85,7,125,52],[104,1,124,53],[123,0,123,53],
    [143,3,119+n*.3,51],[162,9,114+n*.5,47],[181,20,107+n*.7,42],[197,34+n,99+n,34],
    [211,48+n,91+n,25],[220,60+n,83+n,14],[224,69+n,78+n,6],[225,73+n,74+n,.1],
  ]
}

// The flat rear pad, gasket and inset lights are the surfaces nearest the camera.
export function buildLoader(b: Builder, n: number, accent: string, lightUpper = false) {
  const profile = loaderProfile(n)
  const seam = (x: number) => 51 - Math.sin(x/79)*14 + Math.max(0,x-154)*.34 + n*Math.max(0,x-145)/80
  const g = loft(profile, .8, 32), pos = g.attributes.position
  const colors = [], tone = new T.Color()
  const upper = new T.Color(lightUpper ? '#515e72' : '#303649'), base = new T.Color('#131721')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), h = y-seam(x)
    tone.copy(base).lerp(upper, T.MathUtils.smoothstep(h, -4, 9))
    tone.multiplyScalar(.73 + y*.003 + .35*Math.exp(-((h+8)**2)/22))
    colors.push(tone.r, tone.g, tone.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  b.parts.push(g.toNonIndexed())
  for (const s of sides) {
    // Glazed inset with an undercut below the long seam.
    for (const [pad, color] of [[0, black], [1.5, graphite], [3, '#141e2c']] as const)
      b.add(grid(9, 4, (u,v) => {
        const x = 99 + pad + (s > 0 ? u : 1-u)*(51 - 2*pad) + v*14
        const y = 14 + pad + v*(19 - 2*pad)
        return [x, y, s*(reservoirWidth(profile, x, y) + 1.3 + pad*.31)]
      }), color,0,0,0)
    const line = (offset: number) => profile.slice(1,-2).map(([x]) => {
      const y = seam(x)+offset
      return [x,y,s*reservoirWidth(profile,x,y)]
    })
    cord(b, black, 1.85, line(0), 30)
    cord(b, accent, .91, line(1.1), 30)
    for (let i = 0; i < 3; i++) {
      const x = 31+i*7
      cord(b, i === 2 ? accent : steel, 1.5, [0,5,10].map(t =>
        [x+t*.6,55+t,s*reservoirWidth(profile,x+t*.6,55+t)]), 4)
    }
  }
  for (const [x,y] of [[14,71],[83,21],[199,75+n]]) stud(b,x,y,reservoirWidth(profile,x,y),2.2,steel)
  b.box(black, 2, 60, 0, 11, 44, 35, 5)
    .box(graphite, -4, 60, 0, 3, 38, 30, 1.45)
    .box(black, -5.5, 60, 0, 2, 35, 27, .96)
    .tube(rubber, -7, 58, 0, 8, 2, 0, half, 8, 24)
    .add(new T.TorusGeometry(5.5,.75,5,22,5.05).rotateZ(2.19), steel, -8.2,58,0,0,-half)
    .box(steel, -8.3,63,0, .7,5,1.5)
  for (let i = -1; i <= 1; i++) b.box(i ? graphite : '#73ffd9', -6.9, 72, i*6, 1.3, 2.4, 4)
  // Tilted cover with separate lip highlights, hinge and radial vanes.
  b.add(turned([[-14,0],[-14,36],[-7,42],[1,43],[4,41],[5,38],[5,0]], 36), black, 52,116,0,0,0,.38)
    .add(turned([[1,42],[2,43],[4,42],[5,40],[5,37],[4,36]], 36), steel,52,116,0,0,0,.38)
    .add(new T.TorusGeometry(35,1.3,5,32),accent,50,121,0,half,0,.38)
    .box(black,94,125,0,12,8,25,2)
    .tube(graphite,94,128,0,3,29,half)
  for (let i = 0; i < 12; i++) {
    const vane = new T.BoxGeometry(7, 1.8, 22).translate(0, 5.6, 21).rotateY(i*Math.PI/6)
    b.add(vane, i%3 === 0 ? graphite : rubber,52,116,0,0,0,.38)
  }
  return profile
}
function tankLength(id: Identity) {
  return id === 'whisper' || id === 'relay' || id === 'arc' ? .83 : 1
}

// Build the expensive geometry once per finish. All three sizes share the
// meshes, with an independent loader transform and conforming print geometry.
function sculpt(d: Design, accent: string, pump: boolean) {
  const metal = new Builder(), soft = new Builder(), gloss = new Builder()
  const group = new T.Group()
  const { anodized, rubber, smoke } = markerFinishes()
  shell(metal, d, accent)
  frame(metal, soft, d, accent, pump)
  const lengthScale = tankLength(d.id)
  const wrap = new Builder()
  tank(metal, wrap, accent, steel)
  soft.parts.push(wrap.geometry().translate(18, 0, 0).scale(lengthScale, 1, 1).translate(-18, 0, 0))
  const { mount, rise } = d.loader
  metal.add(turned([[5,0],[5,13],[17,14],[19,16],[27,16],[29,13],
    [rise-8,13],[rise-7,15],[rise+6,15],[rise+8,13],[rise+8,0]], 24), black, mount,0,0)
    .tube(accent,mount,24,0,16.4,4,0,0,16.4,24)
    .tube(steel,mount,rise-5,0,15.4,2,0,0,15.4,24)
    .box(d.metal,mount-14,25,0,12,14,20,2)
  stud(metal, mount-15,25,10,3)
  if (pump) {
    const slide = new Builder()
    stroke(metal, slide, d.id === 'relay', accent)
    batch(group, 'stroke', slide.geometry(), rubber)
  }
  // Split the transition into a raised saddle and a stepped polished edge.
  plate(metal, d.metal, 22, 1.4, [[mount-35,5],[mount-22,9,mount-15,18],
    [mount+15,18],[mount+21,10,mount+29,7],[mount+23,2],[mount-31,2]])
  metal.tube(d.metal,mount,19,0,16.3,4,0,0,16.3,26)
  const profile = buildLoader(gloss, d.loader.nose, accent, d.id === 'flux')
  batch(group, 'Anodized ' + d.id, metal.geometry(), anodized)
  batch(group, 'Rubber and neoprene', soft.geometry(), rubber)
  batch(group, 'Smoke', gloss.geometry(), smoke)
  return { group, profile }
}

const sculpts = new Map<string, ReturnType<typeof sculpt>>()
export function competitionMarker(gear: Gear, size: number) {
  const { name, pump } = MARKERS[gear.marker]
  const design = designs[name]
  if (!design) throw Error('Missing marker artwork for ' + name)
  const accent = COLORS[gear.color], key = design.id + accent
  let template = sculpts.get(key)
  if (!template) {
    template = sculpt(design, accent, !!pump)
    sculpts.set(key, template)
  }
  const model = template.group.clone()
  model.name = name
  const { mount, rise, length, height } = design.loader
  const top = model.getObjectByName('Smoke')!
  top.scale.set(size, height * size, length * size)
  top.position.set(0, rise * .0016, (119 - mount) * .0016)
  const decals = graphics(template.profile, size, mount, rise, length, height, tankLength(design.id))
  batch(model, 'livery', decals, ink(design.id, name, accent))
  return model
}

// The small field model uses the same envelope, length and attachment as the
// hero mesh. Keep it a single batch and omit details smaller than a field pixel.
const vintage = {
  id: 'cobalt' as const,
  shell: [[0,-34,-7,12],[65,-34,-7,12],[68,-34,12,13],[209,-34,12,13]] as Profile[],
  tip: 519, metal: '#254891',
  loader: { mount: 154, rise: 50, length: .96, height: 1, nose: 1 },
}

// Simplified Angel field proxy. Barrel points +X, body center, grip hangs down.
const angelDistant = {
  id: 'angel' as const,
  shell: [[0,-30,-7,12],[100,-30,-7,12],[100,-30,12,13],[270,-30,12,13]] as Profile[],
  tip: 270, metal: '#b87a5c',
  loader: { mount: 20, rise: 10, length: 1, height: 1, nose: 0 },
}
export function distantMarker(gear: Gear) {
  const { name, pump } = MARKERS[gear.marker]
  if (gear.marker === MANTIS) return mantisDistant(hopperScale(gear.hopper))
  if (gear.marker === VANGUARD) return importedDistant(vanguardS1, gear)
  const d = gear.marker === COBALT ? vintage : gear.marker === ANGEL ? angelDistant : designs[name]
  const accent = gear.marker === COBALT ? vintage.metal : gear.marker === ANGEL ? '#d4d0c6' : COLORS[gear.color]
  const b = new Builder(), size = hopperScale(gear.hopper)
  const { mount, rise, length, height, nose } = d.loader
  const profile = loaderProfile(nose)
  const top = loft([0, 3, 7, 9, 12, 15, 17].map(i => profile[i]), .8, 8)
  const cap = ([x, a, b]: Profile): Profile => [x, (a+b)/2, (a+b)/2, 0]
  const last = d.shell[d.shell.length-1]
  const start = last[0] - 8, span = d.tip - start
  const tall = d.id === 'classic'
  const lengthScale = d.id === 'cobalt' || d.id === 'angel' ? 1 : tankLength(d.id)
  b.add(loft([cap(d.shell[0]), ...d.shell, cap(last)], .6, 6), d.metal, 0,0,0)
    .add(top.translate(-119,0,0).scale(size*length,size*height,size), graphite, mount,rise,0)
    .tube(black, mount, rise/2, 0, 15, rise+17, 0,0,15,6)
    .tube(black, start+span/2, tall ? 5 : 0, 0, 10, span, 0,half,9,7)
    .tube(accent, start+span*.4, tall ? 5 : 0, 0, 11, 12, 0,half,11,7)
    .box(accent, 113,-20,0,125,9,32)
    .box(black, 78,-92,0,48,135,28,0,0,0,-.17)
    .box(graphite, 38,-168,0,122,27,26)
    .add(turned([[-190,0],[-170,47],[-145,56],[-38,56],[-10,45],[0,15],[0,0]], 8)
      .scale(1,lengthScale,1), black, -18,-169,0,0,0,-half)
  if (tall) b.tube(graphite, 105,5,0,14,273,0,half,14,6)
  if (pump) b.box(graphite, 281,-29,0, d.id === 'relay' ? 87 : 112,48,44)
  else b.box(rubber, 193,-84,0,26,113,26)
  return rigSpace(b.geometry())
}
