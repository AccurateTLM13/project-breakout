import { json } from '../_lib'

export const onRequestGet = async ({ env }: { env: { ALPHA_BUILD?: string } }) =>
  json({
    ok: true,
    service: 'project-breakout',
    build: env.ALPHA_BUILD ?? 'unknown',
    now: Date.now(),
  })
