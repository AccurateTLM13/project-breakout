import { clamp, DT, type MatchSpec } from './content'
import { clear, dist, dist2, lane, stance, type Bunker, type Navigation, type Pos } from './field'
import type { Match, Order } from './match'
import type { Controls, Player, Spot } from './player'

/** Exactly what bot tactics may read or mutate on a match — the declared seam between tactics and Match. */
export interface TacticsContext {
  field: Bunker[]
  nav: Navigation
  players: Player[]
  contacts: Map<number, Spot>[]
  orders: (Order | null)[]
  live: number[]
  seconds: number
  nextRadio: number
  practice: boolean
  remaining: number
  spec: MatchSpec
  report: Match['report']
  random(): number
  noise(): number
  speak(p: Player, message: string): void
}

export function assign(g: TacticsContext, p: Player, index: number) {
  const b = g.field[index]
  p.goal = index
  p.peek = g.random() < 0.5 ? 1 : -1
  if (b && g.contacts[p.side].size) {
    // Pick a usable edge based on recent team reports, not the real opponent positions.
    const exposure = (sign: number) => {
      const pos = stance(b, p.dir, sign)
      const eye = { x: pos.x + sign * .64, z: pos.z, y: b.h < 1.1 ? .8 : 1.5 }
      let options = 0
      for (const seen of g.contacts[p.side].values())
        if (g.seconds - seen.time < 2.5 && clear(g.field, eye, seen)) options++
      return options === 1 ? 3 : options > 1 ? 1 : 0
    }
    if (exposure(-p.peek) > exposure(p.peek)) p.peek *= -1
  }
  const target = b ? stance(b, p.dir, p.peek) : { x: 0, z: -22.45 * p.dir }
  p.path = g.nav.path(p, target)
  if (!p.path.length) p.nextMove = g.seconds + 0.85
  p.travel = g.seconds + 2.6 + dist(p, target) / 3
  p.rushed = index === -1
  p.recycle = false
  p.supportUntil = 0
  p.partner = -1
  p.checkedAt = -1
  p.shifting = false
  g.report.routes++
  if (p.rushed) g.report.rush++
}

function perceive(g: TacticsContext, p: Player, skill: number) {
  const t = g.seconds,
    mem = g.contacts[p.side]
  const forwardX = Math.sin(p.yaw),
    forwardZ = -Math.cos(p.yaw)
  let best = Infinity,
    chosen: Spot | null = null
  for (const other of g.players) {
    if (!other.alive || other.side === p.side) continue
    const range = dist(p, other)
    const dot = ((other.x - p.x) * forwardX + (other.z - p.z) * forwardZ) / Math.max(0.01, range)
    if (dot < 0.24 && range > 3.3) continue
    const face = clear(g.field, p.eye, other.eye)
    if (!face && !clear(g.field, p.eye, other.shapes[1])) {
      g.report.hidden++
      continue
    }
    g.report.sight++
    const spot: Spot = {
      x: other.eye.x,
      z: other.eye.z,
      y: face ? other.eye.y - 0.13 : other.shapes[1].y,
      time: t,
      id: other.id,
      vx: other.vx,
      vz: other.vz,
    }
    const prev = mem.get(other.id)
    if ((!prev || t - prev.time > 3) && t > g.nextRadio && !p.side) {
      g.speak(p, `${lane(other.x, g.spec.flip)}${other.dir * other.z < 3 ? ' pushing' : ' live'}!`)
      g.nextRadio = t + 3.6
    }
    mem.set(other.id, spot)
    const cost = range - dot * 6 - (other.id === p.seen?.id ? 6 : 0)
    if (cost < best) {
      chosen = spot
      best = cost
    }
  }
  if (chosen) {
    if (!p.seen || p.seen.id !== chosen.id || t - p.seen.time > 1.5) {
      p.lockAt = t + Math.max(0.14, 0.5 - skill * 0.11 - (p.athlete.read - 72) * 0.007) + 0.27 * g.random()
      p.burst = 0
    }
    p.seen = chosen
  } else if (p.seen && t - p.seen.time > 1.35) p.seen = null
  for (const [id, spot] of mem) if (t - spot.time > 3.5) mem.delete(id)
}

