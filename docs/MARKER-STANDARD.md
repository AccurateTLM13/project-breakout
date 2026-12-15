# Marker production standard

[Before](../reports/markers/before.webp) · [Current](../reports/markers/after.webp) · [Studio workflow](ART-WORKFLOW.md)

Read the sheets left to right in saved order. Both use the same lighting, default hopper, Acid trim and orthographic camera. The baseline is main at `31d7fa0`. The art tool fits each subject independently, so use the game to compare apparent size.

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

## Reference and reuse decisions

- [Arc's paintball finish gallery](https://shoparcdirect.com/pages/gallery?view=arc-customizer) and [The Foundry gallery](https://hrtacticalin.com/pages/the-foundry-custom-paintball-markers-built-to-order) informed the fade, bright trim against dark bodies, and restrained metallic options. Use exterior appearance only.
- [Infinite Tournament Paintball](https://store.steampowered.com/app/1341160/) and the [existing MAX'D research](../JOURNAL.md) provide the sports-game context. Keep kit identity visible during quick transitions while preserving the view of the field.
- [Poly Haven's Rubber Tiles](https://polyhaven.com/a/rubber_tiles) was a material reference. The existing seeded, seamless normal and cloth maps fit these small curved props without shipping tile seams or a new download. Use [Three.js metallic and roughness controls](https://threejs.org/docs/pages/MeshStandardMaterial.html) under the existing rig lighting.
- All new contours, vector emblems and generated lettering are project artwork. No reference meshes, brand graphics, photos, audio, game files or new dependencies were imported. Cobalt's existing art stays on Cobalt. Keep proof of rights for any future external asset before including it in the build.

## Add or revise a kit

1. Keep saved IDs stable. For a new entry append to `MARKERS` and define its intended game profile, save behavior, sound and applicable rules. For art-only work leave the simulation alone.
2. In `src/arena/competitionMarker.ts`, key a design by the catalog name. Author the side profile back to front using increasing stations, bottom, top and half-width in artwork space. Adjust the relief, metal, loader proportions and outline. Keep the origin, gloved hand contacts and independently moving `stroke`. Use the shared forms until the reference actually requires custom geometry.
3. Draw an original monogram in `markerLivery.ts`. Fit both faces with `printSheet`. Scale graphics from the same mount and sections as the surface. Use `markerStudio.ts` to merge by finish and convert coordinates once. Keep the `livery` transform independent so left-hand text reads correctly. If adding source files, include them in `tools/art/catalog.ts` for cache invalidation.
4. Run `npm run test:marker-art -- --glb`. The check runs even with a warm render cache. It checks all sizes and colors for finite geometry, duplicate metal shapes, material separation, shared resources, independent pump poses, size ordering and palette changes. The current review ceiling is 25,000 triangles per prop, near the Cobalt reference. The optional export reopens each generated GLB and checks bounds, triangle and base-map counts.
5. Inspect all three views in `out/art/index.html`. Reject floating forms, clipped or reversed wordmarks, featureless rear faces, flat highlights and variants distinguishable only by paint. Check the actual loadout, range, focus, both hands, reload, pump extremes and a match on the built offline game. Verify the whole scene against the browser budget. Hardware High and physical controller checks require their own evidence.
