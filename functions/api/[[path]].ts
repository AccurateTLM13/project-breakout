import { cors, json, type Env } from '../_lib'

// Catch-all for unmatched /api/* paths. Without this, Pages falls back to
// serving the landing index.html with 200 for unknown API GETs, which masks
// real 404s in monitoring. Specific routes (health/apply/events/feedback)
// take precedence over this catch-all.
export const onRequest = async ({ request, env }: { request: Request; env: Env }) =>
  json({ error: 'not found' }, 404, cors(request, env))
