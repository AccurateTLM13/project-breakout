import {
  accessGuard,
  alphaRoutesDisabled,
  cohort,
  cors,
  json,
  integer,
  readJson,
  testerHash,
  text,
  type Env,
} from '../_lib'

const TYPES = new Set(['bug', 'confusion', 'idea', 'other'])
const SEVERITIES = new Set(['blocker', 'major', 'minor', 'polish'])

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const headers = cors(request, env)
  if (alphaRoutesDisabled(env)) return json({ error: 'disabled' }, 403, headers)
  if (accessGuard(request, env)) return json({ error: 'access required' }, 403, headers)

  const body = await readJson(request, 16384)
  if (!body) return json({ error: 'invalid payload' }, 400, headers)

  const type = text(body.type, 20)
  const message = text(body.message, 4000)
  if (!TYPES.has(type) || message.length < 3) return json({ error: 'invalid feedback' }, 400, headers)

  const rawSeverity = text(body.severity, 16)
  const severity = SEVERITIES.has(rawSeverity) ? rawSeverity : null
  const fun = integer(body.fun, 1, 5, 0) || null
  const expected = text(body.expected, 2000) || null
  const contact = text(body.contact, 200) || null
  const sessionId = text(body.sessionId, 64) || null
  const playerId = text(body.playerId, 64) || null
  const buildId = text(body.buildId, 64) || null
  const cohortValue = cohort(request, body) || null
  const hash = await testerHash(request, env.ALPHA_SALT)

  let diagnostics = '{}'
  try {
    diagnostics = JSON.stringify(body.diagnostics ?? {}).slice(0, 8192)
  } catch {
    diagnostics = '{}'
  }

  const now = Date.now()
  await env.DB.prepare(
    `INSERT INTO feedback
      (ts, session_id, player_id, tester_hash, cohort, build_id, type, severity, fun, message, expected, contact, diagnostics, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      now,
      sessionId,
      playerId,
      hash,
      cohortValue,
      buildId,
      type,
      severity,
      fun,
      message,
      expected,
      contact,
      diagnostics,
      now,
    )
    .run()

  return json({ ok: true }, 201, headers)
}

export const onRequestOptions = async ({ request, env }: { request: Request; env: Env }) =>
  new Response(null, { status: 204, headers: cors(request, env) })
