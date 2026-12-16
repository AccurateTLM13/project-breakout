import { cohort, cors, json, readJson, text, type Env } from '../_lib'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const headers = cors(request, env)
  const body = await readJson(request, 16384)
  if (!body) return json({ error: 'invalid payload' }, 400, headers)

  // Honeypot: real people leave this empty.
  if (text(body.website, 10)) return json({ ok: true }, 201, headers)

  const name = text(body.name, 80)
  const email = text(body.email, 200).toLowerCase()
  if (name.length < 2 || !EMAIL.test(email) || body.age !== true) {
    return json({ error: 'Please complete the required fields.' }, 400, headers)
  }

  const values = [
    name,
    email,
    text(body.discord, 80) || null,
    text(body.timezone, 80) || null,
    text(body.paintball, 40) || null,
    text(body.fps, 40) || null,
    text(body.specs, 300) || null,
    text(body.availability, 120) || null,
    text(body.motivation, 2000) || null,
    cohort(request, body) || null,
  ]

  try {
    await env.DB.prepare(
      `INSERT INTO applications
        (ts, name, email, discord, timezone, age_ok, paintball, fps, specs, availability, motivation, ref)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(Date.now(), ...values)
      .run()
  } catch (error) {
    if (String(error).toUpperCase().includes('UNIQUE')) return json({ ok: true, duplicate: true }, 200, headers)
    console.error('apply insert failed', error)
    return json({ error: 'Could not save the application.' }, 500, headers)
  }

  return json({ ok: true }, 201, headers)
}

export const onRequestOptions = async ({ request, env }: { request: Request; env: Env }) =>
  new Response(null, { status: 204, headers: cors(request, env) })
