# Architecture

## One engine, two shells

The original development environment was a Vite/React TypeScript project on Linux without Godot or native Windows tooling. Maintaining a second implementation of the rules in another engine would undermine direct verification. Three.js provides first-person WebGL2 rendering; the same compiled client also runs on a pinned, portable Electron runtime. This departs from the preferred Godot stack, not the Windows x64 delivery target. Costs are a larger distribution, a browser-level input API, a Chromium dependency and less sophisticated tooling for animation, light baking, and profiling. No network, CDN, external inference or paid service is required for play.

```
desktop/main.cjs -> bundled index.html <- Vite / browser
                           |
                  React in src/App.tsx
         menus / settings / persistence / session
                           |
       input.ts -> ui/Play.tsx -> sim/match.ts <- tests/league.ts
                     |      |         |
                 sound.ts   |     player / field / paint / tactics
                            |
                    arena/Arena.ts + ui/Hud.tsx
```

## State ownership

- `src/App.tsx` owns the current page, overlays, proposed match spec and versioned local save. Only one match component is mounted. `src/ui/Menu.tsx` unifies DOM focus, keyboard and standard gamepad selection. `Screens.tsx` is the playbook, field diagram, standings, team and gear UI. The field diagram queries the actual path graph. `Brand.tsx` contains authored vector marks and a deterministic distressed ink mask.
- `src/ui/Play.tsx` owns one mutable `Match`, one input adapter and one graphics context. React repaints text at a lower cadence than the scene. Modals suspend simulation without accruing deferred clock time. Losing pointer lock while alive or blurring pauses. Destruction removes listeners, animation frames, pointer lock and GPU resources. Intermission calls `prepare` without replacing the renderer. The same match holds aggregate statistics through all its points.
- `src/sim/` has no React or renderer dependency. `match.ts` is the authority. Seeded pseudo-randomness drives gameplay; cosmetic random variation is independent. `simulate(spec, inspect?)` substitutes a tenth bot, calls the exact same `step` through countdown and live phases, and acknowledges breaks. A format-derived tick bound is a guard, not a scoring rule. `spec.watch` never grants career rewards.
- `src/sim/career.ts` owns fixture selection, standings, athlete progression, validation and completion. Only a completed competitive player match applies rewards; applying an active, watched or practice result has no effect. The other Cup fixture starts at match entry, uses a derived seed, and runs in small slices during countdown and play. The whistle finishes any remaining work and applies the record and both fixture scores in one save. A save contains the team callsign, aggregate XP/tags, record, kit, controls and one current circuit's result pairs. Current movement and unfinished fixtures are deliberately not serialized. Treat local storage as user-controlled data, not a competitive trust boundary.
- `src/sim/daily.ts` is the pure Daily Breakout contract: a local date key, a hashed fixed plan, a setup builder and a streak/best reducer. `src/ui/dailyStore.ts` is the only storage edge; the simulation never reads the clock or local storage. A daily uses `mode: 'daily'` and the same competitive reward path, while its best result and streak live beside the career save. The public URL, save portability and daily reset are presentation/product choices, not simulation rules.
- Future multiplayer is a transport concern, not a second simulation. The deterministic command seam is documented in [MULTIPLAYER.md](MULTIPLAYER.md); no socket, lobby or fake remote player exists in this build.

## Tick contract

1. Sample held and edge-triggered input. Mouse deltas accumulate, discrete actions remain pending until a step. Gamepad axes use a scaled radial deadzone; look has an exponential response. At 60 Hz, a clamped accumulator runs as many fixed steps as are due. The clamp is 150 ms. Long stalls slow simulated time rather than skipping collisions. The camera location, other athletes and paint positions interpolate at presentation time. The local view direction uses the latest simulation sample.
2. During count-in accept only view and hand changes. Collect all human and bot commands before applying any movement. This keeps the starting positions consistent across both sides. Apply pose, inertia, sprint budget, recovery, contact constraints, supplies and cooldown. Resolve soft body separation and update hit shapes.
3. Advance paint in finite sweeps, including the first step. Positions are in game units with +Y up and the starting view along -Z. Each segment is clipped against turf, inflated prisms, cylinders, boxes and the target volumes. First contact wins, even when a ball travels farther than a mask diameter in a tick. Paint integrates linear drag and gravity over a fixed step. Older balls sweep against the relative motion of each hit volume from its stored center to its resolved center. The first step of new paint uses the resolved pose. A blocked release hits the intervening cover. Close opposing paint raises pressure only across an unobstructed path. Compact the surviving array; report impacts separately. Distinct visuals never score hits.
4. Public live counts, feed, team radio and scoreboard are updated. Buzzer checks run after all impacts, then elimination and clock resolution. `ready -> live -> point -> ready` repeats until `final`. Frame events last one tick. The client consumes events after each individual step even when several steps are drawn together.

