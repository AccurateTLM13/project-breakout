# Deployment map — read this before touching hosting, branches, or build flags

**Audience:** humans and coding agents. This is the single map of what code runs on which URL,
how each surface is built and deployed, and the rules that keep the public game, the landing
site, and the private alpha from crossing into each other.

Verified against the live system on 2026-12-16 (`alpha/development` @ `7a674ed`,
`main` @ `e89fbca` — the stable/experimental split in §6 was implemented that day).
The modular delivery split (web vs standalone, lazy loading, cache headers, budgets, pulse) landed
on `feat/arch-delivery` on 2026-12-18 and is **not yet deployed**; re-verify the live headers after
the next authorized deploy and fix this doc if anything differs.
If reality and this doc disagree, trust `curl` and
`wrangler pages project list` / `deployment list`, then fix this doc.

---

## 1. Surface map (TL;DR)

| URL | What it is | Cloudflare project | Source of truth | Build | Deploy trigger |
| --- | --- | --- | --- | --- | --- |
| `https://playprojectbreakout.com/` | Landing page, legal pages, apply form | `breakout-site` | `site/` (hand-written html/css/js) | none | Manual wrangler, or `alpha.yml` dispatch `target=site/both` |
| `https://playprojectbreakout.com/play/` | **Public game** (branded) | `breakout-site` (same project, subpath) | `src/**` public mode, generated into `site/play/` (HTML shell + hashed `assets/` + `version.json`) | `npm run build:site-play` (web modular build) | Same site deploy as above |
| `https://alpha.playprojectbreakout.com/` | **Private alpha game** (experimental, gated) | `breakout-alpha` | `src/**` alpha mode + `src/alpha/**` + `alpha/capture.html` | `npm run build:alpha` (modular) | Manual wrangler, or `alpha.yml` dispatch `target=alpha/both` |
| `https://accuratetlm13.github.io/project-breakout/` | Public game mirror | GitHub Pages | `src/**` public mode (mirror flavour) | `npm run build:mirror` (CI uploads `dist-web/`) | **Auto on push to `main` only** (`pages.yml`) — i.e. on promotion merges |
| `…/api/*` on either CF host | Functions API + D1 | both projects, same bundle | `functions/` | bundled at deploy | Deploys with either project (see §5) |

`www.playprojectbreakout.com` has **no** Pages custom domain; a zone Redirect Rule 301s it to the
apex (path preserved). That is intentional — don’t re-add it as a Pages domain.

### The one-sentence version

One codebase (`src/`) builds two game flavours (**public** vs **alpha**, switched by the
`VITE_ALPHA` build-time flag); the public flavour is generated into the landing site at `/play/`
and auto-deployed (mirror build) to GitHub Pages, the alpha flavour deploys separately behind
Cloudflare Access, and both CF projects share one Functions bundle + one D1 database
differentiated by env vars. Game code has two delivery shapes from the same source: the
**modular web** build (tiny HTML shell + content-hashed files, used by `/play/`, alpha and mirror)
and the self-contained **standalone** single file (`npm run build`, used for offline file://,
Electron and the offline test harnesses).

---

## 2. Code map — what lives where

