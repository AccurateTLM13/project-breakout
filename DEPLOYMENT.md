# Deployment map — read this before touching hosting, branches, or build flags

**Audience:** humans and coding agents. This is the single map of what code runs on which URL,
how each surface is built and deployed, and the rules that keep the public game, the landing
site, and the private alpha from crossing into each other.

Release baseline: `release-2026-12-22` (4d377eb). Verify the current remote SHAs, deployed versions and D1 schema before relying on historical records. Follow [AGENTS.md](AGENTS.md) in every clone.

If reality and this doc disagree, trust `curl` and
`wrangler pages project list` / `deployment list`, then fix this doc.

---

## 1. Surface map (TL;DR)

| URL | What it is | Cloudflare project | Source of truth | Build | Deploy trigger |
| --- | --- | --- | --- | --- | --- |
| `https://playprojectbreakout.com/` | Landing page, legal pages, apply form | `breakout-site` | `site/` (hand-written html/css/js) | none | Manual wrangler, or `alpha.yml` dispatch `target=site` on `main` |
| `https://playprojectbreakout.com/play/` | **Public game** (branded) | `breakout-site` (same project, subpath) | `src/**` public mode, generated into `site/play/` (HTML shell + hashed `assets/` + `version.json`) | `npm run build:site-play` (web modular build) | Same site deploy as above |
| `https://alpha.playprojectbreakout.com/` | **Private alpha game** (experimental, gated) | `breakout-alpha` | `src/**` alpha mode + `src/alpha/**` + `alpha/capture.html` | `npm run build:alpha` (modular) | Manual wrangler, or `alpha.yml` dispatch `target=alpha` on `staging` |
| `https://accuratetlm13.github.io/project-breakout/` | Public game mirror (meta `noindex, nofollow`; GitHub Pages ignores `_headers`) | GitHub Pages | `src/**` public mode (mirror flavour) | `npm run build:mirror` (CI uploads `dist-web/`) | **Auto on push to `main` only** (`pages.yml`) — i.e. on promotion merges |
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
| `site/index.html`, `site/styles.css`, `site/app.js`, `site/privacy.html`, `site/terms.html`, `site/tester-agreement.html`, `site/assets/**` | Apex landing | Hand-written, no framework. Edit normally; mutable landing files and `/assets/*` are cached for 5 minutes with revalidation (never immutable), so edits pick up within 5 minutes. |
| `site/play/` (`index.html`, `assets/**`, `version.json`) | `/play/` | **GENERATED — never edit.** Produced by `tools/site-play.mjs` from `dist-web/` (web build) with branded canonical/OG + root favicon. Copies content-hashed assets and `version.json`, replaces the whole directory each run. Regenerate via `npm run build:site-play`. Gitignored. |
| `site/_headers` | Apex (+`/play/`) | Security/cache headers, matched on request path only. HTML/`version.json` revalidate with `max-age=0, must-revalidate`; only content-hashed `/play/assets/*` is `max-age=31536000, immutable`; mutable `/assets/*`, `/styles.css`, `/app.js`, `/mark.svg`, `/robots.txt`, `/sitemap.xml` use `public, max-age=300, must-revalidate`; `/og.jpg` uses one day. Never cache hand-named landing files immutable. |
| `src/**` (except `src/alpha/`) | **All game surfaces** | Shared game code. Any change here affects public + alpha + GH mirror on their next builds. Treat as promotion-risky (see §6). |
| `src/art/*.webp` | All game builds | Delivery encodes generated from the source `*.jpg` beside them (`npm run assets:webp`). Web builds emit hashed files under `assets/`; standalone inlines them. |
| `index.html`, `src/arena/lazy.ts`, `src/pulse.ts` | Shell/App (pulse off on standalone, alpha, mirror, `file:` and DNT) | Inline shell entry watchdog (404/503/timeout, in-place Retry; partial initialization offers only explicit Reload page; `pb-build` vs `version.json` guarded reload); version-aware lazy `Arena`/`Replay`/`KitPreview` loading; aggregate competitive-only pulse with returning marker set only after `{ok:true,stored:true}` visit confirmation. |
| `src/alpha/**` (`telemetry.ts`, `AlphaBriefing.tsx`, `FeedbackPanel.tsx`) | Alpha only in effect | Compiled into both builds but inert unless `alphaEnabled()` (`VITE_ALPHA=1`): consent prompt, telemetry, feedback POST, footer feedback button, telemetry settings toggle. Alpha-only UI must go through this gate. |
| `src/ui/ErrorBoundary.tsx` | Both | Surface-aware recovery screen; alpha Discord copy appears only in alpha builds, public copy stays local reconnection guidance. Telemetry call is a no-op without consent/alpha. |
| `alpha/capture.html` | Alpha host root only | Spectate recording harness. Copied to `dist-alpha/capture.html` by `tools/alpha-capture.mjs` (`build:alpha`). **Must never ship in public builds** (`tests/site.mjs` fails if `site/play/capture.html` exists). |
| `alpha/schema.sql`, `alpha/queries.sql` | D1 (not served) | Apply schema via wrangler (see §5). Not deployed as a page. |
| `public/` (`mark.svg`, `og.jpg`, `_headers`) | Copied into every Vite build root | `_headers` carries security + `X-Robots-Tag: noindex` + HTML revalidate / hashed `assets/*` immutable for Cloudflare alpha. **GitHub Pages ignores `_headers`**, so mirror/alpha HTML also injects `<meta name="robots" content="noindex, nofollow">` and public `/play/` stays indexable. Do not put capture or dev tools here. |
| `functions/**` | Both CF projects | Same bundle everywhere; behaviour split by env vars (§5). `/api/health` (build redacted w/o JWT), `/api/apply` (public form), `/api/pulse` (public aggregate counters: exact JSON, validated kinds/keys/content type, competitive-only), `/api/events` + `/api/feedback` (alpha only), `/api/[[path]]` catch-all JSON 404. |
| `wrangler.toml` | `breakout-alpha` project | **Alpha config. The default file.** Contains `ALPHA_ALLOW_EVENTS_FEEDBACK=1`. |
| `wrangler.site.toml` | `breakout-site` project | Site config. Must **never** gain `ALPHA_ALLOW_EVENTS_FEEDBACK`. |
| `.env.alpha` | Alpha build only | Build-time `VITE_*` (telemetry endpoints, version). No secrets — safe to commit. |
| `.env.mirror` | Mirror build only | `VITE_PULSE=0`: GitHub Pages has no Functions API, so the mirror skips the public pulse beacon. |
| `.env.standalone` | Standalone build only | `VITE_PULSE=0`: analytics are disabled at build time for the offline/Electron artifact regardless of `file://` or HTTP serving. |
| `tools/site-play.mjs` | `/play` generation | Rewrites canonical/OG/favicon in the web build for the branded domain, copies `assets/` + `version.json`, and asserts shell ≤32 KiB, no inline raster, matching `pb-build` meta and no public noindex meta. |
| `tools/alpha-capture.mjs` | Alpha build | Copies `alpha/capture.html` → `dist-alpha/`. Fails the build if sources are missing. |
| `tools/measure.mjs`, `tools/budget.mjs`, `tests/budget-regressions.mjs` | Delivery checks | Local Pages-like wire measurement with cumulative totals; absolute ceilings, tight build-to-build regression budgets vs `reference.json`, legacy floors, cache/hash/standalone invariants and adversarial tamper tests. Evidence in `reports/perf/`. |
| `tools/assets-webp.mjs` | Art pipeline | Reproducible JPEG → WebP encoder (Chromium canvas, q82) writing beside sources; keeps JPEGs. |
| `.github/workflows/pages.yml` | GH Pages mirror | Triggers on **push to `main`** only (promotion merges). Requires reusable delivery workflow, builds `dist-web/` with `build:mirror`, runs `tests/mirror.mjs dist-web` before uploading. Pushes to `dev` deploy nothing public. |
| `.github/workflows/delivery.yml` | Delivery checks | Reusable (`workflow_call`) gate + pull request + manual. Runs typecheck, functions tests and full `test:delivery` (build, measure, budgets, adversarial budgets, recovery, site, pulse, mirror, workflow invariants, reference-integrity tests). `pages.yml` and `alpha.yml` depend on it and run applicable artifact tests before Wrangler. No deploy itself. |
| `tools/check-reference-integrity.mjs`, `.github/reference-approvers.json`, `.github/workflows/reference-integrity.yml`, `.github/CODEOWNERS` | Protected-reference integrity gate | Trusted-base checker/workflow: compares PR head against base revision, never executes PR code, requires `perf-reference-update` label (applied by an authorized approver from the base config) plus an APPROVED review on the current head by an authorized approver other than the PR author for changes to baseline/reference/measurement/budget/enforcement files. See §5. |

