# Deployment map — read this before touching hosting, branches, or build flags

**Audience:** humans and coding agents. This is the single map of what code runs on which URL,
how each surface is built and deployed, and the rules that keep the public game, the landing
site, and the private alpha from crossing into each other.

Verified against the live system on 2026-12-16 (`alpha/development` @ `7a674ed`,
`main` @ `e89fbca` — the stable/experimental split in §6 was implemented that day).
If reality and this doc disagree, trust `curl` and
`wrangler pages project list` / `deployment list`, then fix this doc.

---

## 1. Surface map (TL;DR)

| URL | What it is | Cloudflare project | Source of truth | Build | Deploy trigger |
| --- | --- | --- | --- | --- | --- |
| `https://playprojectbreakout.com/` | Landing page, legal pages, apply form | `breakout-site` | `site/` (hand-written html/css/js) | none | Manual wrangler, or `alpha.yml` dispatch `target=site/both` |
| `https://playprojectbreakout.com/play/` | **Public game** (branded) | `breakout-site` (same project, subpath) | `src/**` public mode, generated into `site/play/index.html` | `npm run build:site-play` | Same site deploy as above |
| `https://alpha.playprojectbreakout.com/` | **Private alpha game** (experimental, gated) | `breakout-alpha` | `src/**` alpha mode + `src/alpha/**` + `alpha/capture.html` | `npm run build:alpha` | Manual wrangler, or `alpha.yml` dispatch `target=alpha/both` |
| `https://accuratetlm13.github.io/project-breakout/` | Public game mirror | GitHub Pages | `src/**` public mode | `npm run build` (in CI) | **Auto on push to `main` only** (`pages.yml`) — i.e. on promotion merges |
| `…/api/*` on either CF host | Functions API + D1 | both projects, same bundle | `functions/` | bundled at deploy | Deploys with either project (see §5) |

`www.playprojectbreakout.com` has **no** Pages custom domain; a zone Redirect Rule 301s it to the
apex (path preserved). That is intentional — don’t re-add it as a Pages domain.

### The one-sentence version

One codebase (`src/`) builds two game flavours (**public** vs **alpha**, switched by the
`VITE_ALPHA` build-time flag); the public flavour is generated into the landing site at `/play/`
and auto-deployed to GitHub Pages, the alpha flavour deploys separately behind Cloudflare Access,
and both CF projects share one Functions bundle + one D1 database differentiated by env vars.

---

## 2. Code map — what lives where

| Path | Runs on | Notes |
| --- | --- | --- |
| `site/index.html`, `site/styles.css`, `site/app.js`, `site/privacy.html`, `site/terms.html`, `site/tester-agreement.html`, `site/assets/**` | Apex landing | Hand-written, no framework. Edit freely; deploy = site deploy. |
| `site/play/index.html` | `/play/` | **GENERATED — never edit.** Produced by `tools/site-play.mjs` from `dist/index.html` (public build) with branded canonical/OG + root favicon. Regenerate via `npm run build:site-play`. Gitignored. |
| `site/_headers`, `site/robots.txt`, `site/sitemap.xml` | Apex (+`/play/`) | Security/cache headers. `/play/index.html` must stay `max-age=300` (see file). |
| `src/**` (except `src/alpha/`) | **All game surfaces** | Shared game code. Any change here affects public + alpha + GH mirror on their next builds. Treat as promotion-risky (see §6). |
| `src/alpha/**` (`telemetry.ts`, `AlphaBriefing.tsx`, `FeedbackPanel.tsx`) | Alpha only in effect | Compiled into both builds but inert unless `alphaEnabled()` (`VITE_ALPHA=1`): consent prompt, telemetry, feedback POST, footer feedback button, telemetry settings toggle. Alpha-only UI must go through this gate. |
| `src/ui/ErrorBoundary.tsx` | Both | Harmless in public (shows recovery screen; telemetry call is a no-op without consent/alpha). |
| `alpha/capture.html` | Alpha host root only | Spectate recording harness. Copied to `dist-alpha/capture.html` by `tools/alpha-capture.mjs` (`build:alpha`). **Must never ship in public builds** (`tests/site.mjs` fails if `site/play/capture.html` exists). |
| `alpha/schema.sql`, `alpha/queries.sql` | D1 (not served) | Apply schema via wrangler (see §5). Not deployed as a page. |
| `public/` (`mark.svg`, `og.jpg`, `_headers`) | Copied into every Vite build root | `_headers` carries the alpha host’s `X-Robots-Tag: noindex` + security headers. Do not put capture or dev tools here. |
| `functions/**` | Both CF projects | Same bundle everywhere; behaviour split by env vars (§5). `/api/health` (build redacted w/o JWT), `/api/apply` (public form), `/api/events` + `/api/feedback` (alpha only), `/api/[[path]]` catch-all JSON 404. |
| `wrangler.toml` | `breakout-alpha` project | **Alpha config. The default file.** Contains `ALPHA_ALLOW_EVENTS_FEEDBACK=1`. |
| `wrangler.site.toml` | `breakout-site` project | Site config. Must **never** gain `ALPHA_ALLOW_EVENTS_FEEDBACK`. |
| `.env.alpha` | Alpha build only | Build-time `VITE_*` (telemetry endpoints, version). No secrets — safe to commit. |
| `tools/site-play.mjs` | `/play` generation | Rewrites canonical/OG/favicon in the public build for the branded domain. |
| `tools/alpha-capture.mjs` | Alpha build | Copies `alpha/capture.html` → `dist-alpha/`. Fails the build if sources are missing. |
| `.github/workflows/pages.yml` | GH Pages mirror | Triggers on **push to `main`** only (promotion merges). Pushes to `alpha/development` deploy nothing public. |
| `.github/workflows/alpha.yml` | CF deploys (manual) | `workflow_dispatch` only. Needs `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` repo secrets. Regenerates `/play` before site deploys; does the wrangler config swap. |

