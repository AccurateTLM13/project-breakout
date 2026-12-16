// Shared helpers for Cloudflare Pages Functions.
// These files run on the edge; do not import React or browser-only modules.

export interface Env {
  DB: D1DatabaseLike
  ALPHA_SALT?: string
  ALPHA_REQUIRE_ACCESS?: string
  ALPHA_ALLOWED_ORIGIN?: string
  ALPHA_BUILD?: string
  /** Set only on the alpha project. Events/feedback stay disabled everywhere else,
   *  even though the same Functions bundle is deployed to the public site project. */
  ALPHA_ALLOW_EVENTS_FEEDBACK?: string
  /** When '1', /api/health reveals the build ID without an Access JWT. */
  ALPHA_HEALTH_BUILD_PUBLIC?: string
}

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike
  run(): Promise<unknown>
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike
  batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>
}

export const EVENT_NAMES = new Set([
  'alpha_open',
  'session_start',
  'session_end',
  'consent',
  'mode_select',
  'setup_view',
  'match_start',
  'point_end',
  'match_end',
  'cup_start',
  'cup_result',
  'daily_result',
  'replay_open',
  'settings_open',
  'feedback_open',
  'feedback_submit',
  'client_error',
  'perf',
  'save_export',
  'save_import',
  'device_gate',
  'range_start',
  'range_end',
])

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  })
}

export function cors(request: Request, env: Env) {
  const origin = request.headers.get('origin')
  const allowed = env.ALPHA_ALLOWED_ORIGIN
  if (!allowed || !origin || origin !== allowed) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'Origin',
  }
}

export function accessGuard(request: Request, env: Env) {
  return env.ALPHA_REQUIRE_ACCESS === '1' && !request.headers.get('cf-access-jwt-assertion')
}

/** True when this project must not accept telemetry/feedback at all (public site). */
export function alphaRoutesDisabled(env: Env) {
  return env.ALPHA_ALLOW_EVENTS_FEEDBACK !== '1'
}

export async function readJson(request: Request, max = 32768): Promise<Record<string, unknown> | null> {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > max) return null
  try {
    const raw = await request.text()
    if (raw.length > max) return null
    const value = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

export function text(value: unknown, max: number) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max)
}

export function integer(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
    ? value
    : fallback
}

export function cohort(request: Request, body: Record<string, unknown>) {
  const url = new URL(request.url)
  const raw = text(body.cohort ?? url.searchParams.get('cohort') ?? url.searchParams.get('ref'), 32)
    .toLowerCase()
  return /^[a-z0-9_-]{1,32}$/.test(raw) ? raw : ''
}

export function country(request: Request) {
  return text((request as { cf?: { country?: string } }).cf?.country, 8)
}

export function userAgent(request: Request) {
  return text(request.headers.get('user-agent'), 300)
}

/** Hash the Cloudflare Access email so D1 never stores a raw address. */
export async function testerHash(request: Request, salt?: string) {
  if (!salt) return null
  const jwt = request.headers.get('cf-access-jwt-assertion')
  if (!jwt) return null
  try {
    const part = jwt.split('.')[1]
    if (!part) return null
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as {
      email?: unknown
    }
    const email = text(payload.email, 200).toLowerCase()
    if (!email) return null
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${email}`))
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}
