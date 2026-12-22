// Unit checks for the Pages Functions hardening (run: npm run test:functions).
// Covers: health build redaction, per-project events/feedback gating, API catch-all 404.
import assert from 'node:assert/strict'

const health = (await import('../functions/api/health.ts'))
const events = (await import('../functions/api/events.ts'))
const feedback = (await import('../functions/api/feedback.ts'))
const pulse = (await import('../functions/api/pulse.ts'))
const catchall = (await import('../functions/api/[[path]].ts'))

const mockDb = () => ({
  calls: 0,
  prepare() {
    const stmt = {
      bind() {
        return stmt
      },
      async run() {
        mockDb.calls++
      },
    }
    return stmt
  },
  async batch(stmts) {
    return stmts.map(() => ({}))
  },
})

const req = (path, { method = 'GET', headers = {}, body } = {}) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
const JWT = { 'cf-access-jwt-assertion': 'x.y.z' }
const env = (extra = {}) => ({ DB: mockDb(), ALPHA_BUILD: 'test-build', ...extra })

// 1. Health redacts the build without an Access JWT (public site posture).
let res = await health.onRequestGet({ request: req('/api/health'), env: env({ ALPHA_REQUIRE_ACCESS: '1' }) })
let body = await res.json()
assert.equal(res.status, 200)
assert.equal(body.ok, true)
assert.equal(body.build, 'redacted')

// 2. Health reveals the build behind Access.
res = await health.onRequestGet({ request: req('/api/health', { headers: JWT }), env: env() })
body = await res.json()
assert.equal(body.build, 'test-build')

// 3. Health reveals the build when a project explicitly opts in.
res = await health.onRequestGet({
  request: req('/api/health'),
  env: env({ ALPHA_HEALTH_BUILD_PUBLIC: '1' }),
})
body = await res.json()
assert.equal(body.build, 'test-build')

// 4. Events/feedback are disabled on projects without ALPHA_ALLOW_EVENTS_FEEDBACK.
const validEvents = { sessionId: 's1', events: [{ name: 'session_start', ts: 1, props: {} }] }
res = await events.onRequestPost({
  request: req('/api/events', { method: 'POST', body: validEvents }),
  env: env({ ALPHA_REQUIRE_ACCESS: '1' }),
})
assert.equal(res.status, 403)
assert.equal((await res.json()).error, 'disabled')

res = await feedback.onRequestPost({
  request: req('/api/feedback', { method: 'POST', body: { type: 'bug', message: 'hello there' } }),
  env: env(),
})
assert.equal(res.status, 403)
assert.equal((await res.json()).error, 'disabled')

// 5. Alpha posture: enabled + Access required but no JWT -> access required.
res = await events.onRequestPost({
  request: req('/api/events', { method: 'POST', body: validEvents }),
  env: env({ ALPHA_ALLOW_EVENTS_FEEDBACK: '1', ALPHA_REQUIRE_ACCESS: '1' }),
})
assert.equal(res.status, 403)
assert.equal((await res.json()).error, 'access required')

// 6. Alpha posture happy path (JWT present, dev DB mock).
res = await events.onRequestPost({
  request: req('/api/events', { method: 'POST', headers: JWT, body: validEvents }),
  env: env({ ALPHA_ALLOW_EVENTS_FEEDBACK: '1', ALPHA_REQUIRE_ACCESS: '1', ALPHA_SALT: 'test-salt' }),
})
assert.equal(res.status, 202)
assert.equal((await res.json()).accepted, 1)

// 7. Catch-all returns JSON 404 for unmatched API paths, any method.
for (const method of ['GET', 'POST', 'DELETE']) {
  res = await catchall.onRequest({ request: req('/api/doesnotexist', { method }), env: env() })
  assert.equal(res.status, 404)
  assert.equal((await res.json()).error, 'not found')
}

// 8. Public traffic pulse: aggregate-only upsert, no identifiers stored.
const pulseDb = () => {
  const writes = []
  return {
    writes,
    prepare(sql) {
      return {
        bind(...values) {
          writes.push({ sql, values })
          return this
        },
        async run() {
          writes.push({ sql, values: [], ran: true })
        },
      }
    },
  }
}
const pulseEnv = (db = pulseDb()) => ({ DB: db })
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/160.0.0.0 Safari/537.36'