| Path | Runs on | Notes |
| --- | --- | --- |
| `site/index.html`, `site/styles.css`, `site/app.js`, `site/privacy.html`, `site/terms.html`, `site/tester-agreement.html`, `site/assets/**` | Apex landing | Hand-written, no framework. Edit freely; deploy = site deploy. |
| `site/play/` (`index.html`, `assets/**`, `version.json`) | `/play/` | **GENERATED — never edit.** Produced by `tools/site-play.mjs` from `dist-web/` (web build) with branded canonical/OG + root favicon. Copies content-hashed assets and `version.json`, replaces the whole directory each run. Regenerate via `npm run build:site-play`. Gitignored. |
| `site/_headers` | Apex (+`/play/`) | Security/cache headers. Matched on request path only: `/`, `/index.html`, `/play/`, `/play/index.html` revalidate with `max-age=0, must-revalidate`; `/assets/*` and `/play/assets/*` are `max-age=31536000, immutable`. Do not reintroduce `max-age=300` for HTML. |
| `src/**` (except `src/alpha/`) | **All game surfaces** | Shared game code. Any change here affects public + alpha + GH mirror on their next builds. Treat as promotion-risky (see §6). |
| `src/art/*.webp` | All game builds | Delivery encodes generated from the source `*.jpg` beside them (`npm run assets:webp`). Web builds emit hashed files under `assets/`; standalone inlines them. |
| `src/arena/lazy.ts`, `src/pulse.ts` | Web (inert/off on standalone, alpha, mirror) | On-demand `Arena`/`Replay`/`KitPreview` loading, one-shot stale-chunk reload recovery; aggregate public visit/match pulse beacon. |
| `src/alpha/**` (`telemetry.ts`, `AlphaBriefing.tsx`, `FeedbackPanel.tsx`) | Alpha only in effect | Compiled into both builds but inert unless `alphaEnabled()` (`VITE_ALPHA=1`): consent prompt, telemetry, feedback POST, footer feedback button, telemetry settings toggle. Alpha-only UI must go through this gate. |
| `src/ui/ErrorBoundary.tsx` | Both | Harmless in public (shows recovery screen; telemetry call is a no-op without consent/alpha). |
| `alpha/capture.html` | Alpha host root only | Spectate recording harness. Copied to `dist-alpha/capture.html` by `tools/alpha-capture.mjs` (`build:alpha`). **Must never ship in public builds** (`tests/site.mjs` fails if `site/play/capture.html` exists). |
| `alpha/schema.sql`, `alpha/queries.sql` | D1 (not served) | Apply schema via wrangler (see §5). Not deployed as a page. |
| `public/` (`mark.svg`, `og.jpg`, `_headers`) | Copied into every Vite build root | Root `_headers` carries the alpha host’s `X-Robots-Tag: noindex` + security headers, and the same HTML-revalidate / hashed-asset-immutable split for `/` and `/version.json`. Do not put capture or dev tools here. |
| `functions/**` | Both CF projects | Same bundle everywhere; behaviour split by env vars (§5). `/api/health` (build redacted w/o JWT), `/api/apply` (public form), `/api/pulse` (public aggregate counters), `/api/events` + `/api/feedback` (alpha only), `/api/[[path]]` catch-all JSON 404. |
| `wrangler.toml` | `breakout-alpha` project | **Alpha config. The default file.** Contains `ALPHA_ALLOW_EVENTS_FEEDBACK=1`. |
| `wrangler.site.toml` | `breakout-site` project | Site config. Must **never** gain `ALPHA_ALLOW_EVENTS_FEEDBACK`. |
| `.env.alpha` | Alpha build only | Build-time `VITE_*` (telemetry endpoints, version). No secrets — safe to commit. |
| `.env.mirror` | Mirror build only | `VITE_PULSE=0`: GitHub Pages has no Functions API, so the mirror skips the public pulse beacon. |
| `tools/site-play.mjs` | `/play` generation | Rewrites canonical/OG/favicon in the web build for the branded domain and copies `assets/` + `version.json`. Fails if the HTML shell exceeds 32 KiB or inlines raster art. |
| `tools/alpha-capture.mjs` | Alpha build | Copies `alpha/capture.html` → `dist-alpha/`. Fails the build if sources are missing. |
| `tools/measure.mjs`, `tools/budget.mjs` | Delivery checks | Local Pages-like server + Playwright wire-byte/recovery measurement; budget/static invariants gate. Evidence in `reports/perf/`. |
| `tools/assets-webp.mjs` | Art pipeline | Reproducible JPEG → WebP encoder (Chromium canvas, q82) writing beside sources; keeps JPEGs. |
| `.github/workflows/pages.yml` | GH Pages mirror | Triggers on **push to `main`** only (promotion merges). Builds `dist-web/` with `build:mirror` and uploads it. Pushes to `alpha/development` deploy nothing public. |
| `.github/workflows/delivery.yml` | Delivery checks | Pull request + manual. Runs typecheck, functions tests and `test:delivery` (builds, measure, budget, recovery, site smoke). No deploy. |

Generated outputs — **never edit, never commit**: `dist/`, `dist-web/`, `dist-alpha/`, `site/play/`,
`reports/site/`, `out/`. They are gitignored and regenerated by the commands in §4.
`reports/perf/baseline.json` and `reports/perf/current.json` are tracked evidence for the budget
gate; rerunning `npm run measure` refreshes `current.json`.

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
equivalents are in `.github/workflows/alpha.yml`. Do not deploy from a feature worktree such as
`feat/arch-delivery`; those branches deploy nothing until merged/promoted with authorization.

