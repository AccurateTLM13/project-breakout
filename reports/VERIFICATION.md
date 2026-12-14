# Verification report / Project Breakout 1.0.0 candidate

See the [current studio build report](studio/README.md) for the Windows package, replay, game rules, test results and hardware samples.

For the December 2026 graphics pass, see [the renderer checks](graphics/README.md), [the interactive comparison](graphics/compare.html) and [the Windows GPU samples](graphics/hardware.json). The original candidate results below are historical. The browser, controller and league harnesses refresh their JSON files on each successful run.

## Verdict

The same match engine ran in Node, an offline Chromium game client and the Linux build of the desktop shell. The test client completed a Cup match with the other fixture resolved and reloaded qualifying results. The portable Windows x64 archive was assembled and validated structurally. This is **not** a native Windows hardware sign-off. See [limitations](../docs/LIMITATIONS.md) and the [acceptance checklist](../docs/DEVELOPMENT.md).

## Rules and stability

`node --import tsx --test tests/simulation.test.ts`: **14 passing, 0 failing**. See `regression.tap`. Coverage includes sub-tick hits, a miss, ordering against cover, drag and drop, wedge and can profiles, sprint and stance transitions, obstructed lean, boundary clamps, paths to both sides of every layout and reversal, slide clearance, contact occlusion and expiry, call orders, hand and pod transitions, count-in, buzzer, timer, terminal score, deterministic replay, a four-fixture save round trip, friendly paint, practice and stick normalization. The season regression forces clean point-end conditions to isolate ranking and storage; it does not represent four human-played matches.

`npx tsx tests/league.ts 108 8200` on Linux x64, Node 20.20.2, two logical CPUs. No rendering. All **108/108** race-to-two AI matches terminated within the rules bound. Seeds 8200 through 8307 span three fields, both lane orientations, four breakout presets, three opponents and three difficulty values. There were **263** scored points and 375,455 ticks including countdowns. See `league.json` for the unsummarized matches, point reasons, scores and timing.

| Observation | Recorded value |
| --- | ---: |
| Simulated live time | 5,468.58 s |
| Elimination / buzzer points | 234 / 29 |
| Shortest / median / longest live point | 10.38 / 19.42 / 58.07 s |
| Average live point | 20.79 s |
| Raptors wins at Club / Open / Pro | 25 / 16 / 9 of 36 per setting |
| Paint emitted / maximum concurrently active | 57,552 / 23 |
| Opponent tags / friendly tags | 1,806 / 66 |
| Completed pod changes | 52 |
| Assigned routes / recorded arrivals | 6,092 / 5,259 |
| Reposition choices / covering-fire intent ticks | 3,393 / 25,297 |
| Visible / occluded perception checks | 136,918 / 741,395 |
| Home radio messages | 2,173 |
| Wall time / process CPU | 13.71 / 13.24 s |
| Throughput | 27,394 simulation ticks/s |
| Process peak resident set | 111,804 KiB |
| Starting / ending used JS heap | 7,623,592 / 25,175,720 bytes |

The runner checks concurrent paint and format bounds, samples finite coordinates, ammunition, pods, footprint clearance, live totals and ball validity every 12 live ticks, and asserts per-match score and point consistency. The batch did not naturally exercise a timeout. There are explicit clock tests. Arrivals are not a path success rate: a tag or point end can interrupt any route. Covering intent is a decision counter, not measured suppression efficacy. A difficulty gradient is visible; this is not a test against professional human players. The end heap includes accumulated report data, six layout caches and garbage pending collection. This is not a long-duration leak study.

## Rendered client

`node tests/browser.mjs` opened the **built local document with networking disabled** in Playwright Chromium 160.0.8195.19. It exercised guide and menu navigation, callsign editing, a hopper and color selection, save reload, field reversal, a route change, a Cup fixture, pause and resume, mouse paint, keys for movement, hand swap, a lane call, a snap, reload request, Tab scoreboard and a change of plan before the second point. It captured gameplay and results. The last run ended 2:0 against Havoc; the other pair ended 1:2. The player received 140 XP. A reload showed qualifier two with both scores. Zero page or console errors were collected. See `browser.json`. This test's player slot was driven by timed UI inputs, not the bot controller; the final run's personal tag count was zero. The match seed was fixed but real-time control timing and thus outcomes vary. Run data is not a deterministic movie.