## AI

Six base layouts and their reversals have cached visibility graphs. Corners are padded for the avatar footprint, except that cylinders use their ellipse. Direct travel is preferred; blocked routes use A* over visible corner links. Individual movement continuously resolves against the same field. Route timeouts and a retry delay prevent endless work in an obstructed corner. A bot can fail to reach a destination if tagged, obstructed by bodies or diverted before arrival.

Perception is staggered. Distance, a forward cone (with all-around close proximity) and actual occlusion of the mask or torso gate sightings. A bot has an individual snapshot, plus its side's expiring contact board. The latter is purged on public eliminations and after 3.5 s without a sighting. Reaction, burst rest and aim variability depend on ability, difficulty and pressure. Open play allows lane coverage using a stale position, preassigned lane or teammate call. Pump and limited-paint bots require a recent sighting and use the same stroke timing and supply limits as the player. Movement scoring considers role, relative numbers, depth gain, existing reservations, cover and exposed lanes against the shared snapshots. This is not adversarial search or learning. The bots have no access to the user's input or future random samples.

When a teammate changes cover, a nearby settled bot can support the move for up to 2.25 seconds. Team orders override this behavior. An unproductive peek can prompt a crouched shift across the bunker. The league harness counts support assignments and side changes separately.

## Replay

`sim/replay.ts` keeps one competitive point, starting on the live transition. Each 60 Hz sample stores 24 numbers per athlete plus the active paint and impact events. The fixed actor array uses about 4.1 MiB. The transport scrubs a presentation copy in either direction and reconstructs decals on seeks. It never steps that copy, advances the real game, writes saves or awards XP. A three-second history supplies the overhead routes. Starting another point clears the recording.

## Graphics and audio

- `arena/stadium.ts` builds the field from the same descriptors as physics. Inflated profiles, perimeter scenery, printed signs, netting, surface texture and directional shadows establish the arena. `model.ts` groups static geometry by material or by articulated part. `Runner.ts` binds thighs, shins and boots to a six-bone skeleton. Each ankle follows a stance and recovery cycle driven by distance. The knee is solved from the hip and ankle positions. On High with GPU acceleration, close players use their catalog marker meshes. `Marker.tsx` shares geometry between the kit turntable and the foreground view. A second depth pass prevents the first-person model clipping through scenery; it is a view model rather than the hit authority.
- `arena/daylight.ts` aligns the key light, sky, shadow projection and camera-relative equipment lighting. A synthetic HDR stadium panorama supplies prefiltered reflections. The raw panorama data is shared, and each renderer owns its texture and prefiltered map. `arena/surfaces.ts` makes deterministic surface detail. `arena/turf.ts` combines the turf plate with field-scale wear and markings. The visual seed is independent of gameplay. Software rendering uses simplified materials on Balanced and Performance. Those per-scene overrides are restored and disposed separately from the High templates.
- `arena/Arena.ts` owns camera motion, projected labels, pools and render size. Active paint, droplets and decal instances are bounded at 250, 192 and 320; stains overwrite the oldest slots. All presets use soft contact patches. Balanced caches the venue shadow map. High updates it with the articulated players each frame and adds a camera-local grass patch and windborne dust. Performance skips the shadow map. Performance/Balanced/High limit horizontal render size to 1120/1920/2560, with 480/760/1200 caps on recognized software renderers. Internal size also depends on pixel ratio. The HUD stays at window resolution. Full-scene antialiasing is selected at context creation.
- `sound.ts` synthesizes distance-delayed, stereo field effects, a reactive crowd and a sequenced menu loop. Player sounds behind cover are attenuated. A shared convolution bus adds short reflections to selected sounds, and a compressor controls peaks. A shared master gain handles mute and volume. The client does not call speech, stream music, or require network audio.

