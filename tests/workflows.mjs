// Static workflow-gate invariants (run: npm run test:workflows).
// A failure here means a deploy workflow could skip required checks.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (p) => readFileSync(p, 'utf8')
const delivery = read('.github/workflows/delivery.yml')
const pages = read('.github/workflows/pages.yml')
const alpha = read('.github/workflows/alpha.yml')
const referenceWorkflow = read('.github/workflows/reference-integrity.yml')
const referenceChecker = read('tools/check-reference-integrity.mjs')
const pkg = JSON.parse(read('package.json'))
const scripts = pkg.scripts ?? {}

// 1. Reusable delivery workflow runs the full gate.
assert.match(delivery, /workflow_call:/, 'delivery.yml must be reusable via workflow_call')
for (const cmd of ['npm run typecheck', 'npm run test:functions', 'npm run test:delivery']) {
  assert.ok(delivery.includes(cmd), `delivery.yml missing required command: ${cmd}`)
}

assert.ok(delivery.includes('run: node tests/promotion.mjs'))
assert.match(pages, /branches: \[main\]/)
assert.ok(!pages.includes('workflow_dispatch:'))
assert.ok(alpha.includes('options: [alpha, site]') && !alpha.includes("'both'"))
assert.ok(alpha.includes('refs/heads/staging:alpha|refs/heads/main:site) ;;'))
assert.match(alpha, /delivery:\s+needs: route/)
assert.ok(alpha.includes('git ls-remote --exit-code origin'))
for (const [target, dir, project] of [['alpha', 'dist-alpha', 'breakout-alpha'], ['site', 'site', 'breakout-site']]) {
  const step = alpha.split('      - name: ').find(s => s.includes('command: pages deploy ' + dir + ' '))
  assert.ok(step?.includes("if: inputs.target == '" + target + "'"))
  assert.ok(step.includes('--project-name ' + project + ' --branch main'))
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
  'test:reference-integrity',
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
  'test:reference-integrity',
]) {
  assert.ok(scripts['test:delivery'].includes(`npm run ${step}`), `test:delivery must run ${step}`)
}

// 5. Trusted-base reference-integrity workflow: runs on base context, checks
// out base only, fetches PR head for git diff without executing PR code, has
// read-only permissions, and protects references + the enforcement mechanism.
assert.match(referenceWorkflow, /pull_request_target:/, 'reference workflow must use trusted base context')
assert.match(referenceWorkflow, /pull_request_review:/, 'reference workflow must rerun on review submitted/dismissed')
assert.ok(!/write\b/.test(referenceWorkflow.replace(/#.*$/gm, '')), 'reference workflow must be read-only')
for (const permission of ['contents: read', 'pull-requests: read', 'issues: read']) {
  assert.ok(referenceWorkflow.includes(permission), `reference workflow missing ${permission}`)
}
assert.ok(
  referenceWorkflow.includes('ref: ${{ github.event.pull_request.base.sha }}'),
  'reference workflow must check out the trusted base revision',
)
assert.ok(
  referenceWorkflow.includes('refs/pull/${PR_NUMBER}/head') &&
    referenceWorkflow.includes('node tools/check-reference-integrity.mjs'),
  'reference workflow must fetch PR head for diff only and run the trusted-base checker',
)
assert.ok(!/npm ci|npm run build|npx /.test(referenceWorkflow), 'reference workflow must not execute PR code')
for (const path of [
  'reports/perf/baseline.json',
  'reports/perf/reference.json',
  'tools/measure.mjs',
  'tools/budget.mjs',
  'tools/check-reference-integrity.mjs',
  'tests/budget-regressions.mjs',
  'tests/reference-integrity.mjs',
  '.github/reference-approvers.json',
  '.github/workflows/reference-integrity.yml',
  '.github/workflows/delivery.yml',
  '.github/workflows/alpha.yml',
  '.github/workflows/pages.yml',
  'tests/promotion.mjs',
  'tests/workflows.mjs',
  '.github/CODEOWNERS',
  'package.json',
]) {
  assert.ok(referenceChecker.includes(`'${path}'`), `reference checker must protect ${path}`)
}
assert.ok(
  referenceChecker.includes("git(['diff', '--name-only', '--no-renames', base, head])"),
  'checker must diff the PR head directly against the trusted base revision',
)
assert.ok(
  referenceChecker.includes("git(['show', `${base}:.github/reference-approvers.json`])"),
  'checker must load approval configuration from the base revision',
)

console.log(JSON.stringify({ ok: true, checks: 5, deployGates: ['pages', 'alpha'], referenceGate: 'base-trusted' }))