| CPU-rendered WebGL2 sample | Recorded value |
| --- | ---: |
| Viewport / internal resolution | 1280x720 / 760x428 |
| Live requestAnimationFrame intervals | 327 |
| Measured intervals combined | 29.399 s |
| Mean / median interval / p95 interval | 11.12 fps / 83.4 ms / 116.6 ms |
| Peak recorded color draw calls / triangles | 137 / 107,082 |
| Renderer JS heap used / allocated | 12,479,684 / 15,515,648 bytes |
| Array/backing storage snapshot | 18,544,594 bytes |

This host has no GPU device. The driver was ANGLE Vulkan SwiftShader (Subzero). **11.12 fps is slow for competitive play.** This is a software fallback measurement, not an RTX 2060 estimate. Samples exclude pauses, menus and countdown, include capture overhead, and measure animation callback intervals, not GPU-present timestamps. Memory is a CDP heap snapshot after play, not GPU memory or total browser resident size. No VRAM or hardware controller latency numbers are inferred. An earlier, contended software run prompted reduced sampling on low-core machines, simpler software shadows and texture filtering. Results from different input timing and CPU contention are not a controlled speedup comparison.

`node tests/controller.mjs`: offline synthetic standard gamepad. Menu, guide, practice, hand change, fire, reload, pause, leave confirmation, spectating, overhead and cycling passed. The sample showed 151 balls after firing from 160 and a return to 160 after reloading. See `controller.json`. Not a device test.

## Desktop and distribution

`tests/shell.mjs` ran the local `out/app` with matching Electron 45.7.0 for Linux under Xvfb, using a fresh profile. It reached live play via keyboard, captured the pointer, fired down from 160 to 152, paused and found no Node globals in the page. No errors were collected. This test uses a headless-host sandbox exception; those flags are not shipped. See `desktop.json`.

The Windows runtime checksum was matched to the official release. `tools/release.py` checks zip CRCs, PE AMD64 headers, the runtime support files and byte equality of the packaged game page and main process against local sources. These checks alone do not certify application launch. The `public/downloads/*.sha256` sidecars refer to the individual archives. The code was also checked with `npx tsc --noEmit` and bundled with `npm run build`.

After the timed runs, the stylesheet scan was scoped to the source tree to stop documentation edits changing bundle bytes. Compared with the timed candidate, this removed seven unused CSS utilities and changed no JS or other page bytes. Rebuilt, retested the final page offline through title, preferences, playbook, active input, paint and pause, and rechecked the extracted archive. `screens/release.jpg` is the title from that run. The final Windows archive is 160,932,018 bytes; SHA-256 `0708053d52a4f044e2bd80d1401425848da32be162bf76e9d00e5d172746001d`.

An extra OS-compatibility probe used the extracted candidate executable in Wine 8, not a real Windows installation. Wine stopped on exception 0x80000003 before an interactive application appeared. For comparison the untouched stock Electron runtime, without any game payload, also failed with the same exception at the same address (0x14002EC14). This unsupported path is not a pass. Native Windows launch and target performance remain open.

## Inspected captures

`screens/home.jpg`, `setup.jpg`, `countdown.jpg`, `point.jpg`, `result.jpg` and `standings.jpg` come from actual menu and match sessions. `broadcast.jpg` is the spectator path. Other UI captures show development checks. `tests/render.mjs` instead draws five controlled camera checks with no HUD: `break.jpg`, `angle.jpg`, `top.jpg`, `push.jpg` and the explicitly posed `athlete.jpg`. They are useful for inspecting models and paint, not evidence that a player achieved a tag. The first viewport was checked at phone and desktop sizes. UI and scene inspection drove the equipment framing, staggered starting positions, texture and overhead legibility changes described in `JOURNAL.md`.
