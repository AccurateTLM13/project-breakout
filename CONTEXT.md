# Project Breakout — domain glossary

Terms as used in code and docs. Simulation terms follow `docs/DESIGN.md` / `docs/ARCHITECTURE.md`.

- **Match**: one fixture (quick, cup or practice) of points to a race target, owned by `src/sim/match.ts`. Seeded; the same `step` drives play and headless simulation.
- **Point**: one scoring unit, from count-in (`ready`) through `live` to `point`/`final`.
- **Tick**: one fixed 1/60 s simulation step.
- **Effects**: one-tick events emitted by a step (`shot`, `pump`, `load`, `out`, `call`, `paint`); consumed by Play immediately after each step.
- **Presentation snapshot**: plain structural HUD/result state built by the Play module from a live Match (`HudSnap` / `ResultSnap` in `src/ui/Hud.tsx`). Play compares signatures and re-renders React only when the snapshot changes.
- **Fast lane**: HUD DOM nodes (field labels, meters, stance/kit text, incoming overlay) written directly by the Play tick outside React renders (`FastHud` in `src/ui/Hud.tsx`).
- **Other fixture resolution**: the parallel Cup fixture simulated after the player's match (`CupResolution` in `src/sim/career.ts`), advanced in time-sliced `step(budgetMs)` calls; the synchronous `complete()` is the run-to-completion equivalent.
- **Input bindings**: one physical pad sampler (edge detection) in `src/input.ts` feeding two binding tables — gameplay keys for play, nav codes for menus. Queued edges are cleared when a consumer primes/enters, so a button held at context entry never fires stale.
- **Bunker identity**: stable `key` slug on every bunker in `src/sim/field.ts` (authored name, unaffected by lane flip; mirrors carry `-away`). Routes still index the layout array, but stance (`stance`) and spawn (`spawnOf`) derivations live only in the field module; `SELECTABLE_HOME` is the selectable-anchor count.
- **Outcome**: plain read model of a Match result (`Match.outcome()` in `src/sim/match.ts`) consumed by career recording and the results snapshot. Match `spec` is readonly and owned by the Match (routes copied on construction, replaced via `setRoutes`).
- **Tactics context**: the declared subset of Match that bot tactics may touch (`TacticsContext` in `src/sim/tactics.ts`).
- **Daily Breakout**: one deterministic fixture per local calendar day. `src/sim/daily.ts` owns the date key, hashed plan, setup and pure streak reducer; `src/ui/dailyStore.ts` owns the localStorage edge. `MatchSpec.mode` is `daily` and `MatchSpec.daily` carries the day string.
- **Venue cache**: built-once Three.js geometry/materials/textures shared across matches (`share()` in `src/arena/model.ts`; `disposeScene` skips shared assets). Stadium templates key by layout field array (WeakMap), layout id + detail (surrounds), and fixed assets; athlete parts by trim variant; marker builds by gear. Arena construction time is exposed as `dataset.build` for harnesses.
- **Marker suite**: eleven entries in `MARKERS` (`src/sim/content.ts`). Saved indices 0–5 select the original speedball kits and 6–7 select Relay P and Meridian P. Cobalt ’05 at 8 uses Vector 10 handling and a custom mesh in `src/arena/Cobalt.ts`. The loadout, first-person rig and nearby athletes on hardware-accelerated High share catalog meshes through `src/arena/Marker.tsx`. Angel and Mantis S1 occupy 9 and 10. The ten profile-based kits use `src/arena/markerDesigns.ts` and `src/arena/competitionMarker.ts`. Mantis adds its own silver sculpt in `src/arena/Mantis.ts`. Distant players use a simplified rig for the equipped kit. Presentation timing and sound live in `src/markerFeedback.ts`.