### A. Landing page only (apex copy, styles, legal, apply form)

```powershell
# 1. Edit site/… (never site/play/)
# 2. Refresh the /play copy so this deploy does not regress it (web build + copy):
npm run build:site-play
npm run test:site
npm run test:recovery
# 3. Deploy the site project (config-swap trick, see warning below)
Copy-Item wrangler.site.toml wrangler.toml -Force
npx wrangler pages deploy site --project-name breakout-site --branch main
git checkout -- wrangler.toml
```

### B. Public game update (`/play/`)

```powershell
# Shared src/** changes also hit the GH mirror on push — intended when promoting.
npm run test:delivery        # standalone+web builds, measure, budget, recovery, site smoke
node tests/browser.mjs       # optional standalone smoke test (uses dist/index.html)
# deploy site project (config-swap as in A)
```

`npm run test:delivery` runs `npm run build` (standalone, for the budget’s single-file check),
`npm run build:site-play`, `npm run measure` (refreshes `reports/perf/current.json`),
`npm run test:budget`, `npm run test:recovery` and `npm run test:site`. After any change that
affects the `/play/` shell or cache rules, confirm the headers in §7 before deploying.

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
(idempotent `CREATE TABLE IF NOT EXISTS`; includes the `pulse` table for `/api/pulse`).
Apply the schema on the alpha project before relying on `/api/pulse`; the handler degrades to
`202 {"ok":true,"stored":false}` if the table is missing, so a deploy alone never breaks the game.
Export before any data purge:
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
Web builds additionally emit content-hashed filenames under `assets/` and a `version.json`
(`build`: 12-hex content id, `files`: count). Treat HTML + `version.json` as revalidated on every
load; never cache them `immutable`. Old snapshots remain valid rollback targets only while their
Pages deployment (and its hashed assets) exists — that is why rollback keeps one old snapshot.

---

## 5. Runtime configuration (the split that makes one bundle safe)

Build-time (`VITE_*`, baked in at build, `.env.alpha` only): `VITE_ALPHA` (surface switch),
`VITE_ALPHA_ENDPOINT`, `VITE_ALPHA_FEEDBACK`, `VITE_APP_VERSION`, `VITE_BUILD_ID`.
Public builds have none of these → telemetry/feedback code paths are inert.
`.env.mirror` sets `VITE_PULSE=0` for the GitHub Pages mirror; the public pulse beacon is also
off for alpha builds, `file:` and Do Not Track. Only the branded `/play/` deploy sends it.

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
`applications` (public site), `/api/pulse` upserts identifier-free daily counters into `pulse`
(`day, kind, bucket, count`; `kind` ∈ `visit/match_start/match_end`, `bucket` 0 first visit /
1 returning / 2 bot-like), and `/api/events` + `/api/feedback` write on the alpha host only.
The pulse endpoint is POST-only JSON, accepts no free text, and stores no IP, cookie or id;
`alpha/queries.sql` contains the aggregate roll-ups.

---

## 6. Strategy for “experimental alpha vs stable public” — implemented

**Implemented 2026-12-16** (verified live: push to `alpha/development` ⇒ no public run;
push to `main` ⇒ mirror run `49722067700`). The habit that remains:

1. ~~Flip `pages.yml` to deploy the public mirror **from `main` only**~~ done — merged
   `codex/visual-field` (its `9d46f16` one-line trigger flip) into `alpha/development`.
2. `alpha/development` = experimental. Deploy it to `alpha.` only (recipe C / `alpha.yml` target=alpha).
   Pushes to it touch no public surface.
3. **Promotion:** merge `alpha/development` → `main` deliberately (first promotion `e89fbca`) →
   GH mirror auto-deploys; regenerate `/play` from the promoted code and deploy the site (recipe B).
   Landing changes ride the same merge (edit `site/` on `alpha/development`, promote with the release,
   or cherry-pick copy-only commits straight to `main`).
