# Engineering handoff

## Restore after a reset

1. Read `JOURNAL.md`, the README, this file and `docs/LIMITATIONS.md`. The evidence is in `reports/`, not in the build log. Check the source path before acting. Preserve the lockfile, art, icon and tests. Only `dist/`, `node_modules/`, `public/downloads/` and `out/` are disposable outputs.
2. Use Node 20.20+ or a Vite-compatible recent Node release and npm. Run `npm ci`, then `npm run dev`. Check the main menu, C guide, settings, quick play, roster and loadout. Keep the default Vite plugins. This is not a Godot project. `src/main.tsx` mounts `src/App.tsx`.
3. Run the checks below. The Node simulation suite needs no DOM, Playwright or GPU at execution time. A Chromium test run requires the headless browser and platform libraries. A native Windows validation needs Windows and a real controller. For Python packaging use Python 3.10+.
4. Recreate the web build with `npm run build`, not by patching the bundled script. Regenerate desktop staging before testing a change. Before a new release record the exact executed commands, environment, raw telemetry, screenshot observations, unresolved issues and runtime hash. Keep regenerated evidence in version control.

## Checks

From the project root:

```sh
npm run verify
npx playwright install chromium --only-shell
npm run test:browser
npm run test:controller
npm run test:pump
```

`verify` is typecheck (src + tests) + simulation, career, daily and marker feedback tests + the 108-match league at seed 8200 + build. The browser harness asserts peak draw-call (125) and triangle (120000) budgets alongside its tournament pass.

`npm run verify:full` adds the marker art matrix, the field bunker contract, pose sampling, offline tournament, synthetic controller, pump, Cobalt and full catalog playtests. The catalog pass plays one complete Quick Match per kit in addition to the range. Allow several minutes and use the [marker production standard](MARKER-STANDARD.md) for focused runs or the separate accelerated High check.

`npx playwright install --with-deps chromium --only-shell` can provision missing Linux dependencies with administrator permission. Run the timed browser test alone, not concurrently with another benchmark. `tests/browser.mjs` opens the built client as a file, disables networking, controls only UI inputs, fixes the seed, verifies changed kit and name, pauses and resumes, plays a tournament match, transitions between points, reloads storage and checks the new qualifier. The wall-clock input sequence includes waits and screenshots; it is not frame deterministic. It can take several minutes on CPU-rendered WebGL. It accepts a different path as the first argument. The controller harness supplies the browser's standard mapping with a synthetic object, not a hardware emulator.

`tests/render.mjs` is a separate visual debug harness. Start `npm run dev`, then run `node tests/render.mjs http://localhost:5173`. It renders selected live simulation ticks without HUD plus a deliberately positioned close-up to inspect the athlete model. It does not measure performance or substitute for normal client play. `reports/screens/athlete.jpg` is that posed model check. The harness switches High → Performance → Balanced → High without remounting and checks GL errors, shadow state and nonempty pixel samples. Open `reports/graphics/compare.html` locally for matched captures of the previous and revised renderers.

`tests/pump.mjs` checks the two pump loadouts, manual cycling, input edges, a completed Pump 10 point, Limited 30 exhaustion and saved settings. The default uses offline Chromium. Run `node tests/pump.mjs --gpu` for High on an accelerated Windows Edge profile. The harness also measures the Web Audio output and checks the replay transport and saved result. Inspect `reports/studio/` for observations, build hashes and screenshots.

On Windows with Edge and an accelerated WebGL 2 driver, run `node tests/graphics.mjs` after the build, with other benchmarks closed. The script opens a temporary offline profile per preset, uses Settings and Quick Match → Spectate, and samples 6.5 seconds of live frame intervals per preset in a 1920 × 1080 viewport. It rejects software drivers, records actual buffer dimensions, and saves the screenshots, build hash and timings to `reports/graphics/`. This is a short presentation-cadence sample. It does not establish worst-case frame times, input latency, VRAM use or desktop-shell performance.

## Reproducing a simulation

The first argument of `tests/league.ts` is match count, the second is the initial seed. It overwrites `reports/league.json`. Each row records seed, opponent, strategy, layout, reversal, difficulty, score and live seconds per point. Seeds alone are not a complete replay: preserve the complete spec and algorithm revision. Reproduce the exact row directly, including strategy, not by changing the starting seed and silently resetting the sequence of configurations.

