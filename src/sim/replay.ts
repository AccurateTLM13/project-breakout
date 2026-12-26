import { clamp, DT, POINT_SECONDS, type MatchSpec } from './content'
import { Match } from './match'
import { recordPresentation } from '../vale6f/rules'
import type { Impact } from './paint'
import { advanceHand, type Stance } from './player'

const poses: Stance[] = ['Stand', 'Sprint', 'Crouch', 'Dive', 'Slide']
const width = 25
const size = 10 * width
const frames = Math.ceil(POINT_SECONDS / DT) + 1
export type Moment = { time: number; actor: number; target: number; label: string }

// One competitive point in memory. Geometry, AI, the contact board and career data
// are never captured. Seeking writes only into a presentation-only match.
export class PointTape {
  private actors = new Float32Array(frames * size)
  private paint: Float32Array[] = []
  private presentation: ReturnType<typeof recordPresentation>[] = []
  readonly hits: { time: number; hit: Impact }[] = []
  readonly moments: Moment[] = []
  readonly view: Match
  duration = 0
  constructor(spec: MatchSpec) {
    this.view = new Match({ ...spec, watch: true })
    this.view.phase = 'live'
  }
  reset() {
    this.presentation.length = 0
    this.paint.length = this.hits.length = this.moments.length = 0
    this.duration = 0
  }
  record(game: Match) {
    const t = game.ticks
    if (game.practice || game.phase === 'ready' || t >= frames) return
    this.duration = game.seconds
    const a = this.actors
    for (const p of game.players) {
      let j = t * size + p.id * width
      a[j++] = p.x
      a[j++] = p.z
      a[j++] = p.yaw
      a[j++] = p.pitch
      a[j++] = p.height
      a[j++] = p.lean
      a[j++] = p.vx
      a[j++] = p.vz
      a[j++] = p.stride
      a[j++] = p.eye.x
      a[j++] = p.eye.y
      a[j++] = p.eye.z
      a[j++] = p.cooldown
      a[j++] = p.reload
      a[j++] = p.fired
      a[j++] = p.hand
      a[j++] = Number(p.focus)
      a[j++] = Number(p.alive)
      a[j++] = p.outTime
      a[j++] = poses.indexOf(p.pose)
      a[j++] = p.motion
      a[j++] = p.balls
      a[j++] = p.pods
      a[j++] = Number(p.needsPump)
      // Cuts use a large render delta. Derive hand travel from point time
      // instead of letting that delta snap the marker to the other shoulder.
      a[j] = t ? advanceHand(a[j - size], p.hand, DT) : p.hand
    }
    const balls = new Float32Array(game.balls.length * 8)
    let j = 0
    for (const b of game.balls) {
      balls[j++] = b.x
      balls[j++] = b.y
      balls[j++] = b.z
      balls[j++] = b.vx
      balls[j++] = b.vy
      balls[j++] = b.vz
      balls[j++] = b.by
      balls[j++] = b.age
    }
    this.paint[t] = balls
    this.presentation[t] = recordPresentation(game)
    for (const event of game.effects) {
      if (event.kind !== 'paint') continue
      const hit = event.hit
      this.hits.push({ time: game.seconds, hit })
      if (hit.target >= 0) {
        const by = game.players[hit.by], out = game.players[hit.target]
        this.moments.push({ time: game.seconds, actor: by.id, target: out.id,
          label: `${by.athlete.name} tagged ${out.athlete.name}` })
      }
    }
    if (game.phase === 'final' || game.phase === 'point') {
      const winner = game.players.filter(p => p.alive && p.side === game.winner)
        .sort((a, b) => a.dir * a.z - b.dir * b.z)[0]
      if (game.reason !== 'Elimination' || !this.moments.length)
        this.moments.push({ time: game.seconds, actor: winner?.id ?? game.winner * 5, target: -1,
          label: winner ? `${winner.athlete.name} · ${game.reason}` : game.reason })
    }
  }
  // Sample only the past part of a route for the broadcast overlay.
  trail(id: number, seconds: number) {
    const tick = Math.floor(clamp(seconds, 0, this.duration) / DT)
    const path = []
    for (let f = tick; f >= Math.max(0, tick - 180); f -= 6) {
      const i = size * f + id * width
      path.push({ x: this.actors[i], z: this.actors[i + 1] })
    }
    return path
  }
  seek(seconds: number) {
    const g = this.view
    g.seconds = clamp(seconds, 0, this.duration)
    const frame = g.seconds / DT, tick = Math.floor(frame + 1e-7)
    g.ticks = tick
    const a = this.actors
    const alpha = this.paint[tick + 1] ? Math.max(0, frame - tick) : 0
    for (const p of g.players) {
      let j = tick * size + p.id * width
      const mix = () => {
        const i = j++
        return alpha ? a[i] + (a[i + size] - a[i]) * alpha : a[i]
      }
      p.x = mix()
      p.z = mix()
      p.yaw = mix()
      p.pitch = mix()
      p.height = mix()
      p.lean = mix()
      p.vx = mix()
      p.vz = mix()
      p.stride = mix()
      p.eye.x = mix()
      p.eye.y = mix()
      p.eye.z = mix()
      p.cooldown = mix()
      p.reload = mix()
      p.fired = a[j++]
      p.hand = a[j++]
      p.focus = !!a[j++]
      p.alive = !!a[j++]
      p.outTime = a[j++]
      p.pose = poses[a[j++]]
      p.motion = mix()
      p.balls = a[j++]
      p.pods = a[j++]
      p.needsPump = !!a[j++]
      p.replayHand = mix()
    }
    const balls = this.paint[tick]
    g.balls.length = 0
    if (balls) for (let i = 0; i < balls.length; i += 8) {
      const dt = alpha * DT
      g.balls.push({
        x: balls[i] + dt * balls[i + 3], y: balls[i + 1] + dt * balls[i + 4],
        z: balls[i + 2] + dt * balls[i + 5], vx: balls[i + 3], vy: balls[i + 4],
        vz: balls[i + 5], by: balls[i + 6], age: balls[i + 7] + dt,
      })
    }
    this.presentation[tick]?.(g)
    return g
  }
}
