// Static workflow-gate invariants (run: npm run test:workflows).
// A failure here means a deploy workflow could skip required checks.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (p) => readFileSync(p, 'utf8')
const delivery = read('.github/workflows/delivery.yml')
const pages = read('.github/workflows/pages.yml')
const alpha = read('.github/workflows/alpha.yml')
const pkg = JSON.parse(read('package.json'))
const scripts = pkg.scripts ?? {}

// 1. Reusable delivery workflow runs the full gate.
assert.match(delivery, /workflow_call:/, 'delivery.yml must be reusable via workflow_call')
for (const cmd of ['npm run typecheck', 'npm run test:functions', 'npm run test:delivery']) {
  assert.ok(delivery.includes(cmd), `delivery.yml missing required command: ${cmd}`)
}

// 2. Pages deploy: delivery -> build (+ mirror test) -> deploy.
assert.match(pages, /uses:\s*\.\/\.github\/workflows\/delivery\.yml/, 'pages.yml must call the delivery workflow')
assert.match(pages, /needs:\s*delivery\b/, 'pages build must depend on delivery')
assert.ok(pages.includes('build:mirror'), 'pages.yml must build the mirror')
assert.ok(pages.includes('tests/mirror.mjs'), 'pages build must run the mirror check before upload')
assert.match(pages, /deploy:\s*\r?\n\s+needs:\s*build\b/, 'pages deploy must depend on the checked build')
const pagesUpload = pages.indexOf('upload-pages-artifact')
const pagesMirrorTest = pages.indexOf('tests/mirror.mjs')
assert.ok(pagesMirrorTest > 0 && pagesMirrorTest < pagesUpload, 'pages mirror check must run before artifact upload')

// 3. Alpha/site deploy: delivery -> build -> applicable tests -> wrangler.
assert.match(alpha, /uses:\s*\.\/\.github\/workflows\/delivery\.yml/, 'alpha.yml must call the delivery workflow')
assert.match(alpha, /deploy:\s*\r?\n\s+needs:\s*delivery\b/, 'alpha deploy must depend on delivery')
assert.ok(alpha.includes('npm run test:alpha'), 'alpha deploy must run test:alpha')
assert.ok(alpha.includes('npm run test:site'), 'site deploy must run test:site')
for (const testCmd of ['npm run test:alpha', 'npm run test:site']) {
  const idx = alpha.indexOf(testCmd)
  const deployIdx = alpha.indexOf('pages deploy', idx)
  assert.ok(idx > 0 && deployIdx > idx, `${testCmd} must run before wrangler deploy`)
}
const alphaBuild = alpha.indexOf('npm run build:alpha')
const alphaTest = alpha.indexOf('npm run test:alpha')
const siteDeploy = alpha.indexOf('pages deploy site')
assert.ok(alphaBuild > 0 && alphaTest > alphaBuild, 'alpha build must precede test:alpha')
assert.ok(alphaTest < siteDeploy, 'alpha check must precede site deploy step in workflow order')
// Config swap must happen only after site test, and restore must still exist.
const siteTest = alpha.indexOf('npm run test:site')
const useSiteConfig = alpha.indexOf('cp wrangler.site.toml wrangler.toml')
assert.ok(siteTest > 0 && useSiteConfig > siteTest, 'site test must run before config swap/deploy')
assert.ok(alpha.includes('git checkout -- wrangler.toml'), 'alpha.yml must restore wrangler.toml after site deploy')

// 4. Package scripts include every new gate in test:delivery.
for (const script of [
  'test:functions',
  'test:budget',
  'test:budget-regressions',
  'test:recovery',
  'test:site',
  'test:pulse',
  'test:mirror',
  'test:workflows',
]) {
  assert.ok(scripts[script], `package.json missing script ${script}`)
}
for (const step of [
  'test:budget',
  'test:budget-regressions',
  'test:recovery',
  'test:site',
  'test:pulse',
  'test:mirror',
  'test:workflows',
]) {
  assert.ok(scripts['test:delivery'].includes(`npm run ${step}`), `test:delivery must run ${step}`)
}

console.log(JSON.stringify({ ok: true, checks: 4, deployGates: ['pages', 'alpha'] }))
