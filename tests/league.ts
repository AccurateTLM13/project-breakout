import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import { BODY, X, Z } from '../src/sim/field'
import { DT, exhibition, FIELD, POINT_SECONDS, ROUTES, VARIANTS } from '../src/sim/content'
import { simulate, type Match } from '../src/sim/match'

const n = Number(process.argv[2] || 108)
const base = Number(process.argv[3] || 8200)
assert.ok(n > 0 && Number.isInteger(n))
let simulated = 0,
  ticks = 0,
  maxPaint = 0,
  shots = 0,
  friendly = 0,
  tags = 0,
  reloads = 0
let support = 0, rotations = 0
let arrivals = 0,
  routes = 0,
  moves = 0,
  cover = 0,
  calls = 0,
  sight = 0,
  occluded = 0
interface LeagueRow {
  seed: number
  variant: string
  shots: number
  tags: number
  field: string
  flip: boolean
  skill: number
  plan: number
  away: number
  score: number[]
  points: Match['report']['pointLog']
}
const rows: LeagueRow[] = [],
  reasons: Record<string, number> = {}
const wins = [0, 0, 0],
  time: number[] = []
const start = performance.now(),
  cpu = process.cpuUsage(),
  before = process.memoryUsage()
for (let i = 0; i < n; i++) {
  const field = i % FIELD.length,
    round = Math.floor(i / FIELD.length),
    skill = round % 3,
    plan = (round + field) % ROUTES.length,
    variant = (round + Math.floor(field / 2)) % VARIANTS.length
  const spec = {
    ...exhibition(base + i),
    field,
    variant,
    flip: !!((Math.floor(round / VARIANTS.length) + field + round) % 2),
    skill,
    plan,
    routes: ROUTES[plan],
    away: 1 + (Math.floor(i / 36) % 3),
  }
  const g = simulate(spec, (game) => {
    ticks++
    assert.ok(game.balls.length <= 210)
    if (game.ticks % 12 !== 0 || game.phase !== 'live') return
    for (const p of game.players) {
      assert.ok(Number.isFinite(p.height + p.yaw + p.pitch + p.eye.x + p.eye.z))
      assert.ok(Math.abs(p.x) <= X - BODY + 0.0001 && Math.abs(p.z) <= Z - BODY + 0.0001)
      assert.ok(p.balls >= 0 && p.balls <= p.loader.size && p.pods >= 0 && p.pods <= 3)
      const rule = VARIANTS[spec.variant]
      if (rule.pump) assert.equal(p.marker.pump, true)
      if (rule.paint) assert.ok(p.pods === 0 && !p.reload && p.balls <= rule.paint)
      assert.ok(game.nav.visible(p, p), `Body inside bunker: ${game.spec.seed}/${p.id}`)
    }
    for (const b of game.balls) assert.ok(Number.isFinite(b.x + b.y + b.z) && b.age < 2)
    assert.equal(game.live[0] + game.live[1], game.players.filter((p) => p.alive).length)
  })
  assert.ok(g.phase === 'final' && g.score[g.winner] === spec.race && g.score[1 - g.winner] < spec.race)
  assert.equal(g.report.pointLog.length, g.score[0] + g.score[1])
  assert.ok(g.report.routes >= 20 && g.report.arrivals && g.report.sight && g.report.hidden)
  if (g.winner === 0) wins[skill]++
  for (const p of g.report.pointLog) {
    assert.ok(p.seconds > 0 && p.seconds <= POINT_SECONDS)
    time.push(p.seconds)
    reasons[p.reason] = (reasons[p.reason] || 0) + 1
  }
  for (const s of g.stats) {
    tags += s.tags
    friendly += s.friendly
    shots += s.shots
    reloads += s.reloads
  }
  arrivals += g.report.arrivals
  routes += g.report.routes
  support += g.report.support
  rotations += g.report.rotations
  moves += g.report.reposition
  cover += g.report.suppress
  calls += g.report.messages
  sight += g.report.sight
  occluded += g.report.hidden
  maxPaint = Math.max(g.report.peak, maxPaint)
  simulated += g.duration
  rows.push({
    seed: spec.seed,
    field: FIELD[field],
    variant: VARIANTS[variant].name,
    shots: g.stats.reduce((n, s) => n + s.shots, 0),
    tags: g.stats.reduce((n, s) => n + s.tags, 0),
    flip: spec.flip,
    plan,
    skill,
    away: spec.away,
    score: g.score,
    points: g.report.pointLog,
  })
}
const elapsed = (performance.now() - start) / 1000,
  usage = process.cpuUsage(cpu)
time.sort((a, b) => a - b)
const summary = {
  environment: `${process.platform} ${process.arch}, ${process.version}, ${os.cpus().length} logical CPUs`,
  matches: n,
  firstSeed: base,
  ticks,
  stepSeconds: DT,
  liveSeconds: simulated,
  points: time.length,
  reasons,
  secondsPerPoint: {
    min: time[0],
    median: time[Math.floor(time.length / 2)],
    max: time.at(-1),
    average: simulated / time.length,
  },
  homeWinsByDifficulty: wins,
  variants: VARIANTS.map(({ name }) => {
    const games = rows.filter(r => r.variant === name)
    const points = games.flatMap(g => g.points)
    const paint = games.reduce((n, g) => n + g.shots, 0)
    const hits = games.reduce((n, g) => n + g.tags, 0)
    return {
      name, games: games.length, points: points.length, paint, hits,
      buzzer: points.filter(p => p.reason === 'Buzzer').length,
      shotsPerPoint: points.length ? +(paint / points.length).toFixed(1) : 0,
      tagPercent: paint ? +(100 * hits / paint).toFixed(1) : 0,
    }
  }),
  shots,
  tags,
  friendly,
  reloads,
  maxPaint,
  arrivals,
  routes,
  moves,
  support,
  rotations,
  cover,
  calls,
  sight,
  occluded,
  wallSeconds: elapsed,
  ticksPerSecond: ticks / elapsed,
  cpuSeconds: (usage.user + usage.system) / 1e6,
  startHeapBytes: before.heapUsed,
  endHeapBytes: process.memoryUsage().heapUsed,
  peakRssKiB: process.resourceUsage().maxRSS,
}
if (n >= 108) assert.ok(support > 0 && rotations > 0, 'support and lane changes never triggered')
console.log(summary)
mkdirSync('reports', { recursive: true })
writeFileSync('reports/league.json', JSON.stringify({ summary, rows }, null, 2) + '\n')