## Delivery builds and caching

One source tree produces two delivery shapes from `vite.config.ts`; gameplay, saves and the simulation are identical in both.

- **Modular web build** (`web` mode, plus `alpha` and `mirror`): a small HTML shell plus content-hashed files under `assets/` (JS chunks, CSS, WebP plates, WOFF2 fonts), a `version.json` (`build` content id, `files` count), and an embedded `<meta name="pb-build">` matching that id. `/play/` is generated from `dist-web/` by `tools/site-play.mjs` into `site/play/`; the alpha and GitHub Pages mirror use the same modular shape. The shell is 11.2 KiB raw / 3.0 KiB Brotli including the inline boot-recovery watchdog, capped at 32 KiB and forbidden from inlining raster art. Mirror and alpha shells inject `<meta name="robots" content="noindex, nofollow">`; the branded public `/play/` shell stays indexable, and `site-play.mjs` asserts both the no-noindex and matching-build-id invariants.
- **Standalone single file** (`standalone` mode, `npm run build` → `dist/index.html`): everything inlined for offline `file://`, Electron packaging and the offline browser/controller/pump/cobalt harnesses. `.env.standalone` sets `VITE_PULSE=0`, so analytics are disabled at build time regardless of whether the file is opened via `file://` or served over HTTP. This remains the release artifact for `tools/release.py`.

Loading is split so the menu does not pay for the arena. The entry shell, CSS, Latin fonts and cover plate render the menu; `Arena.tsx`, `Replay`, `Marker` and `three.module` are dynamic imports fetched only when a match or replay is entered, and the kit preview panel is lazy. Setup preloads the arena chunk without mounting it.

Recovery is layered and does not rely on the application entry module executing:

- **Shell entry recovery (M1).** A classic inline script in `index.html` runs before the module entry. It catches entry-script resource errors (404/503) and a 20 s timeout (tests may override `window.__PB_BOOT_TIMEOUT_MS__`), compares the embedded `pb-build` with live `version.json`, and shows a surface-neutral recovery panel with **Retry** (in-place re-request of the entry module, single boot guard) and **Reload page**. A confirmed version mismatch reloads once under the shared 10 s `breakout.chunk-reload.v1` sessionStorage cooldown; same-version failures stay in place. `main.tsx` calls `window.__PB_BOOT_READY__` after React commits and ignores duplicate module execution if a timed-out original request finishes late.
- **Transient vs deploy mismatch (L1).** `src/arena/lazy.ts` wraps dynamic imports with `importWithRecovery`. On failure it compares the embedded build id with live `version.json` (`cache: 'no-store'`). A confirmed mismatch (or an older shell without the meta tag) triggers the guarded reload; a transient 5xx/offline/same-build failure rejects to the local UI so Arena, Replay and KitPreview show an in-place **Retry** without reloading. There is no unconditional `vite:preloadError` reload listener. Replay and kit preview use local loaders with Retry, and `ErrorBoundary` recovery copy is surface-aware (alpha Discord copy only in the alpha build).
- **Deploy/rollback/save integrity.** Deploy transitions are tested with actual successive Vite builds: an open old tab requesting a removed lazy chunk gets 404, reloads once into the new HTML/entry, does not loop, and preserves the save; Replay stale chunks and rollback snapshots are covered the same way. A mid-match reload leaves the save unchanged and returns to the menu (an unfinished match is discarded as documented). Save data is untouched by delivery: no key or schema changes are needed and `readSave` stays the validator.

Cache rules follow the filename contract:

