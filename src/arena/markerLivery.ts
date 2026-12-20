import * as T from 'three'
import { canvasMap, share } from './model'
import { printSheet } from './markerStudio'
import type { Profile } from './sculpt'

// Normalized 100-square monograms. The same artwork repeats on the reservoir,
// the heel insert and the smaller badge, so identity survives a palette change.
const icons = {
  angel: 'M2 19L43 30L50 54L57 30L98 19L85 40L66 44L62 54L81 49L69 66L58 68L50 92L42 68L31 66L19 49L38 54L34 44L15 40Z M41 12H59L50 32Z',
  wng: 'M4 16Q52 2 96 12L74 33Q48 24 26 34Q12 40 4 52Z M14 58Q50 44 86 50L68 69Q44 62 24 71Q14 75 7 84Q9 66 14 58Z',
  vanguard: 'M4 14H28L50 58L72 14H96L58 88H42Z M26 14H42L50 32L58 14H74L50 58Z',
  mantis: 'M0 9L37 30L50 51L63 30L100 9L79 53L68 45L50 91L32 45L21 53Z M17 50L29 66L2 92Z M83 50L71 66L98 92Z',
  vector: 'M0 9H24L50 62L76 9H100L58 92H42Z M35 9H65L50 40Z',
  arc: 'M2 88Q13 18 89 7L67 88H44L59 35Q35 47 24 88Z M73 88L91 26L96 88Z',
  flux: 'M4 90L28 10H100L93 31H45L27 90Z M42 63L49 42H83L76 63Z',
  whisper: 'M0 17Q25 10 34 60L50 20L66 60Q75 10 100 17L72 86H57L50 67L43 86H28Z',
  x9: 'M4 9H32L50 34L71 9H99L63 50L95 91H65L47 66L27 91H0L34 50Z',
  classic: 'M88 9L98 38L72 24Q34 14 26 51Q20 79 59 75L95 56L76 90Q-6 106 5 49Q16 -5 88 9Z M35 51L76 38L62 59Z',
  relay: 'M5 11H74L96 32L75 56H55L87 89H56L13 43H64L73 32H22Z M4 48L43 89H4Z',
  meridian: 'M1 86L21 14H40L50 44L60 14H79L99 86H75L66 49L50 89L34 49L25 86Z',
}
export type Identity = keyof typeof icons

const inks = new Map<string, T.MeshStandardMaterial>()
export function ink(id: Identity, name: string, accent: string) {
  const key = id + accent
  const cached = inks.get(key)
  if (cached) return cached
  // Four regions share a single alpha-tested material. Draw in a 1024-unit
  // square, with extra sampling along the baseline of the wordmark.
  const map = share(canvasMap(1024, 512, c => {
    c.scale(1, .5)
    const emblem = new Path2D(icons[id])
    const classic = id === 'classic'
    const foil = c.createLinearGradient(0, 50, 0, 337)
    for (const [stop, tone] of [[0, '#aab9d0'], [.4, '#fffef5'], [.63, '#d8e1ee'], [1, '#899bb8']] as const)
      foil.addColorStop(stop, tone)
    c.save()
    c.transform(1, 0, classic ? 0 : -.17, 1, classic ? 0 : 57, 0)
    c.fillStyle = accent
    c.save()
    c.translate(24, 66)
    c.scale(2.25, 2.45)
    // The rig key light grazes this face in right-hand focus. Give the
    // monogram its own dark keyline so it survives a bright reflection.
    c.lineWidth = 10
    c.lineJoin = 'round'
    c.strokeStyle = '#101421'
    c.stroke(emblem)
    c.fill(emblem)
    c.restore()
    c.textBaseline = 'middle'
    c.lineWidth = 24
    c.lineJoin = 'round'
    c.strokeStyle = '#101421'
    c.font = classic ? 'italic bold 205px Georgia, serif' : '900 195px Arial, sans-serif'
    c.fillStyle = foil
    const text = classic ? name : name.toUpperCase()
    c.strokeText(text, 264, 197, 675)
    c.fillText(text, 264, 197, 675)
    c.fillStyle = accent
    c.fillRect(268, 311, 490, 9)
    for (let i = 0; i < 6; i++) c.fillRect(775 + 27 * i, 307, 16, 17)
    c.restore()
    c.fillStyle = '#141722'
    c.strokeStyle = accent
    c.lineWidth = 11
    c.beginPath()
    c.roundRect(23, 431, 355, 353, classic ? 165 : 82)
    c.fill()
    c.stroke()
    c.save()
    c.translate(53, 460)
    c.scale(2.92, 2.92)
    c.fillStyle = accent
    c.fill(emblem)
    c.restore()
    c.textAlign = 'center'
    c.font = 'italic 900 103px Arial, sans-serif'
    c.fillStyle = '#ebece4'
    c.fillText('BREAKOUT', 704, 537, 538)
    c.font = 'bold 38px monospace'
    c.fillStyle = accent
    c.fillText('P R O J E C T    /    P B', 704, 618, 525)
    for (let i = 0; i < 38; i++) c.fillRect(442 + i * 14, 675, i % 3 ? 4 : 8, 42)
  }))
  const material = share(new T.MeshStandardMaterial({ map, metalness: .07, roughness: .61, alphaTest: .36 }))
  inks.set(key, material)
  return material
}

// These are superellipse sections with the same exponent as the loft. The seam
// and ink use the same interpolation so they follow every variant under scaling.
export function reservoirWidth(profile: Profile[], x: number, y: number) {
  const i = profile.findIndex(row => row[0] >= x)
  const a = profile[i - 1], b = profile[i], u = (x - a[0]) / (b[0] - a[0])
  const mix = (j: number) => a[j] + (b[j] - a[j]) * u
  const lo = mix(1), hi = mix(2)
  return mix(3) * Math.max(0, 1 - Math.abs((2 * y - lo - hi) / (hi - lo)) ** 2.5) ** .4
}

export function graphics(profile: Profile[], size: number, mount: number, rise: number, length: number, height: number, tankScale: number, id: Identity) {
  const { patch, bake } = printSheet()
  patch(0, 0, 1024, 390, (u, v) => {
    const x = 57 + u * 114, y = 58 + 40 * v - 6 * u
    return [mount + (x - 119) * length * size, rise + y * height * size, (reservoirWidth(profile, x, y) + .72) * size]
  }, 20, 8)
  if (id === 'mantis') {
    patch(0, 400, 400, 410, (u, v) => [54 + 11*u + 1.6*v, -112 + 13*v, 16.6])
    patch(0, 0, 1024, 390, (u, v) => [61 + u*55, -21 + v*16, 13.65])
  } else patch(0, 400, 400, 410, (u, v) => [57 + u * 30, -132 + v * 30, 15.1])
  patch(413, 401, 600, 350, (u, v) => {
    const t = (u - .5) * 1.7
    return [-18 - (93 + (v - .5) * 37) * tankScale, -169 + 56.75 * Math.sin(t), 56.75 * Math.cos(t)]
  }, 24)
  return bake()
}
