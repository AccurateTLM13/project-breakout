// PR metadata arrives through environment variables, never interpolated into shell code.
import assert from 'node:assert/strict'

function permitted(base, head, sameRepository) {
  if (base === 'main') return sameRepository && head === 'staging'
  if (base === 'staging') return sameRepository && head === 'dev'
  if (base === 'dev') return !['main', 'staging', 'dev'].includes(head)
  return true // Non-release PRs do not publish anything.
}

for (const base of ['dev', 'staging', 'main']) {
  for (const head of ['topic', 'dev', 'staging', 'main']) {
    for (const local of [true, false]) {
      const expected = base === 'dev' ? head === 'topic' : local && head === (base === 'main' ? 'staging' : 'dev')
      assert.equal(permitted(base, head, local), expected)
    }
  }
}

if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
  const { GITHUB_BASE_REF: base, GITHUB_HEAD_REF: head, SOURCE_REPO, GITHUB_REPOSITORY } = process.env
  assert.ok(base && head && SOURCE_REPO && GITHUB_REPOSITORY, 'Missing PR metadata')
  assert.ok(permitted(base, head, SOURCE_REPO === GITHUB_REPOSITORY),
    'Use a topic PR into dev, then promote dev to staging and staging to main in this repository')
}