- `site/_headers`: `/`, `/index.html`, `/play/`, `/play/index.html`, `/play/version.json`, `/404.html`, legal pages revalidate (`public, max-age=0, must-revalidate`); **only content-hashed `/play/assets/*`** is `max-age=31536000, immutable`. Hand-named mutable landing files (`/assets/*` art and fonts, `/styles.css`, `/app.js`, `/mark.svg`, `/robots.txt`, `/sitemap.xml`) explicitly use `public, max-age=300, must-revalidate`; `/og.jpg` uses an explicit one-day cache. Cloudflare Pages matches `_headers` on request path only, so `/play/` has an explicit rule.
- `public/_headers` is copied into every Vite build root. Cloudflare's alpha project honors its security headers, `X-Robots-Tag: noindex, nofollow`, HTML revalidation and immutable `/assets/*` rule (alpha/mirror build output there is content-hashed). **GitHub Pages ignores `_headers` entirely**, including security headers, `X-Robots-Tag` and cache rules; mirror/alpha indexing is therefore enforced by the injected robots meta tag, and GitHub Pages' platform defaults govern headers on the mirror.
- `tools/budget.mjs` enforces cache/hash invariants: no file matched by an immutable rule may lack a content hash, mutable landing rules must be explicit and non-immutable, public `_headers` immutable scope is limited to hashed build assets, and the shell build id must match `version.json`.

**Traffic intelligence** is deliberately aggregate-only. `src/pulse.ts` posts exact JSON `{ kind, returning }` with `content-type: application/json`; the endpoint accepts only those keys (returning optional boolean), bodies ≤2048 B and validated kinds.

- `visit` fires on page load. `match_start` fires only when a **competitive** match (Quick Match, Daily Breakout or Tournament) actually reaches `live` play — not on Play mount, during countdown, or if the Arena chunk fails — and `match_end` fires at `final` for a started competitive match. Shooting Range, Practice and Watch/Spectate never emit competitive match counters.
- The local one-bit marker `breakout.seen.v1` supplies the `returning` bit. It is read at load and set only after the endpoint accepts a visit beacon (2xx), so a failed first visit remains `returning:false` on the next load; clearing site data resets it. It counts browsers that previously delivered a visit beacon, not people.
- The function derives the UTC day, buckets obvious bot-like user agents and cross-site browser beacons into bucket 2, and upserts `(day, kind, bucket, count)` into D1 `pulse`. No IP, cookie, account, device id, player id or free text is stored, and no third-party script is loaded. If the table or database is unavailable it returns `202 {"ok":true,"stored":false}`.
- The beacon is disabled in standalone builds (`.env.standalone`), the GitHub Pages mirror (`.env.mirror`), alpha (`VITE_ALPHA`), `file:` and Do Not Track.
- Counter limits are explicitly documented: this is an unauthenticated coarse signal with no rate limiting or per-visitor deduplication (that would need persistent identifiers); automated same-origin-like requests can inflate totals. It does not measure unique humans, retention cohorts or SPA page views.

**Budgets and evidence.** `tools/measure.mjs` serves the local `site/` tree with a Pages-like harness (matched `_headers`, Brotli q5 text compression, identity images/fonts, POST API stub) and records response-body wire bytes per phase in `reports/perf/current.json`, including `totals.coldToMatch`. It counts response bodies only — not HTTP headers, TLS or DNS. Byte totals are deterministic for a fixed build; timings and JS heap are noisy local samples.

`tools/budget.mjs` distinguishes three kinds of guard: **absolute ceilings** (hard UX caps), **build-to-build regression budgets** against the accepted `reports/perf/reference.json` (wire bytes are deterministic, so limits are tight), and **legacy baseline floors** against `reports/perf/baseline.json` (the original single-file build). `reports/perf/reference.json` is refreshed only for an intentional, reviewed change; `tests/budget-regressions.mjs` intentionally tampers each budget, cache rule and shell id and asserts failure.

| Phase | Legacy single-file baseline | Current modular | Change | Absolute ceiling | Regression budget |
| --- | --- | --- | --- | --- | --- |
| Cold menu load | 2,808,760 B, 1 req | 495,526 B, 11 req | menu-only **−82.4%** (−2,313,234 B) | ≤ 512 KiB (524,288 B) | ≤ 511,910 B (`ref + max(16 KiB, 3%)`) |
| Repeat menu load | 2,808,760 B, 1 req | 3,076 B, 2 req | **−99.9%** (−2,805,684 B) | ≤ 4 KiB (4,096 B) | ≤ 3,588 B (`ref + max(512 B, 10%)`) |
| Match incremental (`matchCold`) | 0 B, 0 req (already inline) | 1,909,666 B, 8 req | not comparable as a reduction | ≤ 2,000,000 B | ≤ 1,947,860 B (`ref + max(32 KiB, 2%)`) |
| **Cumulative cold start → ready match** | **2,808,760 B**, 1 req | **2,405,192 B**, 19 req | **−14.4%** (−403,568 B) | ≤ 2,500,000 B | ≤ 2,441,270 B (`ref + max(32 KiB, 1.5%)`) |
| Warm match cycle (`warmMatch`) | 2,808,760 B, 1 req | 3,076 B, 2 req | **−99.9%** | ≤ 4 KiB (4,096 B) | ≤ 3,588 B (`ref + max(512 B, 10%)`) |
| Standalone build | — | ~3.86 MB single file (gzip ~2.44 MB), 0 external refs | — | offline/Electron only | — |

