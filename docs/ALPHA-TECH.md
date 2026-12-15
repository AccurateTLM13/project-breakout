# Private Alpha — Infrastructure Runbook

How the private alpha is hosted, protected, instrumented and deployed. The plan is in [PRIVATE-ALPHA.md](PRIVATE-ALPHA.md); the tester script is in [ALPHA-PLAYTEST-KIT.md](ALPHA-PLAYTEST-KIT.md).

---

## 1. Architecture

```
                         Cloudflare DNS (playprojectbreakout.com)
                                      │
             ┌────────────────────────┴────────────────────────┐
             │                                                 │
   playprojectbreakout.com                        alpha.playprojectbreakout.com
   Cloudflare Pages: breakout-site               Cloudflare Pages: breakout-alpha
   static site/ (public)                         dist-alpha/ + functions/ (Access)
             │                                                 │
             │  /api/apply                                     │  /api/events
             │                                                 │  /api/feedback
             │                                                 │  /api/health
             └──────────────────────┬──────────────────────────┘
                                    │
                          Cloudflare D1: breakout-alpha
                          events · feedback · applications
```

- **Landing site:** static, no framework, deployed from `site/`.
- **Alpha game:** the existing Vite build in alpha mode, output `dist-alpha/`.
- **Functions:** Cloudflare Pages Functions in `functions/`; shared by both projects, bound to the same D1 database.
- **Access:** Cloudflare Zero Trust in front of the alpha hostname only.
- **Analytics:** Cloudflare Web Analytics for page views; custom D1 events for gameplay.

### Why this stack

- The domain is already on Cloudflare nameservers.
- Cloudflare Pages free tier handles the traffic; 30 testers are negligible.
- Access gives real email-OTP protection without building auth.
- D1 gives a queryable, exportable event store without another service.
- The public build stays on GitHub Pages and does not inherit alpha code paths.

---

## 2. Domain and DNS

### Current state

- `playprojectbreakout.com` has Cloudflare nameservers (`vasilii.ns.cloudflare.com`, `danica.ns.cloudflare.com`).
- No A/CNAME records are currently published; `www` and `alpha` do not resolve.
- Confirm the domain is in the Cloudflare account before creating Pages projects.

### Records

Cloudflare Pages custom domains create the records automatically. If creating manually:

| Name | Type | Target | Proxy |
| --- | --- | --- | --- |
| `@` | CNAME (flattened) | `breakout-site.pages.dev` | Proxied |
| `www` | CNAME | `breakout-site.pages.dev` | Proxied |
| `alpha` | CNAME | `breakout-alpha.pages.dev` | Proxied |

- Redirect `www` → apex with a Cloudflare Redirect Rule (301, preserve path/query).
- Keep the GitHub Pages URL as a fallback: `https://accuratetlm13.github.io/project-breakout/`.
- Do not redirect the GitHub Pages URL until the custom domain has been stable for a week.

### Email

Use Cloudflare Email Routing (free):

- `hello@playprojectbreakout.com` → owner inbox.
- `alpha@playprojectbreakout.com` → owner inbox (tester support).
- `privacy@playprojectbreakout.com` → owner inbox (data requests).

Verify each destination address. Do not publish an email that is not monitored.

---

## 3. Cloudflare Pages projects

### `breakout-site`

| Setting | Value |
| --- | --- |
| Repository | `AccurateTLM13/project-breakout` |
| Production branch | `alpha/development` (or `main`) |
| Root directory | repository root |
| Build command | *(none)* |
| Output directory | `site` |
| Environment variables | none |
| D1 binding | `DB` → `breakout-alpha` |
| Custom domains | `playprojectbreakout.com`, `www.playprojectbreakout.com` |

The site is plain HTML/CSS/JS. No build step is needed. The root-level `functions/` directory supplies `/api/apply`.

### `breakout-alpha`

| Setting | Value |
| --- | --- |
| Repository | `AccurateTLM13/project-breakout` |
| Production branch | `alpha/development` |
| Root directory | repository root |
| Build command | `npm ci && npm run build:alpha` |
| Output directory | `dist-alpha` |
| Node version | 22 |
| Environment variables | `VITE_ALPHA=1`, `VITE_ALPHA_ENDPOINT=/api/events`, `VITE_APP_VERSION=0.3.0-private-alpha.1`, `VITE_BUILD_ID=<commit>` |
| D1 binding | `DB` → `breakout-alpha` |
| Secret | `ALPHA_SALT` (random 32+ chars) |
| Custom domain | `alpha.playprojectbreakout.com` |

`VITE_BUILD_ID` can be set to the commit SHA by the CI workflow; a local build falls back to `dev`.