```sh
npx tsx -e "import {simulate} from './src/sim/match'; import {exhibition,ROUTES} from './src/sim/content'; const spec={...exhibition(8200),plan:0,routes:ROUTES[0],field:0,flip:false,skill:0,away:1}; console.log(simulate(spec).report)"
```

Pass a second callback to `simulate` to stop at a bad tick, sample `players`, `path`, `contacts`, `balls`, `report` or `orders`, or compare the two sides. Add a regression that fails on the old code before changing a field, player footprint or time gate. Rendering randomness does not feed back into decisions. Floating point differences across JS engines are possible.

For skeletal animation checks, run `node tests/animation.mjs`. It runs the actual player and runner modules through a temporary local Vite server, measures planted-ankle movement on a straight sprint and checks matrix values in all five poses. It writes `reports/studio/animation.json`.

After local packaging, extract the entire Windows archive into a fresh directory. For the packaged smoke run, pass the resulting executable to `node tests/shell.mjs out/windows-smoke/Breakout/Breakout.exe --packaged`. The harness launches the actual app with a separate temporary profile and verifies one pump game and replay. The package and the staged app must embed the same HTML bytes as `dist/index.html`.

Run `npm run test:cobalt` on the offline build or `node tests/cobalt.mjs out/cobalt/Breakout/Breakout.exe --high` on an extracted Windows build. Both use isolated profiles, cycle hopper sizes, reload the saved kit, check the range in both hands, change markers mid-session and enter a Quick Match. The screenshots and WebGL checks are under `reports/cobalt/`.

## Build a release

```sh
npm run build                  # standalone dist/index.html (offline/Electron; pulse disabled via .env.standalone)
npm run build:web              # modular dist-web/ (hashed assets, version.json, pb-build meta)
npm run build:site-play        # build:web + generate site/play/ for /play/
npm run build:alpha            # modular dist-alpha/ + capture.html + noindex meta
npm run build:mirror           # modular dist-web/ with pulse disabled and noindex meta for GH Pages
npm run assets:webp            # re-encode src/art/*.jpg sources to .webp (needs Playwright)
npm run measure                # local Pages-like measurement -> reports/perf/current.json (+ totals)
npm run test:budget            # absolute ceilings, regression budgets vs reference.json, static invariants
npm run test:budget-regressions # intentionally tampered budgets/cache/meta must fail
npm run test:recovery          # actual-build entry/Arena/Replay failures, deploy transition, rollback, save
npm run test:site              # landing page + branded /play/ smoke
npm run test:pulse             # returning semantics, competitive-only counters, DNT, standalone HTTP
npm run test:mirror            # mirror noindex meta, subpath load, pulse disabled
npm run test:workflows         # deploy workflows must depend on required gates
npm run test:reference-integrity # trusted-base reference approval + self-protection regression tests
npm run test:delivery          # all of the above build/measure/budget/recovery/site/pulse/mirror/workflow/reference checks
```