Generated outputs — **never edit, never commit**: `dist/`, `dist-web/`, `dist-alpha/`, `site/play/`,
`reports/site/`, `out/`. They are gitignored and regenerated by the commands in §4.
`reports/perf/baseline.json`, `reports/perf/reference.json` and `reports/perf/current.json` are tracked evidence
for the budget gate. `measure` refreshes `current.json`; baseline/reference and the enforcement mechanism are
protected by the trusted-base reference-integrity gate (§5) and require authorized approval to change.

---

## 3. Branches and worktrees

Use a fresh topic branch from `origin/dev`. See [AGENTS.md](AGENTS.md) for the gates and review policy. The default checkout is main. Never work directly on a permanent branch.

| Git source | Destination | Trigger |
| --- | --- | --- |
| Topic → dev | Integration | Reviewed PR only, no publication |
| dev → staging | Private alpha candidate | Reviewed PR, then separately authorize recipe C from staging |
| staging → main | Public release | Approved merge automatically publishes the mirror. Authorize recipe A/B from main separately |

Use git fetch and git worktree list to locate current checkouts. For release work create a clean detached worktree at the approved remote tip and run npm ci. Compare HEAD with the authorized SHA and the live remote tip immediately before publishing. Do not reuse build folders from another branch or allow a config swap to overwrite local edits.

