# Project Breakout graphics review

[Compare the two renderers](compare.html) · [See the High screenshot](High.jpg) · [Inspect the hardware results](hardware.json)

## What changed

The field, view model and sky share a late-afternoon sun direction. High uses moving shadows, a synthetic HDR reflection environment, textured kit and field materials, wet paint highlights, wind, airborne dust and individual grass blades near the camera. Balanced refreshes stadium shadows on changes to the render configuration. The UI remains at window resolution. Software rasterization on Balanced and Performance uses simplified materials. The original collision volumes, rules and controls remain independent of these effects.

## Matched views

The five pairs in `previous/` and `current/` use the same simulation and camera harness, seed 8244, High at 1200 × 720, rendered in headless Chromium with SwiftShader. The previous views use the renderer saved before this work. The current views use the revised renderer. The player close-up places two athletes explicitly. The other views follow the simulation at ticks 25, 78, 180 and 315. Cosmetic paint variation is independent of the match seed.

## Hardware sample

On December 12, 2026, `node tests/graphics.mjs` opened the built file offline in headless Edge 159.0.4402.55 on Windows with an NVIDIA GeForce RTX 2060, driver 621.24, ANGLE Direct3D 11. It changed the preset in Settings, started Quick Match in Spectate and sampled animation frame intervals for 6.5 seconds per mode. Each mode used a fresh profile context and a 1920 × 1080 viewport. Screenshots were taken after measurement.

| Preset | Drawing buffer | Frames | Mean FPS | 95th percentile | Longest frame |
| --- | --- | ---: | ---: | ---: | ---: |
| [High](High.jpg) | 1920 × 1080 | 930 | 142.9 | 7.0 ms | 48.6 ms |
| [Balanced](Balanced.jpg) | 1920 × 1080 | 937 | 144.0 | 7.0 ms | 7.1 ms |
| [Performance](Performance.jpg) | 1120 × 630 | 937 | 144.0 | 7.0 ms | 7.2 ms |

High submits additional shadow and grass geometry. Its sample peaked at 184 draw calls and 230,032 triangles. The existing tournament budget applies to the Balanced software run. High had a 159.7 ms outlier in an earlier build. The final build initializes paint instance colors before play so the first volley uses the existing shader variant. One repeat cannot establish how frequently a hitch will recur.

These short browser samples measure frame callbacks and include the browser refresh limit. They do not establish sustained FPS, GPU execution time, input latency, packaged Windows performance or physical controller compatibility.

## Interactive checks

A separate offline Quick Match on the same GPU retained High across reload, captured the pointer, went from [countdown](Start.jpg) to [live play](Live.jpg) and displayed 154 of 160 paintballs after movement and firing. Switching High → Balanced → High through pause and resume produced no console or WebGL errors.

The [offline tournament](../browser.json) passed the existing 125-call and 120,000-triangle limits on Balanced with 116 calls and 112,836 triangles at peak. SwiftShader averaged 10.88 FPS at 760 × 428. This remains slow even with the cheaper software materials. The [synthetic controller checks](../controller.json), 21 unit tests, type checks and [108 simulated matches](../league.json) also passed. The staged desktop page matches the tested web build byte-for-byte. The Windows executable was not packaged or run for this pass.
