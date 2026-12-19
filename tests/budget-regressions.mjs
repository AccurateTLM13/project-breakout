// Adversarial checks for the delivery budgets and cache/hash invariants.
// Demonstrates that intentionally introduced regressions fail the gate.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const KIB = 1024
const repo = process.cwd()
const current = JSON.parse(readFileSync('reports/perf/current.json', 'utf8'))
const reference = JSON.parse(readFileSync('reports/perf/reference.json', 'utf8'))
const tmp = mkdtempSync(join(tmpdir(), 'breakout-budget-adversarial-'))

const runBudget = (args) => {
  const result = spawnSync(process.execPath, ['tools/budget.mjs', ...args], { cwd: repo, encoding: 'utf8' })
  return { status: result.status, out: (result.stdout || '') + (result.stderr || '') }
}
const failLines = (out) => out.split(/\r?\n/).filter((line) => line.startsWith('FAIL'))
const clone = () => JSON.parse(JSON.stringify(current))
const testJson = (name, mutate) => {
  const copy = clone()
  mutate(copy)
  // Derived totals are validated separately; clear them so a targeted mutation
  // only exercises the intended measured-budget checks.
  delete copy.totals
  const file = join(tmp, `${name}.json`)
  writeFileSync(file, JSON.stringify(copy, null, 2))
  const result = runBudget([
    '--current',
    file,
    '--reference',
    resolve('reports/perf/reference.json'),
    '--baseline',
    resolve('reports/perf/baseline.json'),
    '--site',
    resolve('site'),
    '--dist',
    resolve('dist'),
  ])
  assert.notEqual(result.status, 0, `${name}: tampered measurement unexpectedly passed`)
  const fails = failLines(result.out)
  assert.ok(fails.length > 0, `${name}: no FAIL lines emitted`)
  return { fails, out: result.out }
}
const expectFail = (name, pattern, mutate) => {
  const { fails, out } = testJson(name, mutate)
  assert.ok(fails.some((line) => pattern.test(line)), `${name}: expected ${pattern}; got:\n${out}`)
}
try {
  // 0. Sanity: committed current/reference passes.
  {
    const result = runBudget([
      '--current',
      resolve('reports/perf/current.json'),
      '--reference',
      resolve('reports/perf/reference.json'),
      '--baseline',
      resolve('reports/perf/baseline.json'),
      '--site',
      resolve('site'),
      '--dist',
      resolve('dist'),
    ])
    assert.equal(result.status, 0, `baseline budget failed:\n${result.out}`)
    assert.match(result.out, /budget: \d+\/\d+ checks passed/)
  }

  const refCold = reference.phases.cold.wireBytes
  const refWarm = reference.phases.warm.wireBytes
  const refMatch = reference.phases.matchCold.wireBytes
  const refWarmMatch = reference.phases.warmMatch.wireBytes
  const refCumulative = refCold + refMatch
  const coldSlack = Math.max(16 * KIB, Math.ceil(refCold * 0.03))
  const warmSlack = Math.max(512, Math.ceil(refWarm * 0.1))
  const matchSlack = Math.max(32 * KIB, Math.ceil(refMatch * 0.02))
  const matchColdLimit = Math.max(refMatch + matchSlack, Math.ceil(refMatch * 1.02))
  const cumulativeLimit = Math.max(refCumulative + 32 * KIB, Math.ceil(refCumulative * 1.015))
  const warmMatchLimit = Math.max(refWarmMatch + 512, Math.ceil(refWarmMatch * 1.1))

  // 1. Cold menu regression (+1 B over regression budget) fails the regression gate,
  // not just a loose absolute ceiling.
  expectFail('cold-regression', /FAIL\s+regression budget: cold menu/, (j) => {
    j.phases.cold.wireBytes = refCold + coldSlack + 1
  })
  // 2. Old 3x cold growth (1.5 MB) now fails regression AND absolute ceilings.
  {
    const { fails } = testJson('cold-1.5MB', (j) => {
      j.phases.cold.wireBytes = 1_500_000
    })
    assert.ok(fails.some((l) => /absolute ceiling: cold menu/.test(l)))
    assert.ok(fails.some((l) => /regression budget: cold menu/.test(l)))
  }
  // 3. Cold absolute ceiling fails independently above 512 KiB.
  expectFail('cold-ceiling', /FAIL\s+absolute ceiling: cold menu/, (j) => {
    j.phases.cold.wireBytes = 512 * KIB + 1
  })
  // 4. Warm repeat regression and 15x old allowance both fail now.
  expectFail('warm-regression', /FAIL\s+regression budget: repeat menu/, (j) => {
    j.phases.warm.wireBytes = refWarm + warmSlack + 1
  })
  expectFail('warm-15x', /FAIL\s+regression budget: repeat menu/, (j) => {
    j.phases.warm.wireBytes = 15 * KIB
  })
  // 5. Match incremental regression fails; 4 MB old blind spot fails ceiling + regression.
  expectFail('match-regression', /FAIL\s+regression budget: incremental match/, (j) => {
    j.phases.matchCold.wireBytes = matchColdLimit + 1
  })
  {
    const { fails } = testJson('match-4MB', (j) => {
      j.phases.matchCold.wireBytes = 4_000_000
    })
    assert.ok(fails.some((l) => /absolute ceiling: incremental match/.test(l)))
    assert.ok(fails.some((l) => /regression budget: incremental match/.test(l)))
  }
  // 6. Cumulative-only regression: each phase stays inside its own regression
  // budget but the combined cold-to-match transfer exceeds its limit.
  {
    const { fails, out } = testJson('cumulative-only', (j) => {
      j.phases.cold.wireBytes = refCold + 10 * KIB
      j.phases.matchCold.wireBytes = refMatch + 28 * KIB
    })
    assert.ok(
      fails.some((l) => /regression budget: cold-to-match cumulative/.test(l)),
      `cumulative-only mutation did not fail cumulative check:\n${out}`,
    )
    assert.ok(!fails.some((l) => /regression budget: cold menu/.test(l)), 'cold regression should not fire')
    assert.ok(!fails.some((l) => /regression budget: incremental match/.test(l)), 'match regression should not fire')
  }
  // 7. Warm-match regression fails.
  expectFail('warm-match-regression', /FAIL\s+regression budget: warm match cycle/, (j) => {
    j.phases.warmMatch.wireBytes = warmMatchLimit + 1
  })
  // 8. Cumulative absolute ceiling fails independently while both contributing
  // absolute ceilings still pass (2.50 MB cap is below the sum of stage caps).
  {
    const { fails, out } = testJson('cumulative-ceiling', (j) => {
      j.phases.cold.wireBytes = 510_000
      j.phases.matchCold.wireBytes = 1_995_000
    })
    assert.ok(
      fails.some((l) => /absolute ceiling: cold-to-match cumulative/.test(l)),
      `cumulative ceiling did not fail:\n${out}`,
    )
    assert.ok(!fails.some((l) => /absolute ceiling: cold menu/.test(l)))
    assert.ok(!fails.some((l) => /absolute ceiling: incremental match/.test(l)))
  }

  // 9. Cache/hash invariants: making hand-named landing /assets/* immutable again fails.
  {
    const siteCopy = join(tmp, 'site-immutable-landing')
    cpSync('site', siteCopy, { recursive: true })
    const headers = join(siteCopy, '_headers')
    const text = readFileSync(headers, 'utf8').replace(
      /\/assets\/\*\r?\n\s+Cache-Control: public, max-age=300, must-revalidate/,
      '/assets/*\n  Cache-Control: public, max-age=31536000, immutable',
    )
    assert.notEqual(text, readFileSync(headers, 'utf8'), 'header mutation did not apply')
    writeFileSync(headers, text)
    const result = runBudget([
      '--current',
      resolve('reports/perf/current.json'),
      '--reference',
      resolve('reports/perf/reference.json'),
      '--baseline',
      resolve('reports/perf/baseline.json'),
      '--site',
      siteCopy,
      '--dist',
      resolve('dist'),
    ])
    assert.notEqual(result.status, 0, 'immutable unhashed landing assets unexpectedly passed')
    const fails = failLines(result.out)
    assert.ok(fails.some((l) => /immutable caching only matches content-versioned files/.test(l)), fails.join('\n'))
    assert.ok(fails.some((l) => /_headers \/assets\/\* has an explicit mutable policy/.test(l)), fails.join('\n'))
  }
  // 10. Shell build-id mismatch fails.
  {
    const siteCopy = join(tmp, 'site-bad-build-meta')
    cpSync('site', siteCopy, { recursive: true })
    const shell = join(siteCopy, 'play', 'index.html')
    const text = readFileSync(shell, 'utf8').replace(/(<meta name="pb-build" content=")[a-f0-9]{12}(" \/>)/, '$1000000000000$2')
    assert.notEqual(text, readFileSync(shell, 'utf8'), 'build meta mutation did not apply')
    writeFileSync(shell, text)
    const result = runBudget([
      '--current',
      resolve('reports/perf/current.json'),
      '--reference',
      resolve('reports/perf/reference.json'),
      '--baseline',
      resolve('reports/perf/baseline.json'),
      '--site',
      siteCopy,
      '--dist',
      resolve('dist'),
    ])
    assert.notEqual(result.status, 0, 'mismatched pb-build meta unexpectedly passed')
    assert.ok(failLines(result.out).some((l) => /HTML shell embeds the matching pb-build id/.test(l)))
  }

  console.log(
    JSON.stringify({
      ok: true,
      checks: 12,
      limits: { coldSlack, warmSlack, matchColdLimit, cumulativeLimit, warmMatchLimit },
    }),
  )
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
