# Marker production standard

[Before](../reports/markers/before.webp) · [Current](../reports/markers/after.webp) · [Focus view on High](../reports/markers/focus.webp) · [Angel and Mantis drafts](../reports/markers/angel-mantis-before.webp) · [New kits in play](../reports/markers/angel-mantis.webp) · [Studio workflow](ART-WORKFLOW.md)

The first three sheets show the original nine markers in saved order. The first two studio sheets use the same lighting, default hopper, Acid trim and orthographic camera. The baseline is main at `31d7fa0`. The art tool fits each subject independently, so use the game to compare apparent size. The third sheet captures right-hand focus under the field lights. Check lettering at the brightest point of the reflection as well as in shade.

## Saved order and model ownership

Career files store the marker index. Keep slots 0–8 unchanged, Angel at 9 and Mantis S1 at 10. Vanguard S1 occupies slot 11. Reserve slot 12 for WNG Speed5. Only shipped catalog entries are valid in a save. The order and round trips are checked in `tests/career.test.ts`.

Use the shared `competitionMarker.ts` builder with `markerDesigns.ts` for Angel and Mantis. The Mantis body comes from `Mantis.ts`. The older standalone drafts in checkpoint `379f5db` lack complete loadout assemblies. [Vanguard](IMPORTED-ASSETS.md) uses a generated mesh packet. Load it before creating a range, loadout preview or match that needs it.

## What makes Cobalt work

Cobalt's identity survives at three distances. The silhouette has distinct heights and negative spaces. At loadout distance the bevels and recessed curves move highlights across the surface as it turns. At arm's length the asymmetric smoke shell, layered lid, recessed pad, fasteners and lettering are still readable. Metal, rubber, smoked plastic and cutout ink have different responses to light. The mirrored graphics, glove anchor, real size variations and cached meshes carry that work into play.

The old family used one shiny material for nearly everything, stacked ellipsoids for the loader and a single name sticker. The new family shares Cobalt's actual finish, print and batching code. Each design supplies its own elevation, relief, color treatment and monogram. Geometry remains independent of simulation stats. Four static draws plus a separate pump stroke are sufficient. Triangle counts below are measured in isolation and serve as a cost check.

| Saved kit | Baseline issue | Review cue | Triangles before → after |
| --- | --- | --- | --- |
| 0 Vector 10 | Same body as Arc and Flux | Stepped shoulders, rising V, three dark cuts | 16,848 → 19,228 |
| 1 Arc Lite | Color swap disguised the same outline | Short swept arch, light tail, saturated fade | 16,848 → 19,804 |
| 2 Flux S | Silver stripe on Vector | Long satin shell, recessed stepped channel, narrow tracing | 16,848 → 20,252 |
| 3 Whisper S1 | Detached pieces, blunt box, rectangular stripe | Soft wave and low continuous silhouette, compact rear | 13,740 → 20,028 |
| 4 X9 Poppet | Box with surface tiles and a disconnected diagonal | Faceted shoulders, staggered slashes and continuous curved line | 15,704 → 19,708 |
| 5 ’98 Cocker | Disconnected rear blocks and empty gap between stacked forms | Bridged stack, high mount, contrasting rails and heritage script | 13,860 → 21,880 |
| 6 Relay P | Same side panel and sliding block as Meridian | Compact rounded shoulders, low top, short six-rib stroke | 15,368 → 18,948 |
| 7 Meridian P | Length and color carried most of the distinction | Extended silver profile, inset tracing and nine-rib stroke | 15,712 → 20,716 |
| 8 Cobalt ’05 | Control for the art change | Preserve blue, artwork and glove-only tint. All three local WebP captures matched the baseline hashes. | 24,264 → 24,264 |
| 9 Angel | A raw artwork-scale label dominated the view. Only one metal batch and the label rendered. | Rose finish, dark wing inlay, polished upper rail, matching fan motif and a smoke shell | 1,766 → 20,172 |
| 10 Mantis S1 | Unprinted silver draft with a scaled collar, missing tank and disconnected animation | Low silver facets, swept heel, compact green-tinted shell, articulated trigger and fitted wordmarks | 6,224 → 16,348 |

The two added rows compare local drafts with the finished models. The left column of the new sheet shows Angel and the right shows Mantis. Each uses four draw calls across all three hopper sizes. Mantis retains the draft's separate trigger motion as a morph within its metal batch.