---

## 4. Deploy recipes

Use Node 22 and authenticated Wrangler. Choose one host per authorization. For Actions select workflow alpha.yml on staging with target alpha or on main with target site. Verify that the selected revision contains these guards first. For manual Pages uploads, --branch main always means the Cloudflare production slot of the selected project. It does not identify the Git source. No preview deployments. Stop on the first failure and always restore the config.

### A. Landing page only (apex copy, styles, legal, apply form)

```powershell
# 1. Use the approved main SHA with the landing edits already merged.
# 2. Rebuild /play and run the full delivery gate (includes measure, budgets, recovery, site):
npm run test:delivery
# 3. Deploy the site project (config-swap trick, see warning below)
if ($LASTEXITCODE) { throw 'Delivery failed' }
try {
  Copy-Item wrangler.site.toml wrangler.toml -Force -ErrorAction Stop
  npx wrangler pages deploy site --project-name breakout-site --branch main
  if ($LASTEXITCODE) { throw 'Site deploy failed' }
} finally {
  git restore --worktree -- wrangler.toml
}
```

### B. Public game update (`/play/`)

```powershell
# Shared src/** changes also hit the GH mirror on push — intended when promoting.
npm run test:delivery        # standalone+web builds, measure, budgets, recovery, site, pulse, mirror, workflows
node tests/browser.mjs       # optional standalone smoke test (uses dist/index.html)
# deploy site project (config-swap as in A)
```

`npm run test:delivery` runs `npm run build` (standalone), `npm run build:site-play`, `npm run measure`
(refreshes `reports/perf/current.json` and cumulative totals), `npm run test:budget` (absolute ceilings,
regression budgets vs `reports/perf/reference.json`, legacy floors, cache/hash invariants),
`npm run test:budget-regressions`, `npm run test:recovery` (actual-build entry/Arena/Replay recovery,
deploy transition, rollback, save integrity), `npm run test:site`, `npm run test:pulse`,
`npm run test:mirror` and `npm run test:workflows`. If an intentional change exceeds a regression
budget, review the numbers and update `reports/perf/reference.json` in the same change; never weaken a
limit merely to pass. After any change that affects the `/play/` shell or cache rules, confirm the live
headers in §7 after the authorized deployment.

### C. Private alpha update (experimental, `alpha.` only)