Generated outputs — **never edit, never commit**: `dist/`, `dist-alpha/`, `site/play/`,
`reports/site/`, `out/`. They are gitignored and regenerated by the commands in §4.

---

## 3. Branches and worktrees

### Branches that matter

| Branch | Role |
| --- | --- |
| `alpha/development` | **Experimental / integration.** Everything lands here first. Pushes deploy **nothing public**; deploy to the alpha subdomain explicitly (recipe C). |
| `main` (`origin/main`) | **Stable public.** Promotion merges from `alpha/development` land here; pushes auto-deploy the GH Pages mirror. `/play` is regenerated from `main`-equivalent code at site-deploy time. First promotion: `e89fbca` (2026-12-16). |
| `codex/*`, `feat/*`, `chore/*` | Feature/art worktrees (marker art, visual field, lockstep seam…). Merge into `alpha/development` via PR. Never deploy from these directly. |

### Worktrees on this machine (verified 2026-12-16)

| Path | Branch | State |
| --- | --- | --- |
| `D:\AI\ArenaAI\worktrees\project-breakout-alpha` | `alpha/development` | **The deploy worktree.** Clean, in sync. All landing/public/alpha deploys happen from here. |
| `D:\AI\ArenaAI\competitive-paintball-game-development` | `codex/marker-feedback` | Dirty (29 files) — active marker-feedback work. Do not deploy from it. |
| `D:\AI\ArenaAI\pb-visual-system` | `codex/visual-field` | Clean, synced. Contains a proposal to deploy public only from `main` (`9d46f16`). |
| `D:\AI\ArenaAI\worktrees\pb-wng-sculpt` | `codex/wng-sculpt` | **Active WNG worktree** (kept; the stale `pb-wng-speed5` worktree was removed 2026-12-16 — its branch ref and origin tip remain, nothing was lost). Dirty fidelity-loop work on `WngSpeed5.ts` + new sculpt tools, no upstream. |
| ~~`pb-wng-refined`~~ | `codex/wng-speed5-refined` | **Removed 2026-12-16** (worktree + branch): clean duplicate of sculpt’s HEAD `420596b`, zero unique commits. |

Rules: deploy only from `project-breakout-alpha` on `alpha/development` until the §6 strategy is
adopted. Before deploying, `git status` in that worktree must be clean (or the dirt is exactly the
change you intend to ship). Other agents may be working in the other worktrees concurrently —
never `git checkout`/`reset`/`clean` in a worktree you don’t own.

---

## 4. Deploy recipes

All recipes assume: worktree `project-breakout-alpha`, branch `alpha/development`, clean tree,
`npm ci` done, Wrangler logged in (`npx wrangler whoami`). PowerShell (Windows) shown; CI
equivalents are in `.github/workflows/alpha.yml`.

### A. Landing page only (apex copy, styles, legal, apply form)

```powershell
# 1. Edit site/… (never site/play/)
# 2. Refresh the /play copy so this deploy does not regress it:
npm run build:site-play
npm run test:site
# 3. Deploy the site project (config-swap trick, see warning below)
Copy-Item wrangler.site.toml wrangler.toml -Force
npx wrangler pages deploy site --project-name breakout-site --branch main
git checkout -- wrangler.toml
```

### B. Public game update (`/play/`)

