import type { Settings } from './sim/career'
import type { Controls } from './sim/player'

export function pad() {
  try {
    const list = navigator.getGamepads?.() || []
    let fallback: Gamepad | null = null
    for (let i = 0; i < list.length; i++) {
      const p = list[i]
      if (!p?.connected) continue
      if (p.mapping === 'standard') return p
      // Non-standard pads (some third-party/Xbox-clone mapping '') usually still
      // report standard-ordered axes/buttons; accept the first connected one
      // rather than leaving the player with no input at all.
      if (!fallback && p.axes.length >= 4) fallback = p
    }
    return fallback
  } catch {
    return null
  }
}
export function stick(x: number, y: number, power = 1) {
  const length = Math.hypot(x, y)
  if (length < 0.16) return [0, 0]
  const factor = Math.pow((Math.min(1, length) - 0.16) / 0.84, power) / length
  return [x * factor, y * factor]
}

const padKeys = [
  'Space',
  'KeyC',
  'KeyR',
  'KeyF',
  'KeyQ',
  'KeyE',
  'Focus',
  'Fire',
  'Tab',
  'Escape',
  'ShiftLeft',
  'KeyG',
  'Digit1',
  'Digit2',
  'ArrowLeft',
  'PadRight',
]
const navArrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']

function navFor(physical: number): string | null {
  if (physical === 0 || physical === 9) return 'Enter'
  if (physical === 1) return 'Escape'
  if (physical === 8) return 'KeyC'
  if (physical === 3) return 'KeyO'
  if (physical >= 100) return navArrows[physical - 100]
  return null
}

// One physical sampler for every consumer: edge detection happens here once,
// and each context (gameplay, menus) binds the same buttons through its own table.
let padPrev = new Set<number>()
let padSeen = false
let suppressGameOnce = false
let suppressNavOnce = false
const gameQueue: string[] = []
const navQueue: string[] = []
const padGameDown = new Set<string>()
let padAxes: readonly number[] = []

function samplePad() {
  const p = pad()
  const pressed = new Set<number>()
  padAxes = p ? p.axes : []
  if (p) {
    p.buttons.forEach((b, i) => {
      // Analog triggers: `pressed` flips only near full travel on some pads.
      if (b?.pressed || (b?.value ?? 0) > 0.3) pressed.add(i)
    })
    for (let i = 0; i < 4; i++)
      if (p.buttons[12 + i]?.pressed || (p.axes[i < 2 ? 1 : 0] ?? 0) * (i % 2 ? 1 : -1) > 0.56)
        pressed.add(100 + i)
  }
  padGameDown.clear()
  for (const i of pressed) {
    const key = padKeys[i]
    if (key) padGameDown.add(key)
  }
  if (!padSeen) {
    padPrev = pressed
    padSeen = true
    suppressGameOnce = false
    suppressNavOnce = false
    return
  }
  const discardGame = suppressGameOnce,
    discardNav = suppressNavOnce
  suppressGameOnce = false
  suppressNavOnce = false
  for (const i of pressed) {
    if (padPrev.has(i)) continue
    if (!discardGame) {
      const key = padKeys[i]
      if (key) gameQueue.push(key)
    }
    if (!discardNav) {
      const nav = navFor(i)
      if (nav) navQueue.push(nav)
    }
  }
  padPrev = pressed
}

/** Menu navigation edges since the last drain; primes suppression so a button held at (re)entry does not fire. */
export function primeNavEdges() {
  navQueue.length = 0
  suppressNavOnce = true
}
export function drainNavEdges(): string[] {
  const discard = suppressNavOnce
  samplePad()
  if (discard) navQueue.length = 0
  const out = [...navQueue]
  navQueue.length = 0
  return out
}