// Pair the runner with one settled teammate for a short handoff. A player order
// takes precedence, and a tagged or empty teammate immediately releases the pair.
function handoff(g: TacticsContext, runner: Player) {
  if (g.practice || !runner.path.length || g.remaining < 10) return
  let partner: Player | undefined, best = Infinity
  for (const mate of g.players) {
    if (mate === runner || mate.side !== runner.side || (!mate.id && !g.spec.watch) ||
        !mate.alive || mate.reload || !mate.balls || mate.path.length || mate.supportUntil > g.seconds) continue
    const cost = dist(mate, runner) + mate.danger * 6 + (mate.slot > 2 ? 3 : 0)
    if (cost < best && cost < 15) {
      partner = mate
      best = cost
    }
  }
  if (!partner) return
  partner.partner = runner.id
  partner.supportUntil = g.seconds + 2.25
  g.report.support++
  if (!partner.side && g.seconds > g.nextRadio) {
    g.speak(partner, `Covering ${runner.athlete.name}!`)
    g.nextRadio = g.seconds + 3.25
  }
}

function reserveNext(g: TacticsContext, p: Player) {
  const t = g.seconds,
    lead = g.live[p.side] - g.live[1 - p.side]
  const order = g.orders[p.side]
  const push = order?.type === 'push' && t - order.at < 6
  if (
    !g.practice &&
    (g.remaining < 9 || (!p.balls && !p.pods) || p.dir * p.z < -13 || (lead >= 2 && t > 18 && p.slot >= 3))
  ) {
    assign(g, p, -1)
    return
  }
  const wing = (p.slot === 3 ? -1 : p.slot === 4 ? 1 : 0) * (g.spec.flip ? -1 : 1)
  const aggression = (push ? 6 : 0) + (wing ? 2 : p.slot === 2 ? -2 : 0) + clamp(lead, -1, 2)
  const preferred = clamp(7 + aggression, 4, 14)
  let best = -Infinity,
    index = -1
  for (let i = 0; i < g.field.length; i++) {
    const b = g.field[i],
      next = { x: b.x, z: b.z + p.dir * (b.d + 0.5), y: 0.75 }
    const gain = (p.z - next.z) * p.dir
    if (
      gain < (g.practice ? -12 : 1) ||
      gain > preferred + 5 ||
      Math.abs(next.x - p.x) > 11 ||
      dist(p, next) < 2
    )
      continue
    if (g.players.some((a) => a.alive && a.side === p.side && a.goal === i)) continue
    let value = 8 - Math.abs(gain - preferred) * 0.72 - Math.abs(p.x - next.x) * 0.4 + g.random() * 2
    if (wing) value += wing * b.x * 0.22
    else value -= Math.abs(b.x) * 0.12
    if (b.h >= 1.4) value += 1.2
    // Spread the line instead of chasing the same pocket after a teammate is lost.
    for (const a of g.players) {
      if (a.side !== p.side || !a.alive || a === p) continue
      const spacing = dist2(a.path.at(-1) || a, next)
      if (spacing < 23) value -= (23 - spacing) * .19
    }
    // Risk is based only on recent team reports, never on hidden opponent positions.
    for (const contact of g.contacts[p.side].values()) {
      if (t - contact.time > 3.5) continue
      const mid = { x: (p.x + b.x) / 2, y: 1.2, z: (p.z + b.z) / 2 }
      if (clear(g.field, contact, next)) value -= 2.2
      if (clear(g.field, contact, mid)) value -= push ? 0.3 : 1.7
    }
    if (value > best) {
      best = value
      index = i
    }
  }
  if (g.practice && index === -1) index = g.nav.layout.count + Math.floor(g.random() * 12)
  g.report.reposition++
  assign(g, p, index)
  handoff(g, p)
}

function getAim(g: TacticsContext, p: Player) {
  if (p.seen) return p.seen
  let best = Infinity,
    choice: Spot | undefined
  for (const s of g.contacts[p.side].values()) {
    const age = g.seconds - s.time
    if (age > 2.8) continue
    const runner = p.supportUntil > g.seconds ? g.players[p.partner] : null
    const cost = dist(runner?.path.at(-1) || p, s) + age * 5
    if (cost < best) {
      best = cost
      choice = s
    }
  }
  return choice
}