```powershell
$env:VITE_BUILD_ID = git rev-parse HEAD
npm run build:alpha
if ($LASTEXITCODE) { throw "Alpha build failed" }
npm run test:alpha
if ($LASTEXITCODE) { throw "Alpha checks failed" }
npx wrangler pages deploy dist-alpha --project-name breakout-alpha --branch main
# verify: alpha URL -> 302 Access login; /capture.html -> 302 Access login
```

The alpha build writes its build ID to `dist-alpha/version.json`. The browser test compares the
briefing, event batches and feedback with that ID, even when a separate CI step runs the test.
Unset `VITE_BUILD_ID` after the release build to return to the local development default.

For capture validation, open `/capture.html?record=1&mode=spectate&seconds=15` on private alpha.
First-time testers must choose a telemetry preference themselves. If autoplay blocks game sound,
automatic capture continues with video only. For audio, open `/capture.html?seconds=15`, click
Quick Match in the game, then Record spectate match. Check the download and play it through.
Set `CAPTURE_TEST_DIR` to a local evidence directory to retain both browser test clips.

For a full decode, run `ffmpeg -v error -xerror -i clip.webm -f null -` with a current FFmpeg.
The Windows build from 2025-03-24 reported an Opus packet header error on the original staging
clip. Build N-121938 (2025-11-30) decoded the same clip cleanly with identical PCM output.
Investigate new warnings before accepting a clip.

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
  redeploy the previous commit (recipes above), or dashboard → Deployments → Rollback. Only with explicit cleanup approval, remove stale snapshots (keep current + at most one rollback):
  `npx wrangler pages deployment delete <uuid> --project-name <project> --force`.
- **GH Pages mirror:** re-run a previous successful `pages.yml` run, or promote a reviewed revert through the normal pipeline.
- **Never deploy previews:** never `pages deploy --branch <anything-but-main>`. Preview deployments
  create permanent public URLs. If one is accidentally created, report it immediately and obtain cleanup authorization.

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

Build-time (`VITE_*`, baked in at build): `.env.alpha` sets `VITE_ALPHA=1` and alpha endpoints/version;
`.env.mirror` and `.env.standalone` set `VITE_PULSE=0`. `.env.standalone` disables the beacon regardless
of whether `dist/index.html` is opened via `file://` or served over HTTP. The pulse is also off for
alpha builds, `file:` and Do Not Track. Only the branded `/play/` deploy sends it.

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
(`day, kind, bucket, count`; `kind` ∈ `visit/match_start/match_end`, `bucket` 0 first counted visit /
1 returning / 2 bot-like), and `/api/events` + `/api/feedback` write on the alpha host only.
The pulse endpoint is POST-only `application/json`, accepts only exact keys `{kind, [returning]}`
(returning optional boolean), validates kinds, rejects bodies >2048 B or extra fields, and stores no IP,
cookie or id. `match_start` is sent only when a competitive match reaches live play (Quick Match, Daily,
Tournament), never for Range/Practice/Watch; `match_end` is paired at final. Returning means a previous
visit beacon was **confirmed stored** (`ok:true`, `stored:true`), not a person identity; HTTP 202 with
`stored:false`, rejected requests, network failures and browser marker-storage failures do not set the
returning marker. Counts are unauthenticated
coarse signals: there is no rate limiting or per-visitor deduplication, so automated requests can inflate
them. Apply `alpha/schema.sql` before relying on storage; `alpha/queries.sql` contains the aggregate
roll-ups (`competitive_matches_started` / `competitive_matches_finished`).

### Protected performance references (N1)

The repository-level enforcement consists of:

- **Protected files:** `reports/perf/baseline.json`, `reports/perf/reference.json`, `tools/measure.mjs`, `tools/budget.mjs`, `tools/check-reference-integrity.mjs`, `tests/budget-regressions.mjs`, `tests/reference-integrity.mjs`, `package.json`, `.github/reference-approvers.json`, `.github/workflows/reference-integrity.yml`, `.github/workflows/delivery.yml`, `.github/workflows/alpha.yml`, `.github/workflows/pages.yml`, `tests/promotion.mjs`, `tests/workflows.mjs`, `.github/CODEOWNERS`.
- **Trusted-base checker and workflow:** `.github/workflows/reference-integrity.yml` triggers on `pull_request_target` and `pull_request_review`, checks out only `github.event.pull_request.base.sha` with read-only token permissions, fetches `refs/pull/<n>/head` for `git diff` only, and runs the base revision checker. PR code is never executed. Modifying the checker, workflow, approver config, budget/measurement tooling or package scripts in a PR is itself detected as a protected change because the trusted base copy runs the comparison.
- **Approval rule:** if any protected file differs between the base tree and PR head, `tools/check-reference-integrity.mjs` loads `.github/reference-approvers.json` from the **base** revision and requires (a) the configured label (`perf-reference-update`) present on the PR and applied by an authorized approver, and (b) an `APPROVED` review on the current PR head commit from an authorized approver other than the PR author. Later `CHANGES_REQUESTED`/`DISMISSED` states override earlier approval; a new push requires fresh approval. Missing credentials, API errors, head/base races and removed labels fail closed.
- **Legitimate budget/reference revision process:** open a PR changing the reference and/or enforcement files; an authorized maintainer other than the PR author adds the `perf-reference-update` label and submits an approving review on the latest commit; the required `reference-integrity` check must pass. Ordinary code changes that keep references unchanged need no special reference approval (measurement refreshes `current.json` freely and must stay within the budgets against `reference.json`).

The GitHub App opens the PR. The owner reviews the exact head and handles protected approvals independently. Check active rulesets and both required checks on every promotion. Never bypass a pending review.

---

## 6. Release sequence

Follow the gates in [AGENTS.md](AGENTS.md). After checking staging on private alpha, confirm the staging tree is the tested tree and the proposed merge contains no unexpected changes. Obtain explicit public approval before merging to main. Verify the automatic mirror workflow, then publish the approved main build to the branded site only with authorization. Preserve prior deployment IDs for rollback. Use a reviewed sync PR back into dev for any release-only fix. Do not reset permanent branches.

Keep the production Cloudflare rule respecting origin browser and edge TTLs for public static assets. The API bypass and private Access protections must stay intact. Check mutable URLs without cache-busting. Use two requests over one connection and record CF-Ray, Age and cache status when diagnosing a miss. Do not purge the entire zone.

## 7. Verification checklist (after any deploy)

```sh
npm run typecheck
npm test                  # unit (sim/career/daily/controls…)
npm run test:functions    # health; route gating; strict pulse payload/upsert (17 checks)
npm run test:delivery     # build, measure, budgets/adversarial, recovery, site, pulse, mirror, workflows, reference integrity
npm run build:alpha && npm run test:alpha   # consent gating + telemetry + feedback
npx wrangler d1 execute breakout-alpha --remote --command="SELECT name FROM sqlite_master WHERE type='table' AND name='pulse';"
```

Live probes (unauthenticated):

| Probe | Expected |
| --- | --- |
| `GET https://playprojectbreakout.com/` | 200 landing; `cache-control: public, max-age=0, must-revalidate`; security headers present |
| `GET https://playprojectbreakout.com/assets/home.jpg` and `/styles.css` | 200 `cache-control: public, max-age=300, must-revalidate` (mutable, not immutable); `/og.jpg` one day |
| `GET https://playprojectbreakout.com/play/` | 200 ~12 KiB HTML shell (not multi-MB); `cache-control: public, max-age=0, must-revalidate`; inline `meta[name=pb-build]` matches `/play/version.json` |
| `GET https://playprojectbreakout.com/play/assets/<hashed>.js` | 200 `cache-control: public, max-age=31536000, immutable`, Brotli when accepted; edge `cf-cache-status: HIT` once cached (verify post-deploy) |
| `GET https://playprojectbreakout.com/play/version.json` | 200 revalidating; `build` (12 hex) matches shell meta; `files` matches the verified build manifest (22 in the December 22 release) |
| `GET https://playprojectbreakout.com/play/capture.html` | harness **absent** (404 or safe fallback, no `__captureResult`) |
| `GET https://playprojectbreakout.com/api/health` | 200, `"build":"redacted"` |
| `GET https://playprojectbreakout.com/api/doesnotexist` | 404 JSON |
| `POST https://playprojectbreakout.com/api/events` | 403 `disabled` |
| `POST https://playprojectbreakout.com/api/pulse` `-H "content-type: application/json" -d '{"kind":"visit","returning":false}'` | 202 `{"ok":true,"stored":true}`; D1 `pulse` totals increase by 1 (schema must be applied first; `stored:false` means not stored and does not mark the client returning) |
| `POST /api/pulse` with `text/plain`, extra fields or `returning` non-boolean | 400 `invalid payload` |
| Browser pulse smoke | Competitive Quick Match sends `match_start` at live and `match_end` at final; Range/Practice/Watch send no match counters; failed, rejected or HTTP 202 `stored:false` visits stay `returning:false`; only confirmed `stored:true` marks the next load returning; DNT/mirror/alpha/standalone send none |
| PR changing `reports/perf/reference.json` without approval | `reference-integrity` check fails; with label applied by an authorized approver and APPROVED review on current head it passes |
| `GET https://alpha.playprojectbreakout.com/` and `/capture.html` | 302 → Access login |
| `GET https://accuratetlm13.github.io/project-breakout/` | 200 mirror; HTML meta `robots=noindex, nofollow`; no `/api/pulse` request; remember GitHub Pages ignores `_headers` (no custom security/cache/X-Robots headers) |
| `GET https://accuratetlm13.github.io/project-breakout/capture.html` | 404 |

