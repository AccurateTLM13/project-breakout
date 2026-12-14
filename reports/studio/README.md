# Project Breakout / Studio build review

[Compare field captures](compare.html) · [Replay from the sideline](high/replay.jpg) · [Overhead routes](high/replay-overhead.jpg) · [Art and prompt](ART.md)

December 12, 2026. Local Windows x64 and WebGL 2 build. The comparison uses captures through the same offline menus at similar live times. Athletes and game clocks can differ between frames.

## Play the revision

Open the local [web build](../../dist/index.html) or extract the entire [Windows archive](../../public/downloads/Breakout-Windows-x64.zip) and start `Breakout/Breakout.exe`. The app is unsigned. Settings → Rendering → High enables moving athlete shadows, detailed nearby markers, grass and airborne dust on supported GPUs.

Try Quick Match → Switchyard → Pump 10 → Single point. Choose **Replay point** at the whistle. Jump between highlights, change playback speed, scrub backward or select a player in the overhead view. This recording lasts until the next point or exit. Replay audio includes crowd ambience and tag cues.

## Changes that affect a point

- Athletes accelerate, brake, change direction and carry momentum through slides. A six-bone leg skeleton drives planted feet, knee direction and boot recovery. The first-person model responds to changes of speed. The camera, players and paint interpolate between simulation ticks.
- Paint released on an obstructed side contacts the bunker. Cover also shields the player from pressure caused by nearby passes. The authoritative collision model remains a set of swept volumes.
- Both teams choose commands from the same starting positions each tick. Bots can reserve distinct cover, pair up for a short push, and shift to the other side after a quiet peek. Team calls have visible, short-lived field markers.
- The venue selector and 3D field share three new skylines. The accelerated renderer adds spectators who react to tags. Nearby athletes on High carry their equipped model. Other distances and graphics options retain lighter models.
- Web Audio adds separate marker voices, footfalls, sliding, surface-sensitive impacts, stereo reflections, a reactive synthesized crowd and peak compression.
- A second Cup match runs in slices during the player's fixture. The bracket and rewards now reach the save together. Closing a replay cannot apply another result.

## Evidence

| Check | Observation |
| --- | --- |
| [Unit tests](unit.tap) | 29 passed. Includes replay isolation, blocked releases, interrupted Cup processing, pump input and career progression. |
| [League](../league.json) | 108 seeded matches, 263 points, 391,425 ticks, 200 eliminations and 63 buzzers. Median point duration was 21 seconds. |
| [Movement](animation.json) | 274 simulation ticks across five poses with two presentation samples per tick. All matrices were finite. Drift stayed below .001 units across 116 consecutive planted-foot comparisons during a straight sprint. |
| [Cup in Chromium](../browser.json) | Three points, a 2–1 win, both fixtures present after reload. SwiftShader peaked at 88 draw calls and 114,550 triangles. Software rendering at 760 × 428 averaged about 9 FPS and is unsuitable for competitive play. |
| [Standard controller mapping](../controller.json) | Synthetic input covered menu navigation, controls, a drill, pause and spectating. |
| [Windows package](windows.json) | Playwright launched the extracted executable in an isolated profile on Windows. Pointer lock, play, firing, pause, resume, replay and one saved result passed. |
| [Software](balanced/results.json) and [accelerated](high/results.json) gameplay | Both completed the pump tests, replay navigation, selection from ten distinct overhead targets, and Limited 30 depletion. A nonzero signal reached the Web Audio meter in each run. |
| [Hardware sample](gpu/hardware.json) | See the short presentation measurements below. |

The first software-rendered Limited 30 run on this revision [ended with the player tagged after 20 shots](limited-interrupted.jpg). Waiting for a screenshot before starting input shifted the sequence of play. At the same seed starting on tick 115 left 10 paintballs, while a held input at the horn depleted all 30 before the player was tagged. The browser test now checks the full starting supply during countdown and begins holding the input before play. The game still ignores firing during countdown.

### Presentation timing

Windows, headless Edge 159, GeForce RTX 2060, 1920 × 1080 viewport. Each preset received a separate 6.5-second sample from Quick Match → Spectate, seed 8244. The harness measured animation frame callbacks. A 144 Hz ceiling limits comparisons. It cannot establish sustained gameplay frame rate, input latency, GPU time or long-session stability.

| Preset | Internal image | Mean FPS | 95th percentile interval | Worst interval |
| --- | --- | ---: | ---: | ---: |
| [High](gpu/High.jpg) | 1920 × 1080 | 144 | 7.1 ms | 7.2 ms |
| [Balanced](gpu/Balanced.jpg) | 1920 × 1080 | 144 | 7.0 ms | 7.2 ms |
| [Performance](gpu/Performance.jpg) | 1120 × 630 | 144 | 7.0 ms | 7.4 ms |

The final full run passed type checking, unit tests, the league, production build, Cup and controller checks before the timed Limited 30 failure described above. The affected browser suite was rerun separately on both renderers after correcting its input timing. The executable and web bundle were unchanged.

### Paint economy

| Format | Points | Paintballs per point, both teams | Tags per 100 paintballs | Buzzer wins |
| --- | ---: | ---: | ---: | ---: |
| Open | 66 | 186.9 | 3.6 | 8 |
| Pump only | 69 | 45.0 | 15.6 | 16 |
| Pump 10 | 66 | 43.7 | 15.4 | 25 |
| Limited 30 | 62 | 62.8 | 11.3 | 14 |

These are descriptive results from AI matches. Seeds, teams and layouts vary. The league recorded 1,814 support assignments and 1,372 side changes. Whether those actions feel believable and whether the formats are fair require human playtests.

## Reproduce

```powershell
npm.cmd run verify:full
node tests/animation.mjs
node tests/pump.mjs --gpu
node tests/graphics.mjs dist/index.html reports/studio/gpu
python.exe tools/release.py windows
python.exe tools/release.py inspect
Expand-Archive -LiteralPath public/downloads/Breakout-Windows-x64.zip -DestinationPath out/windows-smoke
node tests/shell.mjs out/windows-smoke/Breakout/Breakout.exe --packaged
```

Use a fresh extraction directory. For prerequisites see the [development guide](../../docs/DEVELOPMENT.md). The browser bundle, desktop staging and extracted HTML share SHA-256 `29a6ee8f8557aa3d0df23e9b8f97087770ada3792c79f5d0dba47bc164ad9de6`. The [archive checksum](../../public/downloads/Breakout-Windows-x64.sha256) covers the entire ZIP.

## Remaining production work

The project remains an offline solo sports game. The largest visual gaps are the stylized procedural bodies, glove contact, upper-body transitions and repeated stadium architecture. A production character pipeline needs authored meshes and clothing, full-body animation, and contact and clipping review across every stance and kit. The sound team would still need field recordings, a final mix and listening tests. The animation test covers a straight run, without cutting or collisions. No sustained hardware soak, physical controller certification, external playtest, platform certification, signing or distribution was performed. See [known limitations](../../docs/LIMITATIONS.md).
