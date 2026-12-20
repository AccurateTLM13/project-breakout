import { clamp, MARKERS } from './sim/content'

// Presentation only. No input gates, camera aim, stats or simulation timing.
// A cosmetic variant can reuse an entire response, including its sound.
interface Response {
  weight: number
  travel: number
  lift: number
  recovery: number
  bounce: number
  sound: [pitch: number, snap: number, tail: number, clickDelay: number, clickGain: number]
}

const balanced: Response = {
  weight: 1, travel: .031, lift: .023, recovery: .096, bounce: .13,
  sound: [316, 3050, .096, .018, .29],
}
const responses: Record<string, Response> = {
  'Vector 10': balanced,
  'Arc Lite': {
    weight: .81, travel: .024, lift: .027, recovery: .081, bounce: .16,
    sound: [409, 4200, .072, .011, .23],
  },
  'Flux S': {
    weight: 1.09, travel: .029, lift: .015, recovery: .124, bounce: .08,
    sound: [296, 2800, .116, .027, .24],
  },
  'Whisper S1': {
    weight: .91, travel: .016, lift: .011, recovery: .065, bounce: .04,
    sound: [238, 1740, .083, .012, .12],
  },
  'X9 Poppet': {
    weight: 1.12, travel: .037, lift: .031, recovery: .089, bounce: .21,
    sound: [448, 5000, .074, .015, .38],
  },
  "'98 Cocker": {
    weight: 1.17, travel: .034, lift: .026, recovery: .082, bounce: .24,
    sound: [370, 3160, .102, .046, .39],
  },
  'Relay P': {
    weight: .87, travel: .033, lift: .029, recovery: .119, bounce: .17,
    sound: [328, 3880, .105, .036, .31],
  },
  'Meridian P': {
    weight: 1.14, travel: .038, lift: .022, recovery: .154, bounce: .11,
    sound: [248, 2500, .135, .053, .34],
  },
  'Cobalt ’05': balanced,
  Angel: {
    weight: 1, travel: .031, lift: .023, recovery: .08, bounce: .13,
    sound: [316, 3050, .096, .018, .29],
  },
  'Mantis S1': {
    weight: .95, travel: .028, lift: .02, recovery: .09, bounce: .11,
    sound: [352, 3450, .09, .02, .27],
  },
  'Vanguard S1': {
    weight: .96, travel: .026, lift: .018, recovery: .08, bounce: .09,
    sound: [338, 3600, .088, .016, .28],
  },
  'WNG Speed5': {
    weight: 1.02, travel: .03, lift: .02, recovery: .08, bounce: .18,
    sound: [340, 3650, .09, .02, .32],
  },
}

export const feedback = MARKERS.map(({ name }) => {
  if (!responses[name]) throw Error('Missing marker response for ' + name)
  return responses[name]
})

// Sample from the game clock, including during replay seeks. A short reverse
// settle gives each pulse a distinct end without accumulating across a burst.
export function shotPulse(profile: Response, age: number) {
  if (age < -.00001 || age >= profile.recovery) return 0
  const t = Math.max(0, age) / profile.recovery
  if (t < .66) return (1 + Math.cos(Math.PI * t / .66)) * .5
  return -profile.bounce * Math.sin(Math.PI * (t - .66) / .34) ** 2
}

function ease(value: number) {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

// Separate the reach and the return, using normalized progress for every size.
export function reloadReach(progress: number) {
  return ease(progress / .25) * ease((1 - progress) / .28)
}

export function reloadPose(progress: number) {
  return ease(progress / .34) * ease((1 - progress) / .34)
}
