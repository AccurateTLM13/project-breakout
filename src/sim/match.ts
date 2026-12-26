import { DT, FIRE_MODES, MARKERS, matchGear, POINT_SECONDS, ROUTES, squad, VARIANTS, type MatchSpec } from './content'
import { clip, dist2, lane, makeRangeLayout, navigation, resolve, type Bunker, type Navigation, type Pos } from './field'
import { advance, launch, sample } from '../vale6f/rules'
import { botGear, type Ball, type Impact, type RangeTarget } from './paint'
import { Player, type Call, type Controls, type Spot } from './player'
import { assign, drive } from './tactics'

export type Phase = 'ready' | 'live' | 'point' | 'final'
export type Order = Pos & { type: Call; at: number }
export type Radio = { speaker: string; message: string; at: number }
export type Feed = { by: number; out: number; at: number }
export type Effect =
  | { kind: 'shot' | 'pump' | 'step' | 'slide' | 'load' | 'out' | 'call'; player: number }
  | { kind: 'paint'; hit: Impact }
  | { kind: 'target'; target: number }
export type Stat = { tags: number; outs: number; shots: number; friendly: number; reloads: number }
/** Read model for result recording: plain values career and presentation consumers may rely on. */
export interface Outcome {
  phase: Phase
  winner: number
  score: [number, number]
  stats: Stat[]
  mode: MatchSpec['mode']
}
const empty = (): Stat => ({ tags: 0, outs: 0, shots: 0, friendly: 0, reloads: 0 })