function teammateAcross(g: TacticsContext, p: Player, target: Pos) {
  const dx = target.x - p.eye.x,
    dz = target.z - p.eye.z
  const len = Math.max(0.01, dx * dx + dz * dz)
  for (const a of g.players) {
    if (a.side !== p.side || a === p || !a.alive) continue
    const x = a.eye.x - p.eye.x,
      z = a.eye.z - p.eye.z
    const f = (x * dx + z * dz) / len
    if (f > 0 && f < 1 && (x - f * dx) ** 2 + (z - f * dz) ** 2 < 0.36) return true
  }
  return false
}

export function drive(g: TacticsContext, p: Player): Controls {
  const t = g.seconds,
    skill = !p.side && g.spec.home === 0 ? 1 : g.spec.skill
  const deliberate = !!p.marker.pump || !!p.limit
  const cmd: Controls = { pump: p.needsPump && !!p.balls }
  if (p.think <= t) {
    perceive(g, p, skill)
    p.think = t + 0.105 + g.random() * 0.08
  }
  const order = g.orders[p.side],
    active = order && t - order.at < 5 ? order : null
  if (active && p.lastOrder < active.at) {
    p.lastOrder = active.at
    if (active.type === 'push') p.nextMove = t + g.random() * 0.7
    if (active.type === 'hold') p.nextMove = t + 5
  }
  const advantage = g.live[p.side] - g.live[1 - p.side]
  if (p.path.length && (dist2(p, p.path[0]) < 0.0225 || t > p.travel)) {
    if (t > p.travel) p.path = []
    else p.path.shift()
    if (!p.path.length) {
      if (!p.shifting) {
        if (t <= p.travel) g.report.arrivals++
        p.settle = t
        p.nextMove = t + (g.practice ? 1.6 : p.slot >= 3 ? 4.8 : p.slot === 2 ? 10 : 6.4) + g.random() * 4
      }
      p.shifting = false
      p.peekUntil = 0
      if (active?.type === 'push') p.nextMove = t + 0.6
    }
  }
  const helping = p.supportUntil > t && g.players[p.partner]?.alive && g.players[p.partner].path.length > 0
  if (!p.path.length && !p.reload) {
    const late = (g.remaining < 11 || (!p.balls && !p.pods)) && !g.practice
    const opportunity = advantage > 0 && t > p.settle + 2 && p.danger < 0.3 && !p.seen
    const advance = !helping || active?.type === 'push'
    if (late || (advance && active?.type !== 'hold' && (t >= p.nextMove || opportunity))) {
      if (!late && p.danger > 0.55 && t < p.nextMove + 1.4) p.hideUntil = t + 0.42
      else reserveNext(g, p)
    }
  }
  const running = p.path.length > 0
  const anchor = p.slot < 3
  if (!running) {
    const b = g.field[p.goal]
    if (t > p.peekUntil) {
      if (b && p.checkedAt >= 0 && !p.seen && !helping && !g.practice && !p.reload) {
        const other = stance(b, p.dir, -p.peek)
        if (g.nav.visible(p, other) && !g.players.some(a => a !== p && a.alive && a.side === p.side && dist2(a, other) < .36)) {
          p.peek *= -1
          p.shifting = true
          p.path = [other]
          p.travel = t + 1.5
          p.checkedAt = -1
          g.report.rotations++
          return { ...cmd, crouch: true }
        }
      }
      p.checkedAt = t
      p.peekUntil = t + 1.75 + g.random() * 1.55
      p.hideUntil = t + 0.7 + g.random() * 0.65
    }
    if (p.danger > 0.71 && p.peekUntil > t + 0.3 && t - p.settle > 0.9 && !p.recycle) {
      p.hideUntil = t + 0.45
      p.recycle = true
    }
    if (p.danger < 0.15) p.recycle = false
    const hide = p.reload || (t < p.hideUntil && (!helping || p.danger > .36)) || (p.marker.pump && (p.needsPump || p.cooldown > 8))
    cmd.crouch = !!hide || (!!b && b.h < 1.05)
    cmd.lean = hide ? 0 : p.peek * p.dir
    p.intent = hide ? 'Cover' : helping ? 'Support' : 'Snap'
    if (cmd.lean && cmd.lean !== p.hand) cmd.swap = true
  }
  const safeWindow = !running && !p.seen && p.hideUntil > t && p.danger < 0.22
  if (
    !p.balls ||
    (safeWindow && p.balls <= p.loader.size * 0.62) ||
    (!running && !helping && p.balls <= 24 && (!p.seen || p.danger > 0.2))
  )
    cmd.reload = !!p.pods && (!p.balls || (!p.needsPump && !p.cooldown))

  const aim = getAim(g, p)
  const mark = active?.type === 'mark' ? active : null
  const available =
    !running || (anchor && (t < 2.3 || (p.seen && t > 4))) || (!!p.seen && dist2(p, p.seen) < 32)
  const covering = !p.seen && (mark || aim || (t > 0.6 && t < 2.2 && anchor))
  let target: Pos & { y?: number } = p.seen || mark || aim || { x: p.x * 1.1, z: -23 * p.dir }
  if (!aim && !mark && !running && t > 3)
    target = { x: p.x + Math.sin(t * 1.4 + p.slot) * 15, z: p.z - p.dir * 12 }
  const range = dist(target, p.eye)
  const recent = p.seen && t - p.seen.time < 0.2
  const flight = range / 66
  const lead = recent && p.seen ? flight * (0.45 + 0.18 * skill) : 0
  const desired = Math.atan2(
    target.x - p.eye.x + (p.seen?.vx || 0) * lead,
    p.eye.z - target.z - (p.seen?.vz || 0) * lead,
  )
  const angle = Math.atan2(Math.sin(desired - p.yaw), Math.cos(desired - p.yaw))
  const height = (target.y ?? 1.32) - p.eye.y + 4.3 * flight * flight
  const tilt = Math.atan2(height, Math.max(1, range))
  cmd.turn = clamp(angle + p.errorX, -DT * 4.2, DT * 4.2)
  cmd.look = clamp(tilt + p.errorY - p.pitch, -DT * 2.1, DT * 2.1)
  if (running) {
    const point = p.path[0],
      dx = point.x - p.x,
      dz = point.z - p.z
    const yaw = p.yaw + cmd.turn,
      len = Math.sqrt(dx * dx + dz * dz) || 1
    cmd.forward = (dx * Math.sin(yaw) - dz * Math.cos(yaw)) / len
    cmd.right = (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / len
    cmd.sprint = !p.shifting && (p.rushed || !available || (!p.seen && t > 2.3))
    cmd.crouch = p.shifting
    p.intent = p.rushed ? 'Buzzer' : t < 3 ? 'Break' : 'Bump'
    if (cmd.sprint && p.path.length === 1 && len > 2.45 && len < 2.7 && p.slot === 3 && !p.rushed)
      cmd.crouch = true
  }
  // Preserve scarce paint for recently seen opponents. Recheck after every pump stroke.
  if (p.shifting) return cmd
  if (deliberate) {
    if (!p.balls || p.needsPump || p.cooldown || !recent || (running && range > 8)) return cmd
    cmd.focus = !running
    if (p.instability > 0.32 && range > 6) return cmd
  }
  if (g.practice || !available || p.reload || (!running && p.intent === 'Cover') || (!p.seen && !covering))
    return cmd
  if (!p.seen && (p.slot >= 3 || !clear(g.field, p.eye, { x: target.x, z: target.z, y: target.y ?? 1.3 })))
    return cmd
  if (t < p.lockAt || t < p.wait || p.cooldown || Math.abs(angle) > 0.13 || teammateAcross(g, p, target))
    return cmd
  if (!p.burst) {
    const base = (0.067 - 0.012 * skill - (p.athlete.aim - 78) * 0.0008) * (p.danger * 0.85 + 1)
    const spread = base * (1 + 3 / Math.max(2, range)) * (recent ? 1 : 1.4) * (deliberate ? 0.68 : 1)
    p.errorX = g.noise() * spread
    p.errorY = g.noise() * spread
    p.burst = p.marker.pump || (p.limit && p.balls <= 6) ? 1 : p.limit ? 2 : 3 + Math.floor(g.random() * (anchor ? 7 : 4))
    return cmd
  }
  if (!p.seen || !recent) {
    p.intent = 'Cover lane'
    g.report.suppress++
  }
  cmd.fire = true
  cmd.sprint = false
  if (--p.burst === 0) p.wait = t + 0.3 + g.random() * 0.58
  return cmd
}
