import { json, readJson, text, userAgent, type Env } from '../_lib'

const KINDS = new Set(['visit', 'match_start', 'match_end'])
// Bot-like user agents are counted in bucket 2 instead of being dropped, so
// reports can separate machine traffic from players without bot protection.
const BOT = /bot|crawl|spider|slurp|curl\/|wget\/|python-requests|headless|facebookexternalhit|preview|monitor|uptime/i

/** Aggregate-only traffic counters. One row per UTC day / kind / bucket:
 *  bucket 0 = first visit on this device, 1 = returning, 2 = bot-like. */
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const body = await readJson(request, 2048)
  if (!body) return json({ error: 'invalid payload' }, 400)
  const kind = text(body.kind, 16)
  if (!KINDS.has(kind)) return json({ error: 'unknown kind' }, 400)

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
