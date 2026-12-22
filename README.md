# Project Breakout

**Contributors and agents** — Read [AGENTS.md](AGENTS.md) and [DEPLOYMENT.md](DEPLOYMENT.md) first. Start from `origin/dev`. Promote through staging (private alpha) to main (public).

**Public alpha:** [play in a desktop browser](https://accuratetlm13.github.io/project-breakout/) — no account, no install, progress saves locally. This is an original sports game with AI competition, not network multiplayer or an official league product.

![Main menu](reports/screens/home.jpg)

![Daily Breakout setup](reports/screens/daily.jpg)

## What is in this alpha

- **Breakout Cup career.** Three qualifiers, a championship and a third-place match, with a persistent callsign, squad growth, record and trophies. Start a new season without losing the roster.
- **Daily Breakout.** One deterministic fixture per local day: fixed field, rival, rules and seed. Replay it to beat your best and build a streak. No login and no server.
- **A real match, not a score calculator.** Fixed-step 5v5 speedball with breakouts, roles, paint arcs, pumps, limited paint, bot perception, live calls and point replays.
- **Portable career file.** Export and import the save from Settings, so a browser change or a wiped profile does not erase the career.
- **One honest limitation:** this is a desktop-input alpha. It needs a keyboard and mouse or a standard gamepad, and it is not online multiplayer. See [release boundaries](docs/LIMITATIONS.md) and the [multiplayer boundary](docs/MULTIPLAYER.md).

Playtest reports are welcome through [GitHub Issues](https://github.com/AccurateTLM13/project-breakout/issues/new?template=playtest.yml). The public game sends no ads or third-party analytics. It counts visits and competitive match starts/finishes (Quick Match, Daily Breakout and Tournament; Range, Practice and Watch excluded) through an aggregate, identifier-free beacon (disabled in the standalone build, on the GitHub mirror and on alpha). These are unauthenticated coarse traffic signals that automated requests can inflate; see the [delivery architecture](docs/ARCHITECTURE.md#delivery-builds-and-caching) and the [privacy notice](site/privacy.html).

## Launch

1. Open the [public alpha](https://accuratetlm13.github.io/project-breakout/) in a desktop browser with WebGL 2. The first visit offers a 60-second briefing and a direct route into the Cup. The public build is web-only: the original Windows/Electron packaging is not part of this Pages artifact. No Node install, account, subscription or online connection is needed to play.
2. Choose **Quick Match**. Set the field, opponent, difficulty and point target or keep Club defaults. Pick a breakout or reassign a teammate's route in the diagram. The white numbered route is the selected player. Choose **Start match**. **Spectate** instead puts bots in all ten slots.
3. The horn starts the point. Tag every rival or reach the center buzzer at their end. One direct hit, including friendly paint, puts you out for the point. If tagged, follow a live teammate. Select a different breakout or go straight into the next point. The default is race to two.
4. **Tournament** is the saved Breakout Cup. There are three qualifying fixtures, then either the championship or a third-place match. Progress, callsign, team attributes, record, settings and gear save locally. Use **My Team** to edit your callsign and view the roster. **Practice** offers a 90-second moving-target drill without return fire.

The public alpha also exposes **Settings** for save export/import and a playtest report link. For a development server use `npm ci` then `npm run dev`. `npm run build` produces the self-contained offline single file (`dist/index.html`); the hosted modular build (small HTML shell + hashed assets) is `npm run build:site-play` (writes `site/play/`) or `npm run build:web` (writes `dist-web/`). This is a desktop-input game. In constrained embedded views, a desktop browser is the supported environment.

### Marker catalog

[Compare the original nine kits](reports/markers/after.webp), [see Angel and Mantis S1](reports/markers/angel-mantis.webp), [inspect Vanguard S1](docs/IMPORTED-ASSETS.md), or read the [marker production and playtest guide](docs/MARKER-STANDARD.md). The loadout, first-person view and nearby athletes on accelerated High share the detailed models. Lower settings and distant athletes use silhouettes derived from the same profiles.

### Cobalt ’05

Choose **My Team → Loadout → Marker → Cobalt ’05 → Equip**. Drag the preview to see the reverse side or choose **Test at range**. The blue finish stays fixed while the color chips change your gloves. All three hopper sizes work. Cobalt uses Vector 10 handling and audio.

The [model preview](reports/cobalt/hero.png), [Windows match capture](reports/cobalt/windows-high/match.jpg) and [Blender-compatible GLB](reports/cobalt/Cobalt-05.glb) show the default hopper. The game builds the mesh from [Cobalt.ts](src/arena/Cobalt.ts). The GLB is an export for editing and review.

For future art passes, see [Build and review game assets](docs/ART-WORKFLOW.md). Run `npm run art` for a local review sheet at `out/art/index.html` or `npm run art -- cobalt-05 --glb` for one model.

### Pump and limited-paint games

For this local build, open **[dist/index.html](dist/index.html) → Quick Match → Game**. Try **Pump 10** on **Switchyard** with **Meridian P** for tighter grouping, or **Relay P** for a faster cycle. Quick Match and Practice marker changes apply to that session. Use **My Team → Loadout** to keep a marker across sessions.

| Game | Markers | Paint per player per point |
| --- | --- | --- |
| Open | All markers | Hopper plus three pods |
| Pump only | Both pump models | Hopper plus three pods |
| Pump 10 | Both pump models | 10 balls, no refills |
| Limited 30 | All markers | 30 balls, no refills |

Pump markers require a new press for each shot. After firing, release and tap **V**, **middle mouse**, or **D-pad right**. Wait for the cycle meter to finish. A wide reticle indicates greater spread. Stop and focus to steady it. When paint runs out, you can still call a lane or win at the buzzer.

Switchyard has two midfield gates, High Desert has low cover and long open lanes, and Timberline has a crowded center and two outside rails. All six courses can be flipped. The Cup retains the original schedule and Open rules.

### Review a point

Choose **Replay point** at the break or the final score. The default follows the deciding play from the sideline at half speed. Scrub to any moment or jump between tags. Cycle the camera for the player's view or the overhead board. In overhead, team colors trace the last three seconds of movement. Click a number to follow that player. Choose **Close replay** or press **Esc** to return to the result.

Playback lasts until the next point or match exit. Replays are held in memory and have no effect on XP or tournament scores. See the [build notes and test evidence](reports/studio/README.md).

### Graphics

Compare [the new venue art](reports/studio/compare.html) with the previous build. For the earlier renderer pass, open [the before and after comparison](reports/graphics/compare.html) locally. Drag the divider or use the arrow keys to compare five views of the same simulation in High.

Choose **Settings → Rendering → High** for moving player shadows, nearby grass blades and backlit dust. Balanced keeps the updated field and uses cached stadium shadows. Software rendering uses lighter materials in Balanced and Performance. Camera motion controls view sway, flag motion and dust. Restart the match after changing presets to apply antialiasing.

## Controls

| Action | Keyboard and mouse | Xbox standard layout |
| --- | --- | --- |
| Navigate, select, back | Arrows, Enter, Esc | D-pad or left stick, A, B |
| Menu guide / settings | C / O | View / Y |
| Move / look | WASD / mouse | Left / right stick |
| Sprint | Hold Shift while moving | Hold left stick click |
| Crouch / slide | C / press C while sprinting | B / press B while sprinting |
| Dive | Space | A |
| Snap left / right | Hold Q / E | Hold LB / RB |
| Shoot / focus | Left / right mouse | RT / LT |
| Cycle a pump | V or middle mouse | D-pad right |
| Switch hand / reload | F / R | Y / X |
| Call the aimed lane | G | Right stick click |
| Call push / hold | 1 / 2 | D-pad up / down |
| Scoreboard | Hold Tab | Hold View |
| Cycle spectator | Left / right arrows | D-pad left / right |
| Pause | Esc or P | Menu |

Click the field to retry pointer capture. Arrows and J are fallback look/shoot inputs. F11 toggles the desktop window's fullscreen state; Alt+F4 exits. A scoreless exit before the final result does not record the match. The first user gesture enables audio. If graphics stutter, try **Settings > Rendering > Performance** and restart the match.

![Start box](reports/screens/countdown.jpg)
![Live point](reports/screens/point.jpg)

## Project map

| Artifact | Path |
| --- | --- |
| Release downloads produced locally by packaging (not in the Pages artifact) | `public/downloads/Breakout-Windows-x64.zip`, `public/downloads/Breakout-Source.zip` and `.sha256` files |
| Game design, format and progression | [docs/DESIGN.md](docs/DESIGN.md) |
| Engine boundaries, AI and data flow | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Future online seam (no sockets implemented) | [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md) |
| Decision journal and research | [JOURNAL.md](JOURNAL.md) |
| Reproduction, packaging and recovery | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) |
| Incomplete and unverified capabilities | [docs/LIMITATIONS.md](docs/LIMITATIONS.md) |
| Simulation and performance findings | [reports/VERIFICATION.md](reports/VERIFICATION.md) |
| Delivery measurement baseline/reference/current | `reports/perf/baseline.json`, `reports/perf/reference.json`, `reports/perf/current.json` |
| Raw evidence and screenshots | `reports/league.json`, `reports/regression.tap`, `reports/browser.json`, `reports/controller.json`, `reports/desktop.json`, `reports/screens/` |
| Game source | `src/App.tsx`, `src/sim/`, `src/arena/`, `src/ui/`, `src/input.ts`, `src/sound.ts`, `src/art/` |
| Deployment surfaces (landing vs `/play` vs private alpha), branches, deploy recipes | [DEPLOYMENT.md](DEPLOYMENT.md) — read before hosting/build-flag changes |
| Desktop shell, release tooling, tests | `desktop/`, `tools/release.py`, `tests/` |

## Technology and assets

Godot was preferred but unavailable in the required React/Vite environment. This release uses TypeScript, Three.js, React, Tailwind and a portable Electron runtime. The same fixed-step rules power both interactive clients and the headless league harness. No hosted gameplay services, accounts, third-party analytics or external AI calls are used. Daily Breakout is derived from the local calendar and a hash, not a server clock. The five original, generated source JPEG plates in `src/art/` (with WebP delivery encodes beside them) supply the cover, turf, background horizon, crowd and venue atlas; the private alpha uses the same venue atlas for three more skylines. Geometry, marks, effects, skins, animation and synthesized audio are authored in this repository. Fonts are Barlow and Barlow Condensed via Fontsource; icons use Lucide and custom vectors. See `THIRD_PARTY.txt` plus the notices in the Windows folder.

## Quick verification

```sh
npm ci
npm run verify
npm run test:delivery
npm run test:browser
npm run test:browser:web
npm run test:controller
npm run test:pump
npm run test:cobalt
node tests/imported-marker.mjs
npm run test:tabs
npm run test:import
npm run test:dailyseed
```

`verify` runs the typechecks (src + tests), both unit suites, the 108-match league and both builds. `test:delivery` rebuilds the standalone + `/play/` builds, measures cold/repeat/incremental/cumulative/warm-match wire bytes, enforces absolute ceilings, build-to-build regression budgets (with adversarial tamper tests and trusted-base reference-integrity checks) and cache/hash/standalone invariants, and runs actual successive-build entry/Arena/Replay recovery (including partial-initialization full-reload recovery), deploy-transition, rollback, save-integrity, site, pulse-storage-semantics, mirror and workflow-gate checks (details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#delivery-builds-and-caching)). The browser/controller harnesses need Playwright Chromium (`npx playwright install chromium --only-shell`) and assert draw-call/triangle budgets.

For the offline browser, controller, desktop, visual and release checks, follow [the handoff](docs/DEVELOPMENT.md). `python3 tools/release.py all` packages the current build and source, fetching the pinned Windows runtime if needed. The source archive excludes dependency caches and release binaries.