export class Match {
  phase: Phase = 'ready'
  nav: Navigation
  players: Player[] = []
  stats = Array.from({ length: 10 }, empty)
  score = [0, 0]
  live = [5, 5]
  ticks = 0
  seconds = 0
  countdown = 3
  duration = 0
  winner = -1
  reason = ''
  lastTag = -1
  firstTag = -1
  control = 0
  targets: RangeTarget[] = []
  rangeHits = 0
  lastRangeDist = 0
  private rangeBunkers: Bunker[] = []
  balls: Ball[] = []
  effects: Effect[] = []
  feed: Feed[] = []
  radio: Radio[] = []
  contacts: Map<number, Spot>[] = [new Map(), new Map()]
  orders: (Order | null)[] = [null, null]
  lastCall = -10
  nextRadio = 0
  report = {
    routes: 0,
    arrivals: 0,
    sight: 0,
    suppress: 0,
    hidden: 0,
    rush: 0,
    hits: 0,
    peak: 0,
    splats: 0,
    reposition: 0,
    support: 0,
    rotations: 0,
    messages: 0,
    pointLog: [] as { side: number; reason: string; seconds: number }[],
  }
  readonly spec: MatchSpec
  private seed: number
  private commands: Controls[] = []
  constructor(spec: MatchSpec) {
    const variant = spec.mode === 'quick' || spec.mode === 'daily' ? spec.variant : 0
    this.spec = { ...spec, variant, routes: [...spec.routes], gear: matchGear(spec.gear, variant) }
    this.seed = spec.seed >>> 0
    this.nav = navigation(spec.field, spec.flip)
    if (spec.mode === 'range') this.rangeBunkers = makeRangeLayout().bunkers
    this.prepare()
  }
  /**
   * Full deterministic reset for capture-mode scenario staging: reseed, zero
   * score/stats, and prepare a fresh point (works from final too). The normal
   * game never calls this.
   */
  restart(seed: number) {
    this.seed = seed >>> 0
    this.score = [0, 0]
    this.stats = Array.from({ length: 10 }, empty)
    this.duration = 0
    this.report = {
      routes: 0, arrivals: 0, sight: 0, suppress: 0, hidden: 0, rush: 0,
      hits: 0, peak: 0, splats: 0, reposition: 0, support: 0, rotations: 0,
      messages: 0, pointLog: [],
    }
    this.phase = 'ready'
    this.prepare()
  }
  /** Replace this match's breakout routes; the caller's array is copied, never aliased. */
  setRoutes(routes: number[]) {
    this.spec.routes = [...routes]
  }
  outcome(): Outcome {
    return {
      phase: this.phase,
      winner: this.winner,
      score: [this.score[0], this.score[1]],
      stats: this.stats,
      mode: this.spec.mode,
    }
  }
  /**
   * FNV-1a over quantized authoritative state. Lockstep peers exchange this
   * each tick; a mismatch means the sims diverged and a snapshot must repair.
   * Quantization absorbs last-bit float noise between engines.
   */
  checksum(): number {
    let hash = 2166136261
    const mix = (n: number) => { hash = Math.imul(hash ^ (n | 0), 16777619) }
    const mixq = (v: number) => mix(Math.round(v * 10000))
    mix(this.ticks)
    mix(this.phase === 'ready' ? 1 : this.phase === 'live' ? 2 : this.phase === 'point' ? 3 : 4)
    mixq(this.countdown)
    mix(this.score[0]); mix(this.score[1]); mix(this.live[0]); mix(this.live[1])
    mix(this.seed)
    for (const p of this.players) {
      mixq(p.x); mixq(p.z); mixq(p.yaw); mixq(p.pitch); mixq(p.vx); mixq(p.vz)
      mix(p.alive ? 1 : 0); mix(p.balls); mix(p.pods); mix(p.hand)
      mixq(p.cooldown); mixq(p.reload); mixq(p.stamina); mixq(p.lean)
      mix(['Stand', 'Sprint', 'Slide', 'Dive', 'Crouch'].indexOf(p.pose))
      mix(this.stats[p.id].shots); mix(this.stats[p.id].tags); mix(this.stats[p.id].outs)
    }
    mix(this.balls.length)
    for (const b of this.balls) {
      mix(b.by); mixq(b.x); mixq(b.y); mixq(b.z); mixq(b.vx); mixq(b.vy); mixq(b.vz)
    }
    return hash >>> 0
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  noise() {
    return this.random() + this.random() + this.random() - 1.5
  }
  get field() {
    return this.range ? this.rangeBunkers : this.nav.layout.bunkers
  }
  get practice() {
    return this.spec.mode === 'practice'
  }
  get range() {
    return this.spec.mode === 'range'
  }
  get remaining() {
    return Math.max(0, (this.practice ? 90 : POINT_SECONDS) - this.seconds)
  }
  get number() {
    return this.score[0] + this.score[1] + (this.phase === 'point' || this.phase === 'final' ? 0 : 1)
  }
  prepare() {
    if (this.phase === 'final') return
    this.phase = this.range ? 'live' : 'ready'
    this.ticks = 0
    this.countdown = this.range ? 0 : 3
    this.seconds = 0
    this.winner = -1
    this.lastTag = -1
    this.firstTag = -1
    this.control = 0
    this.rangeHits = 0
    this.lastRangeDist = 0
    this.nextRadio = 2
    this.lastCall = -10
    this.feed = []
    this.radio = []
    this.effects = []
    this.balls = []
    this.live = [this.practice || this.range ? 1 : 5, this.range ? 0 : 5]
    this.orders = [null, null]
    this.contacts.forEach((map) => map.clear())
    this.players = []
    this.targets = this.range ? this.createRangeTargets() : []
    const { spec } = this
    const away = squad(spec.away)
    const rules = VARIANTS[spec.variant]
    for (let id = 0; id < 10; id++) {
      const gear = id ? botGear(id, rules.pump) : spec.gear
      const p = new Player(id, id < 5 ? spec.squad[id] : away[id - 5], gear, rules.paint)
      if (this.practice && id > 0 && id < 5) p.alive = false
      if (this.range) {
        if (id > 0) p.alive = false
        else {
          p.x = 0
          p.z = 19
          p.yaw = 0
          p.sync(this.field)
        }
      }
      this.players.push(p)
    }
    if (this.range) return
    const change = this.score[0] > this.score[1] && this.number > 1
    const awayPlan = change ? (spec.away + this.number - 1) % ROUTES.length : spec.away
    for (const p of this.players) {
      if (!p.alive || (!p.id && !spec.watch)) continue
      const which = p.side ? ROUTES[awayPlan][p.slot] + this.nav.layout.count : spec.routes[p.slot]
      assign(this, p, which)
    }
  }
  private createRangeTargets(): RangeTarget[] {
    const specs: [number, number, number, number, number, number, number][] = [
      // [baseX, y, z, radius, moveRange, speed, distance]
      [-3.8, 1.45, 9, 0.44, 0, 0, 10],
      [3.8, 1.45, 9, 0.44, 0, 0, 10],
      [0, 1.5, 1, 0.46, 0, 0, 18],
      [-7.2, 1.48, 1, 0.46, 2.5, 1.65, 18],
      [7.2, 1.48, 1, 0.46, 2.5, 1.9, 18],
      [0, 1.52, -7, 0.5, 4.4, 2.1, 26],
      [8.2, 1.52, -7, 0.5, 0, 0, 26],
      [0, 1.58, -16, 0.58, 5.5, 1.45, 35],
    ]
    return specs.map(([baseX, y, z, r, range, speed, distance], id) => ({
      id,
      x: baseX,
      y,
      z,
      baseX,
      r,
      range,
      speed,
      phase: id * 1.3,
      distance,
      moving: range > 0,
      hitAt: -100,
      hits: 0,
    }))
  }
  takeover(id: number): boolean {
    if (this.spec.watch || this.practice || this.range || this.phase !== 'live') return false
    if (this.players[this.control]?.alive) return false
    const target = this.players[id]
    if (!target || target.side !== 0 || !target.alive) return false
    this.control = id
    target.burst = 0
    target.seen = null
    target.path = []
    target.goal = -1
    target.wait = 0
    target.triggerDown = false
    target.burstQueue = 0
    return true
  }
  setMarker(index: number) {
    if (!this.range) return
    const m = ((index % MARKERS.length) + MARKERS.length) % MARKERS.length
    const me = this.players[0]
    me.gear = { ...me.gear, marker: m }
    me.fired = -100
    me.balls = me.capacity
    me.pods = 3
    me.reload = 0
    me.cooldown = 0
    me.needsPump = false
    me.burstQueue = 0
    me.triggerDown = false
  }
  resetRange() {
    if (!this.range) return
    this.rangeHits = 0
    this.lastRangeDist = 0
    this.stats[0] = empty()
    for (const t of this.targets) {
      t.hits = 0
      t.hitAt = -100
    }
    // Reset the cycle, but a held input must not count as a new press.
    const me = this.players[0], held = me.triggerDown
    this.setMarker(me.gear.marker)
    me.triggerDown = held
  }
  speak(p: Player, message: string) {
    if (p.side || this.practice) return
    this.radio.unshift({ speaker: p.athlete.name, message, at: this.seconds })
    this.radio.length = Math.min(3, this.radio.length)
    this.report.messages++
    this.effects.push({ kind: 'call', player: p.id })
  }
  issue(p: Player, type: Call) {
    if (this.seconds - this.lastCall < 0.45 || this.practice) return
    this.lastCall = this.seconds
    const dx = Math.sin(p.yaw) * 48 * Math.cos(p.pitch),
      dz = -Math.cos(p.yaw) * 48 * Math.cos(p.pitch)
    const dy = Math.sin(p.pitch) * 48
    let t = dy < 0 ? Math.min(1, -p.eye.y / dy) : 1
    for (const b of this.field) t = Math.min(t, clip(b, p.eye, dx, dy, dz))
    const x = p.eye.x + dx * t,
      z = p.eye.z + dz * t
    this.orders[0] = { x, z, at: this.seconds, type }
    this.speak(
      p,
      type === 'hold' ? 'Hold cover!' : type === 'push' ? 'Push up!' : `Watch ${lane(x, this.spec.flip)}!`,
    )
  }
  private operate(p: Player, command: Controls) {
    const landing = !p.motion
    const stride = Math.floor(p.stride / 1.19)
    const loading = p.reload
    p.move(command, this.field)
    if (landing && p.motion) this.effects.push({ kind: 'slide', player: p.id })
    else if (!p.motion && Math.floor(p.stride / 1.19) !== stride && p.speed > .8)
      this.effects.push({ kind: 'step', player: p.id })
    if (!loading && p.reload) this.effects.push({ kind: 'load', player: p.id })
    if (loading && !p.reload) this.stats[p.id].reloads++
    if ((this.practice || this.range) && !p.id) p.pods = 3
    if (command.fireMode && !p.marker.pump) {
      p.fireMode = FIRE_MODES[(FIRE_MODES.indexOf(p.fireMode) + 1) % FIRE_MODES.length]
      p.burstQueue = 0
    }
    // A full release and press can happen between two fixed steps, especially on slow frames.
    const pressed = !!(command.fire && (command.firePressed || !p.triggerDown))
    p.triggerDown = !!command.fire
    if (p.reload || !p.balls) {
      p.burstQueue = 0
      return
    }
    if (p.cooldown) return
    if (p.needsPump) {
      if (command.pump) {
        p.needsPump = false
        p.cooldown = p.marker.interval
        this.effects.push({ kind: 'pump', player: p.id })
      }
      return
    }
    if (p.mobile) {
      p.burstQueue = 0
      return
    }
    let fire = false
    if (p.marker.pump) {
      fire = pressed
    } else if (p.fireMode === 'semi') {
      fire = pressed
    } else if (p.fireMode === 'burst') {
      if (pressed && p.burstQueue === 0) p.burstQueue = 3
      if (p.burstQueue > 0) {
        fire = true
        p.burstQueue--
      }
    } else {
      fire = !!command.fire
    }
    if (!fire) return
    this.stats[p.id].shots++
    p.balls--
    if (p.marker.pump) p.needsPump = true
    else p.cooldown = p.marker.interval
    p.fired = this.seconds
    const scatter = p.scatter
    this.balls.push(launch(p, this.field, this.noise() * scatter, this.noise() * scatter))
    p.fatigue = Math.min(1, p.fatigue + 0.43)
    this.effects.push({ kind: 'shot', player: p.id })
  }
  private eliminate(hit: Impact) {
    const { by, target } = hit
    const out = this.players[target],
      scorer = this.players[by]
    out.alive = false
    out.outTime = this.seconds
    out.taggedBy = by
    this.contacts[1 - out.side].delete(target)
    for (const player of this.players) {
      if (player.seen?.id === target) {
        player.seen = null
        player.burst = 0
      }
    }
    this.live[out.side]--
    this.stats[target].outs++
    if (scorer.side === out.side) this.stats[by].friendly++
    else {
      if (this.firstTag < 0) this.firstTag = scorer.side
      this.stats[by].tags++
      if (by === this.control) this.lastTag = this.seconds
    }
    this.feed.unshift({ by, out: target, at: this.seconds })
    if (this.feed.length > 4) this.feed.pop()
    this.report.hits++
    this.effects.push({ kind: 'out', player: out.id })
    const mate = this.players.find((p) => p.id > 0 && !p.side && p.alive)
    if (mate && !this.practice)
      this.speak(mate, out.side ? `${this.live[1]} left!` : `${out.athlete.name} is out!`)
  }
  /**
   * Advance one tick. `input` drives the control slot; `driven` supplies
   * externally ordered Controls for other slots (lockstep remote humans).
   * Slots without an entry stay bot-driven, so offline play is unchanged.
   */
  step(input: Controls = {}, driven: Readonly<Record<number, Controls>> = {}) {
    this.effects.length = 0
    if (this.phase === 'point' || this.phase === 'final') return
    if (this.phase === 'ready') {
      if (!this.spec.watch) {
        // Every driven human may look around during the countdown; bots hold.
        for (const p of this.players) {
          const command = p.id === this.control ? input : driven[p.id]
          if (!command) continue
          p.yaw += command.turn || 0
          p.pitch = Math.max(-1.32, Math.min(1.32, p.pitch + (command.look || 0)))
          if (command.swap) p.hand *= -1
        }
      }
      sample(this)
      this.countdown = Math.max(0, this.countdown - DT)
      if (this.countdown < 1e-6) {
        this.countdown = 0
        this.phase = 'live'
      }
      return
    }
    this.ticks++
    this.seconds = this.ticks * DT
    if (this.range) {
      for (const t of this.targets) {
        if (t.moving) t.x = t.baseX + Math.sin(this.seconds * t.speed + t.phase) * t.range
      }
    }
    // Snapshot intentions before moving any body. All perceptions see the same world time.
    const actor = this.players[this.control]
    if (!this.spec.watch && actor.alive && input.call) this.issue(actor, input.call)
    if (!this.spec.watch) for (const key of Object.keys(driven)) {
      const p = this.players[Number(key)], command = driven[Number(key)]
      if (p && p.id !== this.control && p.alive && command.call) this.issue(p, command.call)
    }
    for (const p of this.players) {
      if (p.alive) this.commands[p.id] = !this.spec.watch && p.id === this.control ? input : driven[p.id] ?? drive(this, p)
    }
    for (const p of this.players) {
      if (!p.alive) {
        if (this.practice && p.side && this.seconds - p.outTime > 1.6) {
          const fresh = new Player(p.id, p.athlete, p.gear)
          this.players[p.id] = fresh
          this.live[1]++
          assign(this, fresh, ROUTES[Math.floor(this.random() * 4)][p.slot] + this.nav.layout.count)
        }
        continue
      }
      this.operate(p, this.commands[p.id])
    }
    this.separate()
    sample(this)
    this.report.peak = Math.max(this.report.peak, this.balls.length)
    let count = 0
    for (const ball of this.balls) {
      const hit = advance(ball, this.field, this.players, this.range ? this.targets : undefined)
      if (!hit) {
        this.balls[count++] = ball
        continue
      }
      if (hit === 'gone') continue
      this.effects.push({ kind: 'paint', hit })
      this.report.splats++
      if (hit.rangeTarget !== undefined) {
        const rt = this.targets[hit.rangeTarget]
        if (rt) {
          rt.hits++
          rt.hitAt = this.seconds
          this.rangeHits++
          this.lastTag = this.seconds
          const shooter = this.players[hit.by]
          this.lastRangeDist = shooter ? Math.round(Math.hypot(hit.x - shooter.x, hit.z - shooter.z)) : rt.distance
          this.effects.push({ kind: 'target', target: rt.id })
        }
      } else if (hit.target >= 0) this.eliminate(hit)
    }
    this.balls.length = count
    this.checkPoint()
  }
  private separate() {
    for (const a of this.players) {
      if (!a.alive) continue
      for (let i = a.id + 1; i < this.players.length; i++) {
        const b = this.players[i]
        if (!b.alive || dist2(a, b) >= 0.25) continue
        const length = Math.max(0.0001, Math.sqrt(dist2(a, b)))
        const f = ((0.5 - length) * 0.5) / length
        const dx = (a.x - b.x || (length === 0.0001 ? 0.0001 : 0)) * f,
          dz = (a.z - b.z) * f
        a.x += dx
        a.z += dz
        b.x -= dx
        b.z -= dz
        resolve(a, this.field)
        resolve(b, this.field)
        a.sync(this.field)
        b.sync(this.field)
      }
    }
  }
  checkPoint() {
    if (this.phase !== 'live' || this.range) return
    if (this.practice) {
      if (!this.remaining) {
        this.reason = 'Drill complete'
        this.phase = 'final'
        this.duration = this.seconds
      }
      return
    }
    // Award only after the entire tick. A trade cannot award two points.
    for (const p of this.players) {
      if (p.alive && dist2(p, { x: 0, z: -22.6 * p.dir }) < 1.44) return this.award(p.side, 'Buzzer')
    }
    if (this.live[0] && this.live[1] && this.remaining > 0) return
    if (this.live[0] !== this.live[1]) {
      return this.award(
        +(this.live[1] > this.live[0]),
        this.live.includes(0) ? 'Elimination' : 'Players alive',
      )
    }
    const best = [-Infinity, -Infinity]
    for (const p of this.players) if (p.alive) best[p.side] = Math.max(best[p.side], -p.z * p.dir)
    if (best[0] !== best[1]) return this.award(+(best[1] > best[0]), 'Field position')
    if (this.firstTag !== -1) return this.award(this.firstTag, 'First tag')
    this.award((this.spec.seed + this.number) & 1, 'Draw lot')
  }
  private award(side: number, reason: string) {
    this.score[side]++
    this.winner = side
    this.reason = reason
    this.duration += this.seconds
    this.phase = this.score[side] === this.spec.race ? 'final' : 'point'
    this.report.pointLog.push({ side, reason, seconds: this.seconds })
  }
}

export function simulate(spec: MatchSpec, inspect?: (game: Match) => void) {
  if (spec.mode === 'practice' || spec.mode === 'range') throw new Error('Select a competitive format')
  const game = new Match({ ...spec, watch: true })
  const limit = Math.ceil((POINT_SECONDS + 4) / DT) * (spec.race * 2 - 1)
  let i = 0
  while (game.phase !== 'final') {
    if (++i > limit) throw new Error(`Match ${spec.seed} exceeded format bound`)
    if (game.phase === 'point') game.prepare()
    game.step()
    inspect?.(game)
  }
  return game
}