### Direct deploy fallback

If Git integration is not used, deploy with Wrangler from the repository root:

```sh
npm ci
npm run build:alpha
npm run build:site-play   # public game copy at site/play/ → playprojectbreakout.com/play
npx wrangler pages deploy dist-alpha --project-name breakout-alpha
# Pages rejects custom config paths: swap wrangler.site.toml into place, deploy, restore
cp wrangler.site.toml wrangler.toml
npx wrangler pages deploy site --project-name breakout-site
git checkout -- wrangler.toml
```

Functions are bundled from `functions/` in the working directory. Verify the first deploy includes `/api/health` before inviting testers.

The public game at `/play/` is generated by `tools/site-play.mjs` from the public build: it rewrites canonical/OG URLs to the branded domain and the favicon to `/mark.svg`. The generated `site/play/` is gitignored; CI (`.github/workflows/alpha.yml`) regenerates it before every site deploy. The GitHub Pages copy keeps its own canonical untouched.

---

## 4. Cloudflare Access

### Create the application

1. Cloudflare dashboard → Zero Trust → Access → Applications → Add an application → Self-hosted.
2. Name: `Project Breakout — Private Alpha`.
3. Session duration: `1 week`.
4. Application domain: `alpha.playprojectbreakout.com` (all paths).
5. Identity: One-time PIN.
6. Policy: `Allow`; Include → Emails → the tester list and the build team.
7. Save and test with a non-admin email.

### Tester lifecycle

- Add testers in batches; email them only after the Access list is saved.
- Ask testers to use the same email they applied with.
- At close, remove the application or replace the allow policy with a deny policy.
- Export the Access audit log if you need attendance evidence.

### Fallback

If Access cannot be configured before the start date, use a client-side invite code plus an unguessable path. This is **friction, not security**; the build is still downloadable by anyone who obtains the URL. Use it only to unblock a dry run, never for a public link.

---

## 5. D1 database

### Create

```sh
npx wrangler d1 create breakout-alpha
# database_id 296d0e37-ce0a-46a9-a40d-4b295c56a228 is already wired into wrangler.toml / wrangler.site.toml
npx wrangler d1 execute breakout-alpha --remote --file=alpha/schema.sql
```

### Bind

In each Pages project: Settings → Functions → D1 database bindings → Variable name `DB` → database `breakout-alpha`. Bind both production and preview if previews are used.

### Secrets

```sh
npx wrangler pages secret put ALPHA_SALT --project-name breakout-alpha
```

`ALPHA_SALT` is used to hash the Access email into `tester_hash`. Never commit it. Rotate only if the hash mapping must be reset.

### Local development

```sh
npm run build:alpha
npx wrangler pages dev dist-alpha --d1 DB=breakout-alpha
```

Or use `npx wrangler pages dev` with a local D1 binding in `wrangler.toml`. The game's telemetry endpoint is same-origin `/api/events`, so the local Pages dev server exercises the full path.

### Export and delete

```sh
npx wrangler d1 export breakout-alpha --remote --output=alpha-export-$(date +%F).sql
npx wrangler d1 execute breakout-alpha --remote --command="DELETE FROM events WHERE ts < strftime('%s','now','-90 days')*1000"
```

Export before deleting. Keep exports in a private location, not the public repo.

---

## 6. Functions API

| Route | Method | Purpose | Auth |
| --- | --- | --- | --- |
| `/api/health` | GET | Liveness + build | Public (no data) |
| `/api/apply` | POST | Application form | Public + honeypot |
| `/api/events` | POST | Batched telemetry | Access host + consent |
| `/api/feedback` | POST | In-game feedback | Access host + consent |

### Validation rules

- JSON only; body ≤ 32 KB.
- Events batch ≤ 50; event name must be in the allowlist.
- Strings truncated; props JSON ≤ 4 KB per event.
- Feedback message ≤ 4,000 chars; contact ≤ 200 chars.
- Application fields required and length-limited; honeypot must be empty.
- No IP stored. Country comes from `request.cf.country`.
- `tester_hash` is SHA-256(`ALPHA_SALT` + `:` + lowercased Access email). If the header is absent, it is null.
- `cohort` comes from the client's `?cohort=`/`?ref=` value, sanitised to `[a-z0-9_-]{1,32}`.

### CORS

The private alpha is same-origin, so CORS is not required. If the game is temporarily served from GitHub Pages, set `ALPHA_ALLOWED_ORIGIN` to that origin and add the CORS headers in `functions/_lib.ts`. Do not use `*` with credentials.

---

## 7. Build modes

