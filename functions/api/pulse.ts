import { json, readJson, text, userAgent, type Env } from '../_lib'

const KINDS = new Set(['visit', 'match_start', 'match_end'])
// Bot-like user agents are counted in bucket 2 instead of being dropped, so
// reports can separate machine traffic from players without bot protection.
const BOT = /bot|crawl|spider|slurp|curl\/|wget\/|python-requests|headless|facebookexternalhit|preview|monitor|uptime/i

/** Aggregate-only traffic counters. One row per UTC day / kind / bucket:
 *  bucket 0 = first counted visit on this device, 1 = returning, 2 = bot-like.
 *
 *  This is an unauthenticated traffic signal, not an audited player count.
 *  Obvious bot-like user agents and cross-site browser beacons are bucketed as
 *  2, and payloads must be exact JSON `{kind, [returning]}`. There is no rate
 *  limit or per-visitor deduplication (that would require persistent
 *  identifiers), so automated same-origin-like requests can inflate counters;
 *  treat the totals as coarse signals only. */
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const contentType = (request.headers.get('content-type') || '').trim()
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return json({ error: 'invalid payload' }, 400)
  }
  const body = await readJson(request, 2048)
  if (!body) return json({ error: 'invalid payload' }, 400)
  const keys = Object.keys(body)
  if (!keys.every((key) => key === 'kind' || key === 'returning')) {
    return json({ error: 'invalid payload' }, 400)
  }
  if (typeof body.kind !== 'string' || !KINDS.has(body.kind)) {
    return json({ error: 'unknown kind' }, 400)
  }
  if (body.returning !== undefined && typeof body.returning !== 'boolean') {
    return json({ error: 'invalid payload' }, 400)
  }
  const kind = body.kind

  const ua = userAgent(request)
  const bot =
    !ua || BOT.test(ua) || request.headers.get('sec-fetch-site') === 'cross-site'
  const bucket = bot ? 2 : body.returning === true ? 1 : 0
  const day = new Date().toISOString().slice(0, 10)

  try {
    await env.DB.prepare(
      `INSERT INTO pulse (day, kind, bucket, count) VALUES (?, ?, ?, 1)
       ON CONFLICT(day, kind, bucket) DO UPDATE SET count = count + 1`,
    )
      .bind(day, kind, bucket)
      .run()
  } catch (error) {
    // Pre-migration database (no pulse table yet): accept quietly so the client
    // never sees an error; counters start once the migration is applied.
    console.error('pulse write failed', error)
    return json({ ok: true, stored: false }, 202)
  }
  return json({ ok: true, stored: true }, 202)
}
