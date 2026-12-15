# break out alpha backend

Cloudflare Pages Functions and D1 schema for the private alpha. The full infrastructure runbook is [docs/ALPHA-TECH.md](../docs/ALPHA-TECH.md).

## Files

| Path | Purpose |
| --- | --- |
| `schema.sql` | D1 tables: `events`, `feedback`, `applications` |
| `queries.sql` | Reporting: funnel, retention, modes, errors, feedback |
| `../functions/api/events.ts` | `POST /api/events` — batched anonymous telemetry |
| `../functions/api/feedback.ts` | `POST /api/feedback` — in-game feedback |
| `../functions/api/apply.ts` | `POST /api/apply` — landing-page application |
| `../functions/api/health.ts` | `GET /api/health` — liveness + build |
| `../functions/_lib.ts` | Validation, CORS, Access hash |

## First-time setup

```sh
npx wrangler login
npx wrangler d1 create breakout-alpha
# database_id is already wired into wrangler.toml and wrangler.site.toml
npx wrangler d1 execute breakout-alpha --remote --file=alpha/schema.sql
npx wrangler pages secret put ALPHA_SALT --project-name breakout-alpha
```

Bind `DB` → `breakout-alpha` in both Pages projects (`breakout-alpha` and `breakout-site`), production and preview.

Set these variables in the `breakout-alpha` Pages project:

| Variable | Value |
| --- | --- |
| `ALPHA_BUILD` | `0.3.0-private-alpha.1` or commit SHA |
| `ALPHA_REQUIRE_ACCESS` | `1` (blocks `/api/events` and `/api/feedback` without an Access JWT) |

Do not set `ALPHA_REQUIRE_ACCESS=1` for local development or for the public site project.

## Local development

```sh
cp .dev.vars.example .dev.vars
npm run build:alpha
npx wrangler pages dev dist-alpha --d1 DB=breakout-alpha
```

Open the printed URL. The game calls same-origin `/api/events` and `/api/feedback`.

## Checks

```sh
curl -s https://alpha.playprojectbreakout.com/api/health
curl -s -X POST https://alpha.playprojectbreakout.com/api/events \
  -H 'content-type: application/json' \
  -d '{"sessionId":"test","events":[{"name":"session_start"}]}'
```

The second call should return 403 without an Access session.

## Capture harness

`alpha/capture.html` is copied into the alpha build root by
`tools/alpha-capture.mjs` (run by `npm run build:alpha`), so it is served at
`/capture.html` on the Access-gated alpha host only. It deliberately does **not**
ship in the public build or at `/play/`. It must sit next to the game `index.html`
it fetches: open it, press Record (or use `?record=1&mode=spectate&seconds=240`),
and it auto-starts a spectated match and downloads a WebM recording. It runs
entirely in the browser; nothing is uploaded.

## Privacy notes

- No IP addresses are stored. `country` comes from Cloudflare's edge.
- `tester_hash` is SHA-256(`ALPHA_SALT` + `:` + lower-cased Access email). The raw email never enters D1.
- `contact` in feedback is optional and stored only so the team can reply.
- Retention: events 90 days, feedback 12 months, applications 6 months. Export before deleting.
- Never commit `.dev.vars`, exports or secrets.