export class Input {
  held = new Set<string>()
  tapped = new Set<string>()
  padTapped = new Set<string>()
  buttons = new Set<string>()
  mx = 0
  my = 0
  mouse = false
  right = false
  allowCapture = true
  ax = 0
  az = 0
  rx = 0
  ry = 0
  tiltSprint = false
  private abort = new AbortController()
  boardFor(s: Settings) {
    return this.held.has(s.binds.board) || this.buttons.has('Tab')
  }
  get board() {
    return this.down('Tab')
  }
  constructor(private host: HTMLElement) {
    gameQueue.length = 0
    suppressGameOnce = true
    const opts = { signal: this.abort.signal }
    const isGame = (e: Event) => e.target === host || (e.target instanceof Element && host.contains(e.target))
    window.addEventListener(
      'keydown',
      (e) => {
        if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
          e.preventDefault()
        if (!e.repeat) this.tapped.add(e.code)
        this.held.add(e.code)
      },
      opts,
    )
    window.addEventListener('keyup', (e) => this.held.delete(e.code), opts)
    window.addEventListener('blur', () => this.reset(), opts)
    host.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
    window.addEventListener(
      'mousemove',
      (e) => {
        if (document.pointerLockElement === host || isGame(e)) {
          this.mx += e.movementX
          this.my += e.movementY
        }
      },
      opts,
    )
    window.addEventListener(
      'mousedown',
      (e) => {
        if (document.pointerLockElement !== host && !isGame(e)) return
        if (e.button === 0) {
          this.mouse = true
          this.tapped.add('Fire')
        }
        if (e.button === 1) {
          e.preventDefault()
          this.tapped.add('MiddlePump')
        }
        if (e.button === 2) this.right = true
        if (!document.pointerLockElement && this.allowCapture) this.capture()
      },
      opts,
    )
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 0) this.mouse = false
        if (e.button === 2) this.right = false
      },
      opts,
    )
  }
  capture() {
    // Headless Chromium can still confine the Windows desktop cursor.
    // Automated browsers use the existing unlocked motion and button handlers.
    if (navigator.webdriver) return
    try {
      this.host.requestPointerLock?.()?.catch(() => {})
    } catch {
      /* Embedded view: use ordinary motion events. */
    }
  }
  down(key: string) {
    return this.held.has(key) || this.buttons.has(key)
  }
  poll() {
    const discard = suppressGameOnce
    samplePad()
    if (discard) gameQueue.length = 0
    for (const key of gameQueue) {
      this.tapped.add(key)
      this.padTapped.add(key)
    }
    gameQueue.length = 0
    ;[this.ax, this.az] = stick(padAxes[0] ?? 0, padAxes[1] ?? 0)
    ;[this.rx, this.ry] = stick(padAxes[2] ?? 0, padAxes[3] ?? 0, 1.7)
    // Full stick tilt = sprint (pad players expect this; L3 also works).
    this.tiltSprint = Math.hypot(padAxes[0] ?? 0, padAxes[1] ?? 0) > 0.94
    this.buttons = padGameDown
  }
  sample(s: Settings, dt: number): Controls {
    const b = s.binds
    const kDown = (code: string, padCode?: string) =>
      this.held.has(code) || (padCode ? this.buttons.has(padCode) : false)
    const kPress = (code: string, padCode?: string) =>
      this.tapped.has(code) || (padCode ? this.padTapped.has(padCode) : false)
    const down = (k: string) => this.down(k),
      press = (k: string) => this.tapped.has(k)
    const focus = this.buttons.has('Focus') || this.right
    const m = (0.00036 + s.sensitivity * 0.000039) * (focus ? 0.57 : 1),
      r = (0.62 + s.stick * 0.048) * dt * (focus ? 0.43 : 1)
    const jIsBound = [b.forward, b.back, b.left, b.right, b.sprint, b.crouch, b.dive, b.leanLeft, b.leanRight].includes(
      'KeyJ',
    )
    const altFire = !jIsBound && (this.held.has('KeyJ') || this.tapped.has('KeyJ'))
    const altFirePress = !jIsBound && this.tapped.has('KeyJ')
    const input: Controls = {
      forward: +this.held.has(b.forward) - +this.held.has(b.back) - this.az,
      right: +this.held.has(b.right) - +this.held.has(b.left) + this.ax,
      turn: this.mx * m + this.rx * r + (+down('ArrowRight') - +down('ArrowLeft')) * r * 0.62,
      look:
        (this.my * -m - this.ry * r * 0.8 + (+down('ArrowUp') - +down('ArrowDown')) * r * 0.5) *
        (s.invert ? -1 : 1),
      fire: this.mouse || this.buttons.has('Fire') || this.padTapped.has('Fire') || press('Fire') || altFire,
      firePressed: press('Fire') || this.padTapped.has('Fire') || altFirePress,
      fireMode: kPress(b.fireMode),
      pump: kPress(b.pump, 'PadRight') || press('MiddlePump'),
      focus,
      lean: +kDown(b.leanRight, 'KeyE') - +kDown(b.leanLeft, 'KeyQ'),
      sprint:
        kDown(b.sprint, 'ShiftLeft') ||
        (b.sprint === 'ShiftLeft' && this.held.has('ShiftRight')) ||
        this.tiltSprint,
      crouch:
        kDown(b.crouch, 'KeyC') ||
        kPress(b.crouch, 'KeyC') ||
        (b.crouch === 'KeyC' && this.held.has('ControlLeft')),
      dive: kPress(b.dive, 'Space'),
      swap: kPress(b.swap, 'KeyF'),
      reload: kPress(b.reload, 'KeyR'),
      call: kPress(b.callMark, 'KeyG')
        ? 'mark'
        : kPress(b.callPush, 'Digit1')
          ? 'push'
          : kPress(b.callHold, 'Digit2')
            ? 'hold'
            : undefined,
    }
    this.tapped.clear()
    this.padTapped.clear()
    this.mx = this.my = 0
    return input
  }
  reset() {
    gameQueue.length = 0
    suppressGameOnce = true
    this.mx = this.my = 0
    this.mouse = this.right = false
    this.held.clear()
    this.tapped.clear()
    this.padTapped.clear()
  }
  destroy() {
    this.abort.abort()
    this.reset()
  }
}