```powershell
# Shared src/** changes also hit the GH mirror on push — intended when promoting.
npm run build:site-play      # rebuilds public dist + regenerates site/play/
node tests/browser.mjs       # optional full public-build smoke test
npm run test:site
# deploy site project (config-swap as in A)
```

### C. Private alpha update (experimental, `alpha.` only)

```powershell
npm run build:alpha          # vite --mode alpha + copies alpha/capture.html in
npm run test:alpha
npx wrangler pages deploy dist-alpha --project-name breakout-alpha --branch main
# verify: alpha URL -> 302 Access login; /capture.html -> 302 Access login
```

### D. Functions or env change

Functions ship with **both** projects, and each project has its own wrangler vars. A functions
change is not done until **both** projects are redeployed (recipes A/B for site, C for alpha).
Schema changes: `npx wrangler d1 execute breakout-alpha --remote --file=alpha/schema.sql`
(idempotent `CREATE TABLE IF NOT EXISTS`). Export before any data purge:
`npx wrangler d1 export breakout-alpha --remote --output=alpha-export-YYYY-MM-DD.sql` (gitignored).

### E. Rollback

- **CF project:** Pages deployments are immutable snapshots with permanent unique URLs. Rollback =
  redeploy the previous commit (recipes above), or dashboard → Deployments → Rollback. After any
  rollback/deploys, **delete stale snapshots** (keep current + at most one rollback):
  `npx wrangler pages deployment delete <uuid> --project-name <project> --force`.
- **GH Pages mirror:** re-run a previous successful `pages.yml` run, or push a revert.
- **Never deploy previews:** never `pages deploy --branch <anything-but-main>`. Preview deployments
  create permanent public URLs. If one is accidentally created, delete it immediately.

> ⚠️ **Wrangler config-swap trap (burned us once):** Pages rejects `--config <path>`, so site
> deploys copy `wrangler.site.toml` over `wrangler.toml` and restore with `git checkout -- wrangler.toml`.
> That restore **discards uncommitted wrangler edits**. Commit wrangler changes *before* any site
> deploy swap. (This is how `ALPHA_ALLOW_EVENTS_FEEDBACK` briefly vanished from the repo file while
> still being live — fixed with this doc.)

### Versioning per release
Bump together: `ALPHA_BUILD` in **both** wrangler files, `VITE_APP_VERSION` in `.env.alpha`.
Tag alpha releases (`private-alpha-N`). CI sets `VITE_BUILD_ID` from the commit SHA.

---

## 5. Runtime configuration (the split that makes one bundle safe)

Build-time (`VITE_*`, baked in at build, `.env.alpha` only): `VITE_ALPHA` (surface switch),
`VITE_ALPHA_ENDPOINT`, `VITE_ALPHA_FEEDBACK`, `VITE_APP_VERSION`, `VITE_BUILD_ID`.
Public builds have none of these → telemetry/feedback code paths are inert.

Runtime (`ALPHA_*`, per CF project, in wrangler `[vars]` + dashboard secrets):

| Var | `breakout-alpha` | `breakout-site` | Effect |
| --- | --- | --- | --- |
| `ALPHA_REQUIRE_ACCESS` | `1` | `1` | Events/feedback reject requests without an Access JWT. |
| `ALPHA_ALLOW_EVENTS_FEEDBACK` | `1` | *(absent)* | Absent ⇒ handlers return `403 disabled` before anything else. **Never set this on the site project.** |
| `ALPHA_SALT` (secret) | set (prod+preview) | — | Hashes Access email → `tester_hash`. Dashboard secret only; never commit. |
| `ALPHA_BUILD` | version string | version string | Shown by `/api/health` only to JWT-authed callers (else `redacted`). |
| `ALPHA_HEALTH_BUILD_PUBLIC` | unset | unset | Set `1` only if a public health check must show the build. |
| `ALPHA_ALLOWED_ORIGIN` | unset | unset | CORS override for cross-origin API calls (normally same-origin; leave unset). |

Access: Zero Trust app **“Breakout Alpha”** (one-time PIN, email allow-list) covers
`alpha.playprojectbreakout.com`, `breakout-alpha.pages.dev`, and preview/unique deployment
hostnames. Any new alpha hostname **must** be added to that app before it serves traffic,
or it bypasses the gate. Verify with an unauthenticated `curl -I` → expect `302` to
`*.cloudflareaccess.com`.

D1: one database `breakout-alpha`, bound as **`DB`** in both projects (production and preview
deployment configs come from the wrangler files at deploy time). `/api/apply` writes
`applications` (public site), `/api/events` + `/api/feedback` write on the alpha host only.

---

## 6. Recommended strategy for “experimental alpha vs stable public”

