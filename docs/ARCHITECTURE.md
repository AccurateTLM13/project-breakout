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

## Packaging and safety

Vite single-file output contains the web client, fonts, style and image data. The desktop entry opens a local document only, uses context isolation and a sandboxed renderer with no Node bridge, denies new windows and network browsing, and limits permission grants to pointer lock and fullscreen on that document. No debug or automation flags are in the release entry. `tools/release.py` uses the official Electron Windows zip pinned by SHA-256, renames the executable and companion crash library, removes the default app and installs the staged application in `resources/app`. The runtime license and Chromium notices remain alongside a collected `THIRD_PARTY.txt`.

The TypeScript entry point remains `src/App.tsx`; do not maintain an independent packaged fork. Rebuild and restage after any change. The exported Windows archive, not just the Linux staged payload, must pass `python3 tools/release.py inspect`.