let db = pulseDb()
res = await pulse.onRequestPost({
  request: req('/api/pulse', { method: 'POST', body: { kind: 'visit', returning: false }, headers: { 'user-agent': UA } }),
  env: pulseEnv(db),
})
assert.equal(res.status, 202)
assert.deepEqual(await res.json(), { ok: true, stored: true })
assert.match(db.writes[0].sql, /INSERT INTO pulse \(day, kind, bucket, count\)/)
assert.match(db.writes[0].sql, /ON CONFLICT\(day, kind, bucket\)/)
assert.match(db.writes[0].sql, /count = count \+ 1/)
assert.equal(db.writes[0].values[1], 'visit')
assert.equal(db.writes[0].values[2], 0)
assert.match(db.writes[0].values[0], /^\d{4}-\d{2}-\d{2}$/)

db = pulseDb()
res = await pulse.onRequestPost({
  request: req('/api/pulse', { method: 'POST', body: { kind: 'match_start', returning: true }, headers: { 'user-agent': UA } }),
  env: pulseEnv(db),
})
assert.equal(res.status, 202)
assert.equal(db.writes[0].values[2], 1, 'returning visit -> bucket 1')

db = pulseDb()
res = await pulse.onRequestPost({
  request: req('/api/pulse', { method: 'POST', body: { kind: 'match_end', returning: false }, headers: { 'user-agent': 'Googlebot/2.1' } }),
  env: pulseEnv(db),
})
assert.equal(res.status, 202)
assert.equal(db.writes[0].values[2], 2, 'bot user agent -> bucket 2')

db = pulseDb()
res = await pulse.onRequestPost({
  request: req('/api/pulse', {
    method: 'POST',
    body: { kind: 'visit', returning: false },
    headers: { 'user-agent': UA, 'sec-fetch-site': 'cross-site' },
  }),
  env: pulseEnv(db),
})
assert.equal(res.status, 202)
assert.equal(db.writes[0].values[2], 2, 'cross-site beacon -> bucket 2')

res = await pulse.onRequestPost({
  request: req('/api/pulse', { method: 'POST', body: { kind: 'unknown' }, headers: { 'user-agent': UA } }),
  env: pulseEnv(),
})
assert.equal(res.status, 400)
res = await pulse.onRequestPost({
  request: new Request('http://localhost/api/pulse', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': UA },
    body: '{not json',
  }),
  env: pulseEnv(),
})
assert.equal(res.status, 400)

// Strict payload shape: no extra fields, boolean returning, JSON content type.
res = await pulse.onRequestPost({
  request: req('/api/pulse', {
    method: 'POST',
    body: { kind: 'visit', returning: false, id: 'forbidden' },
    headers: { 'user-agent': UA },
  }),
  env: pulseEnv(),
})
assert.equal(res.status, 400)
res = await pulse.onRequestPost({
  request: req('/api/pulse', {
    method: 'POST',
    body: { kind: 'visit', returning: 'yes' },
    headers: { 'user-agent': UA },
  }),
  env: pulseEnv(),
})
assert.equal(res.status, 400)
res = await pulse.onRequestPost({
  request: new Request('http://localhost/api/pulse', {
    method: 'POST',
    headers: { 'content-type': 'text/plain', 'user-agent': UA },
    body: '{"kind":"visit","returning":false}',
  }),
  env: pulseEnv(),
})
assert.equal(res.status, 400)
db = pulseDb()
res = await pulse.onRequestPost({
  request: new Request('http://localhost/api/pulse', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8', 'user-agent': UA },
    body: '{"kind":"visit"}',
  }),
  env: pulseEnv(db),
})
assert.equal(res.status, 202)
assert.equal(db.writes[0].values[2], 0, 'returning is optional and defaults to first counted visit')

// Pre-migration database (missing pulse table): client never sees an error.
const failingDb = {
  prepare() {
    return {
      bind() {
        return this
      },
      async run() {
        throw new Error('no such table: pulse')
      },
    }
  },
}
res = await pulse.onRequestPost({
  request: req('/api/pulse', { method: 'POST', body: { kind: 'visit', returning: false }, headers: { 'user-agent': UA } }),
  env: pulseEnv(failingDb),
})
assert.equal(res.status, 202)
assert.deepEqual(await res.json(), { ok: true, stored: false })

console.log(JSON.stringify({ ok: true, checks: 17 }, null, 2))