`standalone` (`npm run build`) remains the offline/Electron artifact; web surfaces use modular builds. `test:budget` reads `reports/perf/current.json`, compares it with the accepted `reports/perf/reference.json` (tight build-to-build regression budgets) and `reports/perf/baseline.json` (legacy single-file floors), and enforces explicit absolute ceilings plus the static shell/header/cache-hash/standalone invariants. **Protected references (N1):** `reports/perf/reference.json`, `reports/perf/baseline.json`, measurement/budget tooling, adversarial tests, `package.json`, approval config, `reference-integrity.yml`, `delivery.yml` and `CODEOWNERS` are protected by the trusted-base workflow `.github/workflows/reference-integrity.yml` and checker `tools/check-reference-integrity.mjs`. A PR modifying any protected file must have the `perf-reference-update` label applied by an authorized approver (from the base-revision `.github/reference-approvers.json`) and an APPROVED review on the current head by an authorized approver other than the PR author; any new push requires fresh approval, and modifying the checker/workflow/approval config is itself caught because the base revision runs the check. Legitimate budget revisions follow that approval flow; ordinary changes refresh `current.json` freely and must stay within budgets against `reference.json`. `tests/budget-regressions.mjs` proves old permissive regressions (1.5 MB cold, 15 KiB repeat, 4 MB match, cumulative-only growth, unhashed immutable landing files, bad build meta) fail; `tests/reference-integrity.mjs` proves reference-refresh bypasses, self-approval, unauthorized labels/reviews, stale approvals and enforcement-file tampering fail while authorized revisions pass. `tests/delivery.mjs` builds real successive Vite variants (no synthetic hash renames) and covers entry 404/503/timeout with shell recovery and in-place Retry, partial-initialization explicit full reload, transient Arena/Replay Retry, actual A→B deploy reload, Replay stale deploy, rollback, and save integrity. `tests/pulse.mjs` checks stored-confirm returning semantics (including HTTP 202 `stored:false`, rejected/unavailable requests and marker-storage failure), competitive-only match_start (Range/Practice/Watch excluded), DNT and standalone-over-HTTP silence. `tests/mirror.mjs` checks explicit mirror noindex and subpath loading, and `tests/workflows.mjs` enforces deploy-gate and reference-workflow wiring. `npm run test:site` and `npm run test:alpha` exercise the modular outputs; the offline harnesses (`test:browser`, `test:controller`, `test:pump`, `test:cobalt`) still load `dist/index.html`. The GitHub label/branch-protection/CODEOWNERS/required-check settings required to enforce the reference gate are listed in `DEPLOYMENT.md` §5.

```sh
python3 tools/release.py stage
python3 tools/release.py windows
python3 tools/release.py inspect
python3 tools/release.py source
npm run build
```

`stage` writes `out/app` from `desktop/` and current `dist/` contents and generates the runtime metadata and third-party notices. `windows` downloads an official Electron release to the OS temp folder, verifies a pinned digest, adds the staged files, and writes a portable archive plus checksum to `public/downloads/`. An already cached and verified zip avoids the download. The pinned version and hash in `tools/release.py` must be updated together using the official release and SHASUMS file. `inspect` validates the PE architecture, expected runtime layout and identical built page and shell. `source` collects the authored project, notices, docs and reports, excluding dependency trees and output zips. `all` produces both archives. The last web build copies the download files into `dist/downloads/`. Do not distribute only `Breakout.exe`.

On Linux, unzip an official matching Linux Electron x64 runtime outside this workspace and install its shared libraries, Xvfb and xauth. After staging:

```sh
xvfb-run -a -s '-screen 0 1280x800x24' node tests/shell.mjs /path/to/linux/electron
```

The isolated test program uses a new OS temp profile and test-only Linux flags. Normal release launch requires no such flags. It exercises the same staged payload but cannot validate Windows. Never package a test profile or apply the test-only flags to release configuration.

## Windows acceptance checklist

- Check archive SHA-256, extract it in a new location on Windows x64 and launch `Breakout.exe` without Node, Electron, connectivity or admin rights. Test paths with spaces. Record OS, GPU, driver, resolution, versions, window DPI and refresh rate. Inspect process trees, process memory, GPU memory and frame-time distribution separately from JS heap. Try 1080p Balanced on an RTX 2060-class device, then the two other graphics modes; a future target is stable 60 fps, not a measured claim.
- Verify cold start, sound levels, mouse capture and escape, hot-plugged Xbox controller, analog deadzone, F11, Alt-Tab, window close and relaunch. Exercise both mouse and controller menus, all fields and reversals, movement stances, calls, friendly tags, kit changes, ammunition, match conclusion, overhead view, a whole circuit including a placement game, and local save persistence after exit.
- Stop the release if any match hangs, storage unexpectedly resets, a player spawns inside a bunker or the arena cannot render. Attach raw reproduction data to the journal. Obtain a publisher identity and Windows signing process before public distribution.

## Extension points

Add layouts in `sim/field.ts` alongside the field labels in `sim/content.ts`. Preserve the first 14 home anchor identities, mirror count and lane mirroring. Update bounds in the save reader, graph cache key, layout coverage tests and tournament fixtures if increasing the layout count. Evolve the save schema with a typed migration before replacing `SAVE_KEY`. The main design priorities after native QA are human playtesting of sightlines and controller feel, stronger animation/hit registration correspondence and more diverse audio communication. Do not fork AI or physics into the renderer.