**Current reality (read carefully):** `pages.yml` deploys the public GH mirror on every push to
`alpha/development`. There is no separate stable branch in the deploy path yet, and `/play/` is
whatever the last manual/CI site deploy generated from `alpha/development` code. So today:

- Shared `src/**` fixes you push for the alpha **will** go public (GH mirror instantly; `/play/`
  at the next site deploy). That is fine for bug fixes, wrong for experiments.

**Target strategy (adopt when ready — one trigger flip + one promotion habit):**

1. Flip `pages.yml` to deploy the public mirror **from `main` only** (proposal already exists on
   `codex/visual-field` @ `9d46f16`; review/port it, don’t reinvent).
2. `alpha/development` = experimental. Deploy it to `alpha.` only (recipe C / `alpha.yml` target=alpha).
   Pushes to it no longer touch any public surface.
3. **Promotion:** merge `alpha/development` → `main` deliberately → GH mirror auto-deploys;
   regenerate `/play` from `main` and deploy site (recipe B). Landing changes ride the same merge
   (edit `site/` on `alpha/development`, promote with the release, or cherry-pick copy-only commits).
4. Until step 1 lands, treat every push to `alpha/development` as a public release for shared code:
   gate experiments behind `alphaEnabled()` (put them in `src/alpha/` or flag-check them), and keep
   shared-file changes promotion-safe.

Either way: alpha-only behaviour goes behind `alphaEnabled()`; shared-core changes are promotions
by definition. The capture harness and telemetry must never cross into public builds
(`tests/site.mjs` enforces the harness; keep it that way).

**Optional future decoupling:** if `/play` ever needs a release cadence fully independent of the
landing page, the clean route is a Worker in front of the apex routing `/play/*` to a dedicated
Pages project. Do not attempt path-splitting with DNS — Pages projects are hostname-scoped.

---

## 7. Verification checklist (after any deploy)

```sh
npm run typecheck
npm test                  # unit (sim/career/daily/controls…)
npm run test:functions    # health redaction, route gating, catch-all
npm run test:site         # landing + /play (needs build:site-play first)
npm run test:alpha        # consent gating + telemetry + feedback (needs build:alpha)
```

Live probes (unauthenticated):

| Probe | Expected |
| --- | --- |
| `GET https://playprojectbreakout.com/` | 200 landing |
| `GET https://playprojectbreakout.com/play/` | 200 public game |
| `GET https://playprojectbreakout.com/play/capture.html` | harness **absent** (landing fallback HTML, no `__captureResult`) |
| `GET https://playprojectbreakout.com/api/health` | 200, `"build":"redacted"` |
| `GET https://playprojectbreakout.com/api/doesnotexist` | 404 JSON |
| `POST https://playprojectbreakout.com/api/events` | 403 `disabled` |
| `GET https://alpha.playprojectbreakout.com/` and `/capture.html` | 302 → Access login |
| `GET https://accuratetlm13.github.io/project-breakout/` | 200 mirror |
| `GET https://accuratetlm13.github.io/project-breakout/capture.html` | 404 |

Authenticated alpha check (allow-listed browser only): game loads, consent briefing appears once,
feedback submits, capture harness records a spectate clip.

---

## 8. Never-list

- Never edit generated outputs (`dist/`, `dist-alpha/`, `site/play/index.html`) — regenerate them.
- Never commit secrets (`.dev.vars`, `ALPHA_SALT`, tokens). `.env.alpha` contains no secrets by design.
- Never set `ALPHA_ALLOW_EVENTS_FEEDBACK` on `breakout-site`; never unset `ALPHA_REQUIRE_ACCESS` on `breakout-alpha`.
- Never deploy a preview (`--branch` ≠ production branch) or leave stale Pages deployments undeleted.
- Never copy a built `index.html` between surfaces raw — canonical/OG/favicon differ per surface and are handled by source (`index.html` = GH mirror) and generators (`tools/site-play.mjs` = `/play`).
- Never deploy from another worktree/branch than §3 allows, and never reset/clean worktrees you don’t own.
- Never make uncommitted `wrangler.toml` edits right before a site config-swap deploy (see trap in §4E).
- Never merge `alpha/development` → `main` casually: that merge **is** the public release (mirror auto-deploys; `/play` follows at the next site deploy). Read §6 first.

## 9. Related docs in-repo

`README.md` (project map) · `docs/ARCHITECTURE.md` (engine boundaries) · `docs/MULTIPLAYER.md`
(deterministic-sim seam) · `docs/DEVELOPMENT.md` (build/test commands) · `docs/LIMITATIONS.md`
(known limits). Historical alpha ops docs were removed from the repo in the 2026-12 cleanup;
their content remains in git history.
