#!/usr/bin/env node
// Trusted-base enforcement for protected performance references and the
// mechanism that enforces them. This script is executed from the base revision
// by .github/workflows/reference-integrity.yml; it never executes PR code.
import { execFileSync } from 'node:child_process'

export const PROTECTED_PATHS = [
  'reports/perf/baseline.json',
  'reports/perf/reference.json',
  'tools/measure.mjs',
  'tools/budget.mjs',
  'tools/check-reference-integrity.mjs',
  'tests/budget-regressions.mjs',
  'tests/reference-integrity.mjs',
  'package.json',
  '.github/reference-approvers.json',
  '.github/workflows/reference-integrity.yml',
  '.github/workflows/delivery.yml',
  '.github/workflows/alpha.yml',
  '.github/workflows/pages.yml',
  'tests/promotion.mjs',
  'tests/workflows.mjs',
  '.github/CODEOWNERS',
]

const PROTECTED = new Set(PROTECTED_PATHS)

function fail(message) {
  console.error(`reference-integrity: ${message}`)
  process.exit(1)
}

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

async function main() {
  const base = (process.env.BASE_SHA || '').trim()
  const head = (process.env.HEAD_SHA || '').trim()
  if (!base || !head) fail('BASE_SHA and HEAD_SHA are required')

  try {
    git(['cat-file', '-e', `${base}^{commit}`])
    git(['cat-file', '-e', `${head}^{commit}`])
  } catch {
    fail('trusted base or PR head commit is unavailable in the local git object database')
  }

  // Compare the PR head tree directly against the trusted base revision tree.
  const changed = git(['diff', '--name-only', '--no-renames', base, head])
    .split(/\r?\n/)
    .filter(Boolean)
  const changedProtected = [...new Set(changed.filter((file) => PROTECTED.has(file)))].sort()

  if (!changedProtected.length) {
    console.log(
      JSON.stringify({ ok: true, base, head, changedProtected: [], approval: 'not required' }),
    )
    return
  }

  let config
  try {
    config = JSON.parse(git(['show', `${base}:.github/reference-approvers.json`]))
  } catch {
    fail('base revision is missing a valid .github/reference-approvers.json approval configuration')
  }
  const approvers = Array.isArray(config?.approvers)
    ? config.approvers.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
    : []
  const label = typeof config?.label === 'string' ? config.label.trim() : ''
  if (!approvers.length || !label) fail('base approval configuration must define label and approvers')
  const authorized = new Set(approvers.map((login) => login.toLowerCase()))

  const pr = (process.env.PR_NUMBER || '').trim()
  const repo = (process.env.GITHUB_REPOSITORY || '').trim()
  const token = (process.env.GITHUB_TOKEN || '').trim()
  const apiBase = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '')
  const scope = changedProtected.join(', ')
  if (!pr || !repo || !token) {
    fail(
      `protected files changed (${scope}); PR_NUMBER, GITHUB_REPOSITORY and GITHUB_TOKEN are required to verify authorized approval`,
    )
  }
  if (!/^\d+$/.test(pr) || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    fail('invalid PR_NUMBER or GITHUB_REPOSITORY')
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'project-breakout-reference-integrity',
  }
  const request = async (url) => {
    const response = await fetch(url, { headers })
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 200)
      throw new Error(`GitHub API ${url} returned HTTP ${response.status}: ${detail}`)
    }
    return response.json()
  }
  const api = (path) => request(`${apiBase}${path}`)
  const paginate = async (path) => {
    const out = []
    for (let page = 1; page <= 20; page++) {
      const separator = path.includes('?') ? '&' : '?'
      const batch = await request(`${apiBase}${path}${separator}per_page=100&page=${page}`)
      if (!Array.isArray(batch)) throw new Error(`GitHub API ${path} did not return an array`)
      out.push(...batch)
      if (batch.length < 100) return out
    }
    throw new Error(`GitHub API ${path} exceeded pagination limit`)
  }

  try {
    const pull = await api(`/repos/${repo}/pulls/${pr}`)
    if (!pull || pull.state !== 'open') fail('pull request is not open')
    if (pull.head?.sha !== head) {
      fail(`PR head advanced (${pull.head?.sha ?? 'missing'} != ${head}); approval must be re-evaluated on the current head`)
    }
    if (pull.base?.sha !== base) {
      fail(`PR base changed (${pull.base?.sha ?? 'missing'} != ${base}); re-run the check against the current base`)
    }
    const author = String(pull.user?.login || '').toLowerCase()
    const labels = Array.isArray(pull.labels)
      ? pull.labels.map((entry) => (typeof entry === 'string' ? entry : entry?.name)).filter(Boolean)
      : []
    if (!labels.includes(label)) {
      fail(`protected change (${scope}) requires label "${label}" applied by an authorized approver`)
    }

    const events = await paginate(`/repos/${repo}/issues/${pr}/events`)
    const labelEvent = events
      .filter(
        (event) =>
          event.event === 'labeled' &&
          event.label?.name === label &&
          authorized.has(String(event.actor?.login || '').toLowerCase()),
      )
      .sort((a, b) => Date.parse(a.created_at || 0) - Date.parse(b.created_at || 0))
      .pop()
    if (!labelEvent) {
      fail(`protected change (${scope}): label "${label}" must be applied by an authorized approver (${approvers.join(', ')})`)
    }

    const reviews = await paginate(`/repos/${repo}/pulls/${pr}/reviews`)
    const decisive = new Set(['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'])
    const latest = new Map()
    for (const review of reviews
      .filter((entry) => decisive.has(entry.state))
      .sort((a, b) => Date.parse(a.submitted_at || 0) - Date.parse(b.submitted_at || 0))) {
      const login = String(review.user?.login || '').toLowerCase()
      if (login) latest.set(login, review)
    }
    const approval = [...latest.values()].find((review) => {
      const login = String(review.user?.login || '').toLowerCase()
      return review.state === 'APPROVED' && review.commit_id === head && authorized.has(login) && login !== author
    })
    if (!approval) {
      fail(
        `protected change (${scope}) requires an APPROVED review on head ${head} from an authorized approver other than the PR author (${approvers.join(', ')})`,
      )
    }

    console.log(
      JSON.stringify({
        ok: true,
        base,
        head,
        changedProtected,
        approval: {
          label,
          labelAppliedBy: labelEvent.actor?.login ?? '',
          approvedBy: approval.user?.login ?? '',
          commit: approval.commit_id,
        },
      }),
    )
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
  }
}

await main()
