import { clamp, DT, LOADERS, MARKERS, type Athlete, type FireMode, type Gear } from './content'
import { clear, resolve, spawnOf, type Bunker, type Point, type Pos } from './field'

export type Call = 'hold' | 'push' | 'mark'
// First-person shoulder travel, shared by live rendering and fixed-tick replay.
export function advanceHand(from: number, hand: number, dt: number) {
  return from + clamp(hand - from, -dt * 9, dt * 9)
}
export interface Controls {
  forward?: number
  right?: number
  turn?: number
  look?: number
  fire?: boolean
  firePressed?: boolean
  fireMode?: boolean
  pump?: boolean
  focus?: boolean
  sprint?: boolean
  crouch?: boolean
  dive?: boolean
  reload?: boolean
  swap?: boolean
  lean?: number
  call?: Call
}
export type Stance = 'Stand' | 'Sprint' | 'Slide' | 'Dive' | 'Crouch'
export type Spot = Point & { time: number; id: number; vx: number; vz: number }
export interface Shape extends Point {
  r: number
}

export class Player {
  x: number
  z: number
  yaw: number
  pitch = 0
  vx = 0
  vz = 0
  height = 1.58
  lean = 0
  stamina = 1
  stride = 0
  eye: Point = { x: 0, y: 1.58, z: 0 }
  shapes: Shape[] = Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0, r: 0 }))
  previousCenters: Point[] = this.shapes.map(() => ({ x: 0, y: 0, z: 0 }))
  side: number
  dir: number
  slot: number
  hand: number
  replayHand?: number
  pose: Stance = 'Stand'
  motion = 0
  rest = 0
  focus = false
  tired = false
  crouching = false
  balls: number
  pods = 3
  reload = 0
  cooldown = 0
  needsPump = false
  triggerDown = false
  fireMode: FireMode = 'auto'
  burstQueue = 0
  instability = 0
  fatigue = 0
  fired = -100
  alive = true
  outTime = -100
  taggedBy = -1
  danger = 0
  // Bot state. Only snapshots from perception ever enter the aim controller.
  path: Pos[] = []
  goal = -1
  travel = 0
  settle = 0
  nextMove = 0
  peek = 1
  peekUntil = 0
  hideUntil = 0
  rushed = false
  intent = 'Break'
  seen: Spot | null = null
  lockAt = 0
  burst = 0
  wait = 0
  errorX = 0
  errorY = 0
  think = 0
  lastOrder = -10
  supportUntil = 0
  partner = -1
  checkedAt = -1
  shifting = false
  previousStride = 0
  previousYaw = 0
  previousPitch = 0
  previousX = 0
  previousZ = 0
  recycle = false
  constructor(
    public id: number,
    public athlete: Athlete,
    public gear: Gear,
    public limit = 0,
  ) {
    this.side = id < 5 ? 0 : 1
    this.dir = this.side ? -1 : 1
    this.slot = id % 5
    const spawn = spawnOf(this.slot)
    this.x = spawn.x
    this.z = this.dir * spawn.zAbs
    this.yaw = this.side ? Math.PI : 0
    this.hand = gear.hand
    this.fireMode = gear.fireMode ?? 'auto'
    this.balls = this.capacity
    if (limit) this.pods = 0
    this.sync([])
    this.snapshotPose()
  }
  get loader() {
    return LOADERS[this.gear.hopper]
  }
  get marker() {
    return MARKERS[this.gear.marker]
  }
  get capacity() {
    return this.limit || this.loader.size
  }
  get stroke() {
    return this.marker.pump && this.cooldown ? Math.sin(Math.PI * this.cooldown / this.marker.interval) ** 2 : 0
  }
  get scatter() {
    const aim = 1.8 - this.athlete.aim / 100
    const brace = (this.focus ? 0.58 : 1) * (this.pose === 'Crouch' ? 0.83 : 1)
    return (this.marker.scatter * brace + this.instability * 0.017 + this.fatigue * 0.006) * aim
  }
  get mobile() {
    return this.motion > 0 || this.pose === 'Sprint'
  }
  get speed() {
    return Math.sqrt(this.vx * this.vx + this.vz * this.vz)
  }
  private snapshotPose() {
    // Preserve the tick's starting pose, including lean and crouch. Body separation can
    // update the end pose several times, so take the snapshot once before movement.
    for (let i = 0; i < this.shapes.length; i++) {
      const start = this.previousCenters[i], end = this.shapes[i]
      start.x = end.x
      start.y = end.y
      start.z = end.z
    }
  }
  move(input: Controls, obstacles: Bunker[]) {
    this.snapshotPose()
    this.previousStride = this.stride
    this.previousYaw = this.yaw
    this.previousPitch = this.pitch
    this.previousX = this.x
    this.previousZ = this.z
    this.yaw += input.turn || 0
    this.pitch = clamp(this.pitch + (input.look || 0), -1.32, 1.32)
    if (input.swap) this.hand *= -1
    this.cooldown = Math.max(0, this.cooldown - 1)
    this.danger = Math.max(0, this.danger - DT * 0.72)
    this.rest = Math.max(0, this.rest - DT)
    this.motion = Math.max(0, this.motion - DT)
    const forward = input.forward || 0,
      right = input.right || 0
    const len = Math.sqrt(forward ** 2 + right ** 2)
    const sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw)
    const dx = (forward * sn + right * cs) / Math.max(1, len)
    const dz = (-forward * cs + right * sn) / Math.max(1, len)
    const oldSpeed = this.speed
    if (!this.motion) {
      const run = input.sprint && len > 0.12 && !input.fire && !input.focus && !this.tired
      if (
        !this.rest &&
        this.stamina > 0.09 &&
        (input.dive || (input.crouch && !this.crouching && (run || this.pose === 'Sprint')))
      ) {
        this.pose = input.dive ? 'Dive' : 'Slide'
        this.motion = input.dive ? 0.7 : 0.54
        this.rest = 1.25
        // Keep momentum into a slide. A grounded dive can still start from rest.
        const thrust = input.dive ? 6.3 : 4.8
        const x = this.vx * 0.68 + (len > 0.1 ? dx : sn) * thrust
        const z = this.vz * 0.68 + (len > 0.1 ? dz : -cs) * thrust
        const scale = Math.min(1, 8.6 / (Math.hypot(x, z) || 1))
        this.vx = x * scale
        this.vz = z * scale
        this.stamina = Math.max(0, this.stamina - 0.13)
      } else {
        this.pose = input.crouch ? 'Crouch' : run ? 'Sprint' : 'Stand'
        const pace = (0.7 + this.athlete.pace * 0.00375) * this.marker.agility
        const lateral = Math.abs(right) / Math.max(1, len)
        const paceFactor = run
          ? (1 - .27 * Math.max(0, -forward / len) - .09 * lateral ** 2) * (.9 + .1 * this.stamina)
          : 1 - .07 * lateral
        const speed = (input.crouch ? 2.47 : run ? 6.85 : input.focus ? 2.65 : 4.32) * pace * paceFactor
        // Spend one acceleration budget across both axes, including reversals.
        const ax = dx * speed - this.vx, az = dz * speed - this.vz
        const braking = ax * this.vx + az * this.vz < 0
        // Loaded changes of direction cost more than a straight stop.
        const turn = Math.abs(dx * this.vz - dz * this.vx) / Math.max(1, oldSpeed)
        const accel = (braking ? 36 : run ? 22 : 27) * (1 - .29 * turn)
        const gain = Math.min(1, accel * DT / (Math.hypot(ax, az) || 1))
        this.vx += ax * gain
        this.vz += az * gain
      }
    } else {
      this.vx *= 0.966
      this.vz *= 0.966
    }
    this.stamina = clamp(this.stamina + DT * (this.pose === 'Sprint' ? -0.17 : this.motion ? 0 : 0.24), 0, 1)
    this.crouching = !!input.crouch
    this.tired = this.stamina <= 0 || (this.tired && this.stamina < 0.23)
    const ox = this.x,
      oz = this.z
    this.x += this.vx * DT
    this.z += this.vz * DT
    resolve(this, obstacles)
    this.vx = (this.x - ox) / DT
    this.vz = (this.z - oz) / DT
    const speed = this.speed
    this.stride += speed * DT
    // Stopping after a sprint or slide takes a beat. Crouch and focus help recover.
    this.instability = Math.max(this.mobile ? 1 : Math.max(oldSpeed, speed) / 7,
      this.instability - DT * (input.focus || input.crouch ? 4.6 : 3.3))
    this.fatigue = Math.max(0, this.fatigue - 2.7 * DT)
    const low = this.pose === 'Slide' ? 0.64 : this.pose === 'Dive' ? 0.41 : 0.86
    const target = this.pose === 'Stand' ? 1.58 : this.pose === 'Sprint' ? 1.4 : low
    this.height += (target - this.height) * 0.25
    this.focus = !!input.focus && !this.mobile
    const snap = this.mobile ? 0 : clamp(input.lean || 0, -1, 1)
    this.lean += (snap - this.lean) * 0.32
    this.sync(obstacles)
    if (input.reload && !this.limit && !this.reload && !(this.marker.pump && this.cooldown) && this.pods && this.balls < this.capacity)
      this.reload = this.loader.seconds
    if (this.reload) {
      this.reload = Math.max(0, this.reload - DT)
      if (!this.reload) {
        this.pods--
        this.balls = this.loader.size
      }
    }
  }
  sync(obstacles: Bunker[]) {
    const sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw)
    const pos = { x: this.x, z: this.z, y: this.height }
    let offset = 0.65 * this.lean
    if (Math.abs(offset) > 0.005) {
      while (
        Math.abs(offset) > 0.005 &&
        !clear(obstacles, pos, { x: this.x + offset * cs, y: this.height, z: this.z + offset * sn }, 0.14)
      )
        offset *= 0.7
      this.lean = offset / 0.65
    }
    this.eye.x = this.x + offset * cs
    this.eye.z = this.z + offset * sn
    this.eye.y = this.height - Math.abs(offset) * 0.13
    const h = this.eye.y
    const set = (i: number, f: number, y: number, r: number, side = 0, front = 0) => {
      const s = this.shapes[i]
      s.x = this.x + (f * offset + side) * cs + sn * front
      s.z = this.z + (f * offset + side) * sn - cs * front
      s.y = y
      s.r = r
    }
    set(0, 1, h, 0.194)
    set(1, 0.72, h * 0.8, 0.265)
    set(2, 0.34, h * 0.594, 0.247)
    set(3, 0.07, h * 0.36, 0.218)
    set(4, 0, h * 0.135, 0.19)
    set(5, 0.82, h - 0.2, 0.13, 0.19 * this.hand, 0.24)
    set(6, 0.89, h - 0.02, 0.12, 0.19 * this.hand, 0.29)
  }
}
