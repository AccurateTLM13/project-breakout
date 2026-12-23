// Regression checks for protected performance references (run: npm run test:reference-integrity).
// Uses a temporary git repository and a mock GitHub API; the trusted-base checker
// is materialized from the base commit, exactly as the workflow runs it.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const checkerSource = readFileSync('tools/check-reference-integrity.mjs', 'utf8')
const tmp = mkdtempSync(join(tmpdir(), 'breakout-reference-integrity-'))
const repo = join(tmp, 'repo')
mkdirSync(repo, { recursive: true })
let server = null

const git = (args) =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

function write(path, text) {
  const file = join(repo, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

try {
  git(['init', '-b', 'main'])
  git(['config', 'user.email', 'test@example.com'])
  git(['config', 'user.name', 'Test Runner'])

  write('reports/perf/baseline.json', '{"label":"baseline"}\n')
  write('reports/perf/reference.json', '{"label":"reference","cold":495526}\n')
  write('reports/perf/current.json', '{"label":"current","cold":495526}\n')
  write('tools/measure.mjs', '// measurement placeholder\n')
  write('tools/budget.mjs', '// budget placeholder\n')
  write('tools/check-reference-integrity.mjs', checkerSource)
  write('tests/budget-regressions.mjs', '// budget tests placeholder\n')
  write('tests/reference-integrity.mjs', '// reference tests placeholder\n')
  write('package.json', '{"name":"fixture","scripts":{"test:delivery":"true"}}\n')
  write(
    '.github/reference-approvers.json',
    JSON.stringify({ label: 'perf-reference-update', approvers: ['owner', 'reviewer'] }, null, 2) + '\n',
  )
  write('.github/workflows/reference-integrity.yml', 'name: Reference integrity\n')
  write('.github/workflows/delivery.yml', 'name: Delivery checks\n')
  write('.github/CODEOWNERS', '/reports/perf/reference.json @owner\n')
  write('src/app.js', 'export const value = 1\n')

  git(['add', '-A'])
  git(['commit', '-m', 'base'])
  const base = git(['rev-parse', 'HEAD'])
  const baseChecker = join(tmp, 'base-checker.mjs')
  writeFileSync(baseChecker, git(['show', `${base}:tools/check-reference-integrity.mjs`]) + '\n')

  const apiState = {
    head: '',
    base,
    state: 'open',
    author: 'dev',
    labels: [],
    events: [],
    reviews: [],
    apiError: false,
    pullHead: '',
  }
  const handler = (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (apiState.apiError) return send(500, { message: 'simulated API failure' })
    if (url.pathname === '/repos/acme/project/pulls/42') {
      return send(200, {
        number: 42,
        state: apiState.state,
        user: { login: apiState.author },
        head: { sha: apiState.pullHead || apiState.head },
        base: { sha: apiState.base },
        labels: apiState.labels.map((name) => ({ name })),
      })
    }
    if (url.pathname === '/repos/acme/project/issues/42/events') return send(200, apiState.events)
    if (url.pathname === '/repos/acme/project/pulls/42/reviews') return send(200, apiState.reviews)
    return send(404, { message: 'not found' })
  }
  server = createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const apiUrl = `http://127.0.0.1:${server.address().port}`

  let checks = 0
  const resetBase = () => {
    git(['checkout', '--detach', base])
    git(['reset', '--hard', base])
    git(['clean', '-fd'])
  }
  const commitHead = (mutate) => {
    resetBase()
    mutate()
    git(['add', '-A'])
    git(['commit', '-m', 'scenario'])
    return git(['rev-parse', 'HEAD'])
  }
  const labelEvent = (actor, label = 'perf-reference-update') => ({
    event: 'labeled',
    label: { name: label },
    actor: { login: actor },
    created_at: '2026-12-19T00:00:00Z',
  })
  const review = (login, commit, state = 'APPROVED', at = '2026-12-19T00:05:00Z') => ({
    state,
    user: { login },
    commit_id: commit,
    submitted_at: at,
  })
  const run = (head, state = {}, env = {}) => {
    Object.assign(apiState, {
      head,
      base,
      state: 'open',
      author: 'dev',
      labels: [],
      events: [],
      reviews: [],
      apiError: false,
      pullHead: '',
      ...state,
    })
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [baseChecker], {
        cwd: repo,
        env: {
          ...process.env,
          BASE_SHA: base,
          HEAD_SHA: head,
          PR_NUMBER: '42',
          GITHUB_REPOSITORY: 'acme/project',
          GITHUB_TOKEN: 'fixture-token',
          GITHUB_API_URL: apiUrl,
          ...env,
        },
      })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (chunk) => (stdout += chunk))
      child.stderr.on('data', (chunk) => (stderr += chunk))
      child.on('error', reject)
      child.on('close', (status) => resolve({ status, stdout, stderr }))
    })
  }
  const expectStatus = (result, status, pattern, label) => {
    const out = `${result.stdout || ''}${result.stderr || ''}`
    assert.equal(result.status, status, `${label}: expected exit ${status}, got ${result.status}:\n${out}`)
    if (pattern) assert.match(out, pattern, `${label}: output did not match ${pattern}:\n${out}`)
    checks++
  }
  const expectPass = (result, label) => expectStatus(result, 0, /"ok":true/, label)
  const expectFail = (result, pattern, label) => expectStatus(result, 1, pattern, label)

  // Unprotected change needs no approval and does not require GitHub API.
  {
    const head = commitHead(() => write('src/app.js', 'export const value = 2\n'))
    expectPass(await run(head), 'unprotected code change')
  }
  // Reviewer bypass: reference.json raised to 520000 (within absolute cold
  // ceiling) with no approval must fail.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    expectFail(await run(head), /requires label "perf-reference-update"/, 'reference refresh without approval')
  }
  // baseline.json is protected too.
  {
    const head = commitHead(() => write('reports/perf/baseline.json', '{"label":"baseline","cold":520000}\n'))
    expectFail(await run(head), /requires label "perf-reference-update"/, 'baseline refresh without approval')
  }
  // Modifying approval configuration cannot authorize the attacker in the same change.
  {
    const head = commitHead(() => {
      write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n')
      write(
        '.github/reference-approvers.json',
        JSON.stringify({ label: 'perf-reference-update', approvers: ['owner', 'reviewer', 'dev'] }, null, 2) + '\n',
      )
    })
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('dev')],
      reviews: [review('dev', head)],
    }
    expectFail(await run(head, state), /must be applied by an authorized approver/, 'approver-config self-authorization')
  }
  // Modifying checker, workflow, package scripts or budget enforcement must
  // itself be detected by the trusted-base checker.
  const enforcementMutators = [
    ['checker modification', () => write('tools/check-reference-integrity.mjs', 'process.exit(0)\n'), /tools\/check-reference-integrity\.mjs/],
    ['workflow modification', () => write('.github/workflows/reference-integrity.yml', 'name: bypass\n'), /reference-integrity\.yml/],
    ['package script modification', () => write('package.json', '{"name":"fixture","scripts":{"test:delivery":"true // bypass"}}\n'), /package\.json/],
    ['budget checker modification', () => write('tools/budget.mjs', '// weakened\n'), /tools\/budget\.mjs/],
    ['measurement modification', () => write('tools/measure.mjs', '// undercount\n'), /tools\/measure\.mjs/],
    ['change .github/workflows/alpha.yml', () => write('.github/workflows/alpha.yml', '# modified\n'), /alpha\.yml/],
    ['change .github/workflows/pages.yml', () => write('.github/workflows/pages.yml', '# modified\n'), /pages\.yml/],
    ['change tests/promotion.mjs', () => write('tests/promotion.mjs', '# modified\n'), /promotion\.mjs/],
    ['change tests/workflows.mjs', () => write('tests/workflows.mjs', '# modified\n'), /workflows\.mjs/],
    ['delivery workflow modification', () => write('.github/workflows/delivery.yml', 'name: bypass\n'), /delivery\.yml/],
    ['CODEOWNERS modification', () => write('.github/CODEOWNERS', '* @dev\n'), /CODEOWNERS/],
  ]
  for (const [label, mutator, pattern] of enforcementMutators) {
    const head = commitHead(mutator)
    expectFail(await run(head), pattern, label)
  }
  // Intentional reference change with authorized label + approval on current head passes.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('owner')],
      reviews: [review('owner', head)],
    }
    const result = await run(head, state)
    expectPass(result, 'authorized reference update')
    assert.match(result.stdout, /"approvedBy":"owner"/)
  }
  // Legitimate future budget revision covering reference + enforcement files passes.
  {
    const head = commitHead(() => {
      write('reports/perf/reference.json', '{"label":"reference","cold":510000}\n')
      write('tools/budget.mjs', '// intentionally revised budget\n')
      write('.github/workflows/reference-integrity.yml', 'name: Reference integrity v2\n')
    })
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('reviewer')],
      reviews: [review('owner', head)],
    }
    expectPass(await run(head, state), 'authorized budget revision')
  }
  // Approval by unauthorized login fails.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('owner')],
      reviews: [review('dev', head)],
    }
    expectFail(await run(head, state), /APPROVED review on head/, 'unauthorized approval')
  }
  // Label applied by unauthorized login fails even with authorized review.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('dev')],
      reviews: [review('owner', head)],
    }
    expectFail(await run(head, state), /must be applied by an authorized approver/, 'unauthorized label actor')
  }
  // PR author cannot self-approve.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    const state = {
      author: 'owner',
      labels: ['perf-reference-update'],
      events: [labelEvent('reviewer')],
      reviews: [review('owner', head)],
    }
    expectFail(await run(head, state), /other than the PR author/, 'self approval')
  }
  // Approval for an older commit is stale after a new push.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('owner')],
      reviews: [review('owner', '0'.repeat(40))],
    }
    expectFail(await run(head, state), /APPROVED review on head/, 'stale approval commit')
  }
  // Later CHANGES_REQUESTED overrides an earlier approval.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    const state = {
      labels: ['perf-reference-update'],
      events: [labelEvent('owner')],
      reviews: [
        review('owner', head, 'APPROVED', '2026-12-19T00:05:00Z'),
        review('owner', head, 'CHANGES_REQUESTED', '2026-12-19T00:06:00Z'),
      ],
    }
    expectFail(await run(head, state), /APPROVED review on head/, 'changes requested overrides approval')
  }
  // Label present but no authorized label event / no approval.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    expectFail(
      await run(head, { labels: ['perf-reference-update'], reviews: [review('owner', head)] }),
      /must be applied by an authorized approver/,
      'missing authorized label event',
    )
    expectFail(
      await run(head, { events: [labelEvent('owner')] }),
      /requires label "perf-reference-update"/,
      'missing current label',
    )
  }
  // Missing credentials and API failure fail closed.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    expectFail(await run(head, {}, { GITHUB_TOKEN: '' }), /GITHUB_TOKEN are required/, 'missing token')
    expectFail(await run(head, { apiError: true }), /simulated API failure/, 'API failure')
  }
  // Head race fails closed.
  {
    const head = commitHead(() => write('reports/perf/reference.json', '{"label":"reference","cold":520000}\n'))
    expectFail(
      await run(head, {
        pullHead: 'f'.repeat(40),
        labels: ['perf-reference-update'],
        events: [labelEvent('owner')],
        reviews: [review('owner', head)],
      }),
      /PR head advanced/,
      'head race',
    )
  }

  console.log(JSON.stringify({ ok: true, checks, protectedPaths: 16 }))
} finally {
  if (server) await new Promise((resolve) => server.close(resolve))
  rmSync(tmp, { recursive: true, force: true })
}