| Command | Output | Telemetry | Use |
| --- | --- | --- | --- |
| `npm run dev` | dev server | off | Normal development |
| `npm run build` | `dist/` | off | Public GitHub Pages |
| `npm run dev:alpha` | dev server | on (local endpoint) | Alpha development |
| `npm run build:alpha` | `dist-alpha/` | on | Private alpha Pages deploy |

`.env.alpha` (committed, no secrets):

```
VITE_ALPHA=1
VITE_ALPHA_ENDPOINT=/api/events
VITE_APP_VERSION=0.3.0-private-alpha.1
VITE_BUILD_ID=dev
```

CI overrides `VITE_BUILD_ID` with the commit SHA. The public build never sets `VITE_ALPHA`, so consent, feedback, telemetry and the alpha panel are absent.

### Verification before every alpha deploy

```sh
npm run typecheck
npm test
npm run build
npm run build:alpha
node tests/browser.mjs
node tests/alpha.mjs
node tests/site.mjs
```

Then:

- Open the alpha build locally with `npx wrangler pages dev dist-alpha --d1 DB=breakout-alpha`.
- Confirm the consent modal appears once.
- Confirm events arrive in D1.
- Confirm `/api/health` returns 200.
- Confirm Access redirects an unauthenticated browser.
- Confirm the previous deployment is still available for rollback.

---

## 8. Security headers and caching

`site/_headers` and `public/_headers` set the baseline:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `X-Frame-Options: DENY`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Cross-Origin-Opener-Policy: same-origin`
- `Cache-Control` for the single HTML: `public, max-age=300, must-revalidate` (the file is large; avoid stale builds for too long).

The game uses inline scripts/styles, so a strict CSP would need hashes. Add CSP after the alpha if time allows; do not block the test on it. Access is the primary control.

### Rate limiting

Add a Cloudflare WAF rate-limit rule for `/api/*`: 120 requests per minute per IP, block for 60 seconds. The client batches events, so legitimate traffic is far below this. This is a safety net, not a substitute for validation.

---

## 9. Monitoring

- **Uptime:** UptimeRobot or Cloudflare Health Checks on `https://playprojectbreakout.com/` and `https://alpha.playprojectbreakout.com/` (expect a 302 to Access when signed out).
- **Errors:** Cloudflare Pages logs + `client_error` events.
- **Traffic:** Cloudflare Web Analytics (cookie-less).
- **Funnel:** `alpha/queries.sql` against D1.
- **Daily check:** health, new errors, new feedback, funnel counts, Discord.
- **Alert threshold:** any P0, error rate > 2% of sessions, or health failure.

---

## 10. Rollback

1. Cloudflare Pages → project → Deployments.
2. Select the last known-good production deployment.
3. Rollback to it.
4. Post the build ID and reason in Discord.
5. If the issue is DNS/Access, fix the Cloudflare configuration; the previous deployment remains live.
6. If the issue is data, stop writes, export, and follow the privacy process.

Keep at least the last three deployments. Tag every alpha build in Git.

---

## 11. GitHub Actions (optional)

If Cloudflare Git integration is not used, add a manual workflow:

```yaml
name: Deploy private alpha
on:
  workflow_dispatch:
  push:
    tags: ['private-alpha-*']
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run typecheck
      - run: npm test
      - run: npm run build:alpha
        env:
          VITE_BUILD_ID: ${{ github.sha }}
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy dist-alpha --project-name breakout-alpha
```

The checked-in workflow is `.github/workflows/alpha.yml`; it also deploys `site/` with `--config wrangler.site.toml`.

Add the same job for `site` with `pages deploy site --project-name breakout-site`. Store the token as a GitHub secret with the narrowest Pages permission. Do not put the token in the repo.

---

## 12. Pre-launch checklist

- [ ] Domain resolves; HTTPS valid on apex, www and alpha.
- [ ] `www` redirects to apex.
- [ ] Landing page loads without external requests.
- [ ] Application form writes to D1 and shows success.
- [ ] Access policy allows a test account and blocks a non-listed account.
- [ ] Alpha build shows the consent panel once.
- [ ] Declining telemetry sends no events.
- [ ] Allowing telemetry sends `session_start`, `match_start`, `point_end`, `match_end`.
- [ ] Feedback form writes to D1 and shows success.
- [ ] Error boundary catches a forced error and copies diagnostics.
- [ ] `/api/health` returns 200 with build ID.
- [ ] D1 export works.
- [ ] Previous deployment available for rollback.
- [ ] Uptime monitor active.
- [ ] Privacy, terms and tester agreement linked and accurate.
- [ ] Contact email monitored.
- [ ] Known-issues page pinned.
