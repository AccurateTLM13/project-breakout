// Maximum-duration points with real inputs, live volleys and random-access playback.
// node --expose-gc tests/session.mjs stock|vale [--baseline-tape]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'vite'

const variant = process.argv[2], baseline = process.argv.includes('--baseline-tape')
assert(['vale', 'stock'].includes(variant) && global.gc)
process.env.VALE6F = variant === 'vale' ? '1' : '0'
// Swap only the pre-remediation tape for an A/B cost measurement with identical gameplay.
const original = baseline && execFileSync('git', ['show', '9b5a295:src/sim/replay.ts'], { encoding: 'utf8' })
const server = await createServer({
  mode: 'web', server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, logLevel: 'error',
  plugins: original ? [{ name: 'baseline-tape', enforce: 'pre',
    load(id) { if (id.endsWith('/src/sim/replay.ts')) return original },
  }] : [],
})
function memory() {
  global.gc()
  global.gc()
  const { heapUsed, arrayBuffers, rss } = process.memoryUsage()
  return { heapUsed, arrayBuffers, rss }
}
try {
  const load = p => server.ssrLoadModule('/src/sim/' + p + '.ts')
  const { Match } = await load('match'), { PointTape } = await load('replay')
  if (variant === 'vale') await (await server.ssrLoadModule('/src/vale6f/paint.js')).prepareRules()
  const { exhibition, DT, POINT_SECONDS } = await load('content')
  const game = new Match({ ...exhibition(8200), race: 20 }), tape = new PointTape(game.spec)
  assert.equal('presentation' in tape, !baseline)
  const idle = Object.fromEntries(game.players.slice(1).map(p => [p.id, {}]))
  const rows = []
  for (let n = 0; n < 12; n++) {
    const start = performance.now()
    while (game.phase === 'ready') game.step()
    assert.equal(!!game.players[0].fitted, variant === 'vale')
    tape.record(game)
    while (game.phase === 'live') {
      const i = game.ticks
      // Fire into the air to keep both teams alive through the full time limit.
      game.step({ look: i === 0 ? 1 : 0, fire: true, reload: !game.players[0].balls,
        swap: i % 90 === 30, crouch: i % 180 < 40 }, idle)
      tape.record(game)
    }
    const elapsed = performance.now() - start
    assert.equal(game.seconds, POINT_SECONDS)
    const frames = tape.paint.length
    assert.equal(frames, POINT_SECONDS / DT + 1)
    const bytes = tape.actors.byteLength + tape.paint.reduce((sum, b) => sum + b.byteLength, 0)
    const sum = game.checksum()
    const begin = performance.now()
    for (let i = 0; i < 180; i++) tape.seek(((i * 233) % frames) * DT)
    const seekMs = performance.now() - begin
    assert.equal(sum, game.checksum())
    const full = memory()
    tape.reset()
    game.prepare()
    assert.equal(tape.paint.length + tape.duration + tape.hits.length + tape.moments.length + (tape.presentation?.length ?? 0), 0)
    const cleared = memory()
    rows.push({ n, frames, bytes, elapsed, seekMs, sum, full, cleared })
    console.error(variant, baseline, n, full.heapUsed, cleared.heapUsed, cleared.arrayBuffers)
  }
  console.log(JSON.stringify({ variant, baseline, rows }, null, 2))
} finally {
  await server.close()
}