Authenticated alpha check (allow-listed browser only): game loads, consent briefing appears once,
feedback submits, capture harness records a spectate clip.

---

## 8. Never-list

- Never edit generated outputs (`dist/`, `dist-web/`, `dist-alpha/`, `site/play/`) — regenerate them. Never commit `dist/`, `dist-web/`, `dist-alpha/` or `site/play/`.
- Never deploy without explicit authorization. Pushing to `main` triggers the GH Pages mirror; feature branches deploy nothing.
- Never let `/play/index.html` or `/play/version.json` be cached `immutable` (or max-age=300); only content-hashed `/play/assets/*` (and hashed Vite build `/assets/*` on alpha/mirror) may be immutable. Landing `/assets/*`, `/styles.css`, `/app.js`, `/mark.svg`, `/robots.txt`, `/sitemap.xml` stay explicit mutable 5-minute policies. Never let `/play/` regress to a single multi-MB HTML shell.
- Never mark the pulse returning bit from a failed, rejected or `stored:false` visit; never send the pulse beacon from the standalone, mirror build or alpha host, never count Range/Practice/Watch as competitive matches, and never add identifiers (IP, cookie, device/player id, free text) or extra payload fields to `/api/pulse` or the `pulse` table.
- Never modify protected performance reference/enforcement files (`reports/perf/baseline.json`, `reports/perf/reference.json`, measurement/budget tooling, `package.json`, approval config, reference/delivery workflows, `CODEOWNERS`) without the authorized `perf-reference-update` label and approving review on the current head; never weaken a budget to hide a regression.
- Never commit secrets (`.dev.vars`, `ALPHA_SALT`, tokens). `.env.alpha` contains no secrets by design.
- Never set `ALPHA_ALLOW_EVENTS_FEEDBACK` on `breakout-site`; never unset `ALPHA_REQUIRE_ACCESS` on `breakout-alpha`.
- Never deploy a preview (`--branch` ≠ production branch) and obtain approval before removing stale deployments.
- Never copy a built `index.html` between surfaces raw — canonical/OG/favicon differ per surface and are handled by source (`index.html` = GH mirror) and generators (`tools/site-play.mjs` = `/play`).
- Never deploy from another worktree/branch than §3 allows, and never reset/clean worktrees you don’t own.
- Never make uncommitted `wrangler.toml` edits right before a site config-swap deploy (see trap in §4E).
- Never skip staging. Merging staging into main requires public authorization: that merge **is** the public release (mirror auto-deploys; `/play` follows at the next site deploy). Read §6 first.

## 9. Related docs in-repo

`README.md` (project map) · `docs/ARCHITECTURE.md` (engine boundaries + delivery/caching) ·
`docs/MULTIPLAYER.md` (deterministic-sim seam) · `docs/DEVELOPMENT.md` (build/test commands) ·
`docs/LIMITATIONS.md` (known limits). Historical alpha ops docs were removed from the repo in
the 2026-12 cleanup; their content remains in git history.