4. Still gate alpha-only behaviour behind `alphaEnabled()` (put it in `src/alpha/` or flag-check
   it) so an accidental early promotion cannot change public behaviour. Shared-core changes are
   promotions by definition — make them on purpose.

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
npm run test:functions    # health redaction, route gating, catch-all, pulse validation/upsert
npm run test:delivery     # build (standalone+web), measure, budget, recovery/rollback, site
npm run test:alpha        # consent gating + telemetry + feedback (needs build:alpha)
```

Live probes (unauthenticated):

| Probe | Expected |
| --- | --- |
| `GET https://playprojectbreakout.com/` | 200 landing |
| `GET https://playprojectbreakout.com/play/` | 200 game shell; `cache-control: public, max-age=0, must-revalidate`; shell is a few KiB, not a multi-MB HTML |
| `GET https://playprojectbreakout.com/play/assets/<hashed>.js` | 200 `cache-control: public, max-age=31536000, immutable` (edge `cf-cache-status: HIT` once cached; verify post-deploy) |
| `GET https://playprojectbreakout.com/play/version.json` | 200 revalidating, `build` + `files` |
| `GET https://playprojectbreakout.com/play/capture.html` | harness **absent** (landing fallback HTML, no `__captureResult`) |
| `GET https://playprojectbreakout.com/api/health` | 200, `"build":"redacted"` |
| `GET https://playprojectbreakout.com/api/doesnotexist` | 404 JSON |
| `POST https://playprojectbreakout.com/api/events` | 403 `disabled` |
| `POST https://playprojectbreakout.com/api/pulse` `{"kind":"visit"}` | 202 `{"ok":true,...}`; D1 `pulse` totals increase by 1 (stored:false until schema applied) |
| `GET https://alpha.playprojectbreakout.com/` and `/capture.html` | 302 → Access login |
| `GET https://accuratetlm13.github.io/project-breakout/` | 200 mirror (modular build; no `/api/pulse` request) |
| `GET https://accuratetlm13.github.io/project-breakout/capture.html` | 404 |

Authenticated alpha check (allow-listed browser only): game loads, consent briefing appears once,
feedback submits, capture harness records a spectate clip.

---

## 8. Never-list

- Never edit generated outputs (`dist/`, `dist-web/`, `dist-alpha/`, `site/play/`) — regenerate them. Never commit `dist/`, `dist-web/`, `dist-alpha/` or `site/play/`.
- Never deploy without explicit authorization. Pushing to `main` triggers the GH Pages mirror; feature branches deploy nothing.
- Never let `/play/index.html` or `/play/version.json` be cached `immutable` (or the old `max-age=300`); only hashed `/assets/*` and `/play/assets/*` are immutable. Never let `/play/` regress to a single multi-MB HTML shell.
- Never send the pulse beacon from the mirror build or alpha host, and never add identifiers (IP, cookie, device/player id, free text) to `/api/pulse` or the `pulse` table.
- Never commit secrets (`.dev.vars`, `ALPHA_SALT`, tokens). `.env.alpha` contains no secrets by design.
- Never set `ALPHA_ALLOW_EVENTS_FEEDBACK` on `breakout-site`; never unset `ALPHA_REQUIRE_ACCESS` on `breakout-alpha`.
- Never deploy a preview (`--branch` ≠ production branch) or leave stale Pages deployments undeleted.
- Never copy a built `index.html` between surfaces raw — canonical/OG/favicon differ per surface and are handled by source (`index.html` = GH mirror) and generators (`tools/site-play.mjs` = `/play`).
- Never deploy from another worktree/branch than §3 allows, and never reset/clean worktrees you don’t own.
- Never make uncommitted `wrangler.toml` edits right before a site config-swap deploy (see trap in §4E).
- Never merge `alpha/development` → `main` casually: that merge **is** the public release (mirror auto-deploys; `/play` follows at the next site deploy). Read §6 first.

## 9. Related docs in-repo

`README.md` (project map) · `docs/ARCHITECTURE.md` (engine boundaries + delivery/caching) ·
`docs/MULTIPLAYER.md` (deterministic-sim seam) · `docs/DEVELOPMENT.md` (build/test commands) ·
`docs/LIMITATIONS.md` (known limits). Historical alpha ops docs were removed from the repo in
the 2026-12 cleanup; their content remains in git history.
