import { json, type Env } from '../_lib'

export const onRequestGet = async ({
  request,
  env,
}: {
  request: Request
  env: Env
}) => {
  // Uptime checks only need 200 + ok. The build ID is revealed only behind
  // Access (alpha host) or when a project explicitly opts in, so the public
  // site health endpoint does not fingerprint the deployed version.
  const authed = !!request.headers.get('cf-access-jwt-assertion')
  const reveal = authed || env.ALPHA_HEALTH_BUILD_PUBLIC === '1'
  return json({
    ok: true,
    service: 'project-breakout',
    build: reveal ? (env.ALPHA_BUILD ?? 'unknown') : 'redacted',
    now: Date.now(),
  })
}