`matchCold` is incremental after the menu; the baseline had match code inline, so its 0 B incremental figure is not a reduction comparison. The cumulative row is the end-to-end cold-start figure. Since `match_start` now fires at live play rather than Play mount, `matchCold`/`warmMatch` measured at `canvas[data-phase=ready]` contain one fewer 11 B beacon than the pre-remediation 9/3-request figures. Compared with the accepted `c74713c` measurement, remediation added 2,719 B (+0.55%) to the cold menu and 2,700 B (+0.11%) to the cumulative total because the shell recovery watchdog ships inline and the entry grew slightly; repeat menu rose from 925 B to 3,076 B (+2,151 B) but remains 3.0 KiB total.

Throttled local Chromium checks (CDP network + CPU throttling, local HTTP/1.1, software WebGL) show the accepted improvements remain:

| Profile | Baseline menu / total to playable / match incremental | Current menu / total to playable / match incremental |
| --- | --- | --- |
| Slow 4G, 1× CPU (150 ms, 1.6/0.75 Mbps) | 15,571 / 18,472 / 2,824 ms | **2,934 / 6,533 / 3,512 ms** |
| Slow 4G, 4× CPU | 21,080 / 27,284 / 5,930 ms | **8,309 / 14,791 / 6,213 ms** |
| Weak 3G, 4× CPU (350 ms, 0.8/0.4 Mbps) | 34,862 / 41,157 / 6,021 ms | **9,047 / 17,525 / 8,216 ms** |

Menu ready and cumulative time to playable match improve substantially; the match-stage incremental step is slightly slower because the baseline already had code inline. This is local emulation, not a real-device or production-edge measurement.

Art plates were re-encoded from the source JPEGs to WebP q82 (2,351,430 → 1,956,164 B, −16.81%; 2,296.3 → 1,910.3 KiB) with identical dimensions; Chromium-decode metrics are PSNR 35.4–39.5 dB and luma SSIM 0.9805–0.9955. Human perceptual A/B and real-device GPU behavior remain manual checks. Cloudflare edge cache `HIT` status, live headers, production D1 pulse storage and physical-device behavior are verified only after an authorized deploy.

Deployment gates: `.github/workflows/delivery.yml` is both a PR/manual check and a reusable `workflow_call` workflow (typecheck, functions, full `test:delivery`: build, measure, absolute/regression budgets, adversarial budget tests, actual-build recovery, site, pulse, mirror, workflow invariants). `pages.yml` requires it before building and runs `tests/mirror.mjs` on the exact mirror artifact before upload; `alpha.yml` requires it and runs `test:alpha`/`test:site` on the built artifacts immediately before Wrangler. `tests/workflows.mjs` enforces these dependencies statically.

## Packaging and safety

Vite standalone single-file output (`npm run build`) contains the web client, fonts, style and image data for offline use; normal hosted surfaces use the modular build instead. The desktop entry opens a local document only, uses context isolation and a sandboxed renderer with no Node bridge, denies new windows and network browsing, and limits permission grants to pointer lock and fullscreen on that document. No debug or automation flags are in the release entry. `tools/release.py` uses the official Electron Windows zip pinned by SHA-256, renames the executable and companion crash library, removes the default app and installs the staged application in `resources/app`. The runtime license and Chromium notices remain alongside a collected `THIRD_PARTY.txt`.

The TypeScript entry point remains `src/App.tsx`; do not maintain an independent packaged fork. Rebuild and restage after any change. The exported Windows archive, not just the Linux staged payload, must pass `python3 tools/release.py inspect`.