## Reference and reuse decisions

- [Arc's paintball finish gallery](https://shoparcdirect.com/pages/gallery?view=arc-customizer) and [The Foundry gallery](https://hrtacticalin.com/pages/the-foundry-custom-paintball-markers-built-to-order) informed the fade, bright trim against dark bodies, and restrained metallic options. Use exterior appearance only.
- Angel and Mantis use the supplied local designs for their base colors and outlines. [Arc’s finish archive](https://shoparcdirect.com/pages/sort-by-color) informed the contrast between polished metal, dark inlays and trim. Both emblems are original.
- [Infinite Tournament Paintball](https://store.steampowered.com/app/1341160/) and the [existing MAX'D research](../JOURNAL.md) provide the sports-game context. Keep kit identity visible during quick transitions while preserving the view of the field.
- [Poly Haven's Rubber Tiles](https://polyhaven.com/a/rubber_tiles) was a material reference. The existing seeded, seamless normal and cloth maps fit these small curved props without shipping tile seams or a new download. Use [Three.js metallic and roughness controls](https://threejs.org/docs/pages/MeshStandardMaterial.html) under the existing rig lighting.
- All new contours, vector emblems and generated lettering are project artwork. No reference meshes, brand graphics, photos, audio, game files or new dependencies were imported. Cobalt's existing art stays on Cobalt. Keep proof of rights for any future external asset before including it in the build.

## Add or revise a kit

1. Keep saved IDs stable. For a new entry append to `MARKERS` and define its intended game profile, save behavior, sound and applicable rules. For art-only work leave the simulation alone.
2. In `src/arena/markerDesigns.ts`, key a design by the catalog name. The shared recipe lives in `src/arena/competitionMarker.ts`. Author the side profile back to front using increasing stations, bottom, top and half-width in artwork space. Adjust the relief, metal, loader proportions and outline. Keep the origin, gloved hand contacts and independently moving `stroke`. Use the shared forms until the reference actually requires custom geometry.
3. Draw an original monogram in `markerLivery.ts`. Fit both faces with `printSheet`. Scale graphics from the same mount and sections as the surface. Use `markerStudio.ts` to merge by finish and convert coordinates once. Keep the `livery` transform independent so left-hand text reads correctly. If adding source files, include them in `tools/art/catalog.ts` for cache invalidation. A changed profile must refresh the studio images and any requested GLB. Rerun unchanged to check the cache.
4. Run `npm run test:marker-art -- --glb`. The check runs even with a warm render cache. It checks all sizes and colors for finite geometry, duplicate metal shapes, material separation, shared resources, independent pump poses, size ordering and palette changes. The current review ceiling is 25,000 triangles per prop, near the Cobalt reference. The optional export reopens each generated GLB and checks bounds, triangle and base-map counts.
5. Inspect all three views in `out/art/index.html`. Reject floating forms, clipped or reversed wordmarks, featureless rear faces, flat highlights and variants distinguishable only by paint. Check the actual loadout, range, focus, both hands, reload, pump extremes and a match on the built offline game. Verify the whole scene against the browser budget. Hardware High and physical controller checks require their own evidence.

Slots 9 and 10 retain the timing, movement and spread of the drafts. Both are player choices in open formats. The existing ten bot assignments stay fixed so the seeded league and old replays keep the same simulation inputs.

## Motion, audio and field distance

The old family used one linear 95 ms kick and identical camera-side handling. Sound pitches already varied, but near-field accents used just two delays. The shared camera response stays in place. Per-kit changes live on the secondary view model, nearby athletes and the audio bus.

| Kit | Presentation target |
| --- | --- |
| Vector 10 and Cobalt ’05 | Same balanced response, with a short audible click and controlled return |
| Arc Lite | Low inertia, quick lift and light, bright attack |
| Flux S | Restrained lift and a longer settling time between shots |
| Whisper S1 | Smallest displacement, softer attack and short return for the fastest cadence |
| X9 Poppet | Fast upward pulse and a more pronounced settling motion |
| ’98 Cocker | Weighted movement with a delayed second sound |
| Relay P | Light, higher-pitched articulation with the shorter manual cycle |
| Meridian P | Deeper sound, longer displacement and slower manual cycle |
| Angel | Rose kit with the familiar balanced tone and a shorter return to suit its faster cadence |
| Mantis S1 | Light lift, bright attack and independent trigger travel during focus and replay |

In `src/markerFeedback.ts`, add an entry by catalog name or alias an existing response. Keep the return within the automatic shot interval. Use the simulation's shot timestamp so a replay can seek into a pulse. The short kick and return curve is sampled directly. Turn lag and start/stop weight adapt the existing [damped motion technique](https://theorangeduck.com/page/spring-roll-call). The support glove releases and regrips on normalized reload progress. The original game clock controls ammo, stroke and readiness. The Mantis trigger follows the positive part of the shot curve on each model instance. Focus reduces overall movement and leaves the trigger pose intact. Keep optional camera motion off when checking drift and kick suppression.

On the field, accelerated High uses the full kit near the camera. Lower detail uses a single batch derived from the side elevation, loader and color, with a simplified Cobalt profile. The art check compares the bounds and limits the distant copy to 500 triangles. Inspect the change of distance as well as the detailed model.

### Catalog acceptance run

Each report identifies its offline build by SHA-256. The Edge reports predate Vanguard. The JSON `preset` field records the saved preference. SwiftShader runs at Performance quality under the [adaptive renderer](../src/arena/glprobe.ts), even with Balanced selected. Each run used a fresh save, a 1280 × 720 viewport and seed 8119. Each kit took a turn in the range and finished a single-point Quick Match. Each session retained its results after reopening the game.

| Client | Range passes | Completed matches | Peak draws | Peak triangles |
| --- | ---: | ---: | ---: | ---: |
| [Chromium, SwiftShader, Performance fallback](../reports/markers/playtest.json) | 12 | 12 | 94 | 116,044 |
| [Edge, RTX 2060, Balanced](../reports/markers/balanced.json) | 11 | 11 | 105 | 156,290 |
| [Edge, RTX 2060, High](../reports/markers/high.json) | 11 | 11 | 201 | 422,436 |

The peak columns show independent maxima sampled during live play. High includes the shadow passes. The offline software tournament and the software catalog run retain their 125-draw, 120,000-triangle ceiling. Hardware runs include additional field detail. The ten original role assignments remain unchanged. Keep Cobalt in the full match test when changing any common geometry.

With seed 8119 and the same loadouts on hardware Balanced, Vector 10 (Shift 160) and Cobalt ’05 (Mini 100) matched the control build from main at `fdfb0a1`. Vector peaked at 102 draws and 151,254 triangles and Cobalt at 102 draws and 156,290 triangles on both builds. The new kits peaked at 153,640 triangles for Angel and 148,374 for Mantis S1. These are scene measurements for the sampled matches. They do not establish frame rates on other devices.

The [rig samples](../reports/studio/animation.json) cover the current catalog. The 108 league match records at seed 8200 matched the [baseline](../reports/league.json) across 263 points. These checks cover simulated outcomes and browser behavior. A physical gamepad, speaker playback and player preference need separate evaluation.

### Repeatable checks

- Run `npm run test:animation` for tick-aligned poses in the real renderer. Check impulse travel, motion-off behavior, near and distant selection, synchronized pump travel, support release and return, and a clear center ray in both hands.
- Build with `npm run build`, then run `npm run test:markers`. The test opens the actual file offline, cycles the range, samples post-limiter audio and checks the scheduled marker tone. It equips each kit, reloads the save, changes hopper and color across the suite, starts a single-point Quick Match and checks the result and persisted game count. Screenshots are under `out/marker-play`. Keep the [software report](../reports/markers/playtest.json) with the build hash.
- On Windows with accelerated Edge, run `npm run test:markers -- --gpu-balanced` for [hardware Balanced](../reports/markers/balanced.json) and `npm run test:markers -- --gpu` for [High](../reports/markers/high.json). Both refuse software graphics and preserve their own screenshots in `out/marker-play-balanced` and `out/marker-play-high`. High includes dynamic shadows and nearby detailed kits.
- Run `npm run verify:full` for the complete software suite. Keep the timed tournament run isolated. Review captures separately for aesthetics and play by hand for subjective feedback. The tests observe browser output and cannot establish hardware controller feel or speaker quality.
