// Run from the checkout. Each invocation gets a fresh Vite graph and isolated league report.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { isolatePointer } from './isolated-input.mjs'

const [, , variant, suite = 'all'] = process.argv
assert.ok(['stock', 'vale'].includes(variant) && ['all', 'league', 'sim', 'render'].includes(suite),
  'node tests/qualify.mjs stock|vale [all|league|sim|render]')
const vale = variant === 'vale'
if (vale) process.env.VALE6F = '1'
else delete process.env.VALE6F
const root = process.cwd(), out = resolve('out/qualification', variant)
mkdirSync(out, { recursive: true })
const render = suite === 'all' || suite === 'render'
const server = await createServer({
  mode: 'web', logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, middlewareMode: !render, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: !render },
})
try {
  const load = path => server.ssrLoadModule(path)
  if (vale) await (await load('/src/vale6f/paint.js')).prepareRules()
  const { Match } = await load('/src/sim/match.ts')
  const { exhibition } = await load('/src/sim/content.ts')
  const game = new Match(exhibition())
  game.step()
  const fitted = game.players.filter(p => p.fitted?.shapes.length > 100).length
  assert.equal(fitted, vale ? 10 : 0)
  for (const [alias, file, importer] of [
    ['rules', vale ? 'paint.js' : 'rules.ts', 'sim/match.ts'],
    ['view', vale ? 'athlete.js' : 'view.ts', 'arena/Arena.ts'],
  ]) {
    const mod = await server.pluginContainer.resolveId('../vale6f/' + alias, resolve('src', importer))
    assert.equal(resolve(mod.id), resolve('src/vale6f', file))
    console.log(variant, alias, mod.id, 'fitted', fitted)
  }
  if (suite === 'all' || suite === 'sim') {
    const { regressions } = await load('/tests/variant-fixture.js')
    const release = vale ? (await load('/src/vale6f/paint.js')).release : () => null
    for (const [name, test] of Object.entries(regressions(release))) {
      try {
        test()
        console.log('PASS', name)
      } catch (err) {
        console.error('FAIL', name, err)
        process.exitCode = 1
      }
    }
  }
  if (render) {
    await server.listen()
    const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
    try {
      const ctx = await browser.newContext()
      await isolatePointer(ctx)
      const page = await ctx.newPage()
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.route('**/replay-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body>' }))
      await page.goto(server.resolvedUrls.local[0] + 'replay-fixture')

      const { frames, results } = await page.evaluate(async enabled => {
        await import('/@vite/env')
        const { compare } = await import('/tests/render-replay.js')
        return compare(enabled)
      }, vale)
      for (const [name, data] of Object.entries(frames))
        writeFileSync(resolve(out, name + '.png'), Buffer.from(data.split(',')[1], 'base64'))
      writeFileSync(resolve(out, 'render.json'), JSON.stringify(results, null, 2))
      console.table(results)
      assert.deepEqual(errors, [])
      for (const r of results) {
        assert.equal(r.visible, r.expected)
        assert.equal(r.fitted, vale ? 10 : 0)
        assert.ok(r.maxTransformError < 0.00001 && r.changedPixels <= r.pixels * 0.001, r.label)
      }
    } finally {
      await browser.close()
    }
  }
  if (suite === 'all' || suite === 'league') {
    process.chdir(out)
    process.argv.splice(2, Infinity, '108', '8200')
    await load('/tests/league.ts')
    const { summary, rows } = JSON.parse(readFileSync('reports/league.json', 'utf8'))
    assert.equal(summary.matches, 108)
    assert.deepEqual(rows.map(r => r.seed), Array.from({ length: 108 }, (_, i) => 8200 + i))
    console.log('PASS', variant, 'league')
  }
} finally {
  process.chdir(root)
  await server.close()
}
