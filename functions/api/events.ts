import {
  accessGuard,
  alphaRoutesDisabled,
  cohort,
  cors,
  country,
  json,
  readJson,
  testerHash,
  text,
  userAgent,
  EVENT_NAMES,
  type Env,
} from '../_lib'

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const headers = cors(request, env)
  if (alphaRoutesDisabled(env)) return json({ error: 'disabled' }, 403, headers)
  if (accessGuard(request, env)) return json({ error: 'access required' }, 403, headers)

  const body = await readJson(request)
  if (!body || !Array.isArray(body.events)) return json({ error: 'invalid payload' }, 400, headers)

  const sessionId = text(body.sessionId, 64)
  if (!sessionId) return json({ error: 'missing session' }, 400, headers)

  const events = (body.events as unknown[]).slice(0, 50)
  const playerId = text(body.playerId, 64) || null
  const appVersion = text(body.appVersion, 32) || null
  const buildId = text(body.buildId, 64) || null
  const path = text(body.path, 160) || null
  const cohortValue = cohort(request, body) || null
  const hash = await testerHash(request, env.ALPHA_SALT)
  const receivedAt = Date.now()
  const agent = userAgent(request)
  const nation = country(request)

  const statements = []
  for (const raw of events) {
    if (!raw || typeof raw !== 'object') continue
    const event = raw as { name?: unknown; ts?: unknown; props?: unknown }
    if (typeof event.name !== 'string' || !EVENT_NAMES.has(event.name)) continue
    const ts =
      typeof event.ts === 'number' && Number.isSafeInteger(event.ts) && event.ts > 0 ? event.ts : receivedAt
    let props = '{}'
    try {
      props = JSON.stringify(event.props ?? {}).slice(0, 4096)
    } catch {
      props = '{}'
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO events
          (ts, received_at, session_id, player_id, tester_hash, cohort, name, props, app_version, build_id, path, user_agent, country)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        ts,
        receivedAt,
        sessionId,
        playerId,
        hash,
        cohortValue,
        event.name,
        props,
        appVersion,
        buildId,
        path,
        agent,
        nation,
      ),
    )
  }

  if (!statements.length) return json({ ok: true, accepted: 0 }, 202, headers)
  await env.DB.batch(statements)
  return json({ ok: true, accepted: statements.length }, 202, headers)
}

export const onRequestOptions = async ({ request, env }: { request: Request; env: Env }) =>
  new Response(null, { status: 204, headers: cors(request, env) })
