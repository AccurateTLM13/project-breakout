# Build and review game assets

Follow the [marker production standard](MARKER-STANDARD.md) for the per-kit audit, reference decisions and acceptance checks. Use Cobalt ’05 as a worked example for detailed static props. The same mesh factory runs in the game and in the review tool. Code and local textures are the source of truth. The GLB is a snapshot for Blender. Editing that file alone will not change the game.

The [visual production system](VISUAL-SYSTEM.md) records the transferable method behind the marker pass and the enforceable quality contract. Read it before starting a new graphical family.

## Fast iteration

From the project root after installing the game dependencies and Playwright Chromium, run the smallest useful batch.

| Goal | Command |
| --- | --- |
| See current IDs | `npm run art -- --list` |
| Check one shape and its materials | `npm run art -- cobalt-05` |
| Validate all kits and render the family | `npm run test:marker-art` |
| Compare a family | `npm run art -- markers` |
| Mix assets and families | `npm run art -- players bunker-can cobalt-05` |
| Refresh the full contact sheet | `npm run art` |
| Also export a selection for Blender | `npm run art -- cobalt-05 helmet --glb` |
| Refresh after changing a system font or renderer | `npm run art -- cobalt-05 --force` |

On PowerShell, use `npm.cmd` if the local script policy blocks `npm`. Open **out/art/index.html** in a browser. Each row links to a three-quarter view, the primary face, and the reverse. Click a view for full size. Compare the triangle and draw counts with a similar asset used at the same distance. The counts describe one prop in isolation. Check full-scene costs in the game too.

All rendering is local. A batch uses one browser, one WebGL context and one lighting setup. Warm runs verify cached files before starting any renderer. The tool hashes common dependencies and each recipe's declared sources. A shared source change can refresh a family. A partial run shows only the valid cached rows, so run the full batch to refresh everything affected. A failed run can be retried with the same command. The manifest is written after each successful asset. Unlinked older files may still exist in out/art. Use the links in the regenerated contact sheet.

## From reference to model

1. Gather one clear side or front reference and a second view when available. Record the silhouette, three distinctive contours, material changes, markings and any hidden surfaces you must approximate. Keep raw photos and archives outside the shipped build.
2. Block out the silhouette at game scale. Use the existing origin and attachment points. Check the most common camera early. For a marker use the loadout and the range in both hands. For a prop check its footprint against the field layout. For player gear check its parent bone and animation extremes.
3. Spend geometry on the outline, curves that move highlights, and recognizable close details. Use `Builder` in `src/arena/model.ts` for primitives and the following helpers in `src/arena/sculpt.ts` for custom contours.

| Helper | Useful for |
| --- | --- |
| `grid` | UV surfaces, curved lettering, custom relief. Enable wrapping for a closed seam. |
| `loft` | A shell defined by successive sections of the side profile. |
| `turned` | Round forms controlled by a changing radius. |
| `plate` | Beveled silhouettes from line, quadratic and cubic segments. |
| `cord` | Trim, seams and smooth curved details. |

4. Merge stationary geometry by finish. Keep independently animated parts separate. Use vertex colors, a shared decal atlas and reusable surface maps from `surfaces.ts`. Build mirrored graphics with readable lettering. Keep outlines and logos recognizable under both the hardware lights and the software fallback. Reuse geometry across color variations and clone the transform hierarchy for each instance.
5. Use the three-view sheet to find shape errors before spending time on textures. Check for cut-off decals, black seams, floating details, overly bright edges and repeated noise. Compare at gameplay size as well as enlarged. Adjust the relevant recipe, then rerun only its ID.
6. Export approved shapes with `--glb` if needed. The exporter indexes matching vertices on a copy and reloads the file to compare bounds, triangle count and base texture count. It supports static mesh props. Character rigs, shader animation and whole venues need their in-game tests.

## Add the next asset

For an existing object, improve its factory in `src/arena` and keep its current attachment, gameplay and save contracts. For a new object, add a factory returning a Three.js object and use it at the actual spawn point. Add a row to `tools/art/catalog.ts` pointing to that factory. List all files that affect its appearance, including custom texture files. Imports inside `create` let the Node cache check run without a DOM. This example shows a new field prop after creating its shared factory.

```ts
{
  id: 'scoreboard', group: 'venue', name: 'Scoreboard', front: 0,
  sources: ['src/arena/Scoreboard.ts', 'src/arena/sculpt.ts'],
  async create() {
    const { scoreboard } = await import('../../src/arena/Scoreboard')
    return scoreboard()
  },
}
```

New markers appear automatically from `MARKERS`. For the shared family, add a profile in `src/arena/markerDesigns.ts` and an emblem in `markerLivery.ts`. The same profile drives the distant kit. Inspect both the studio and the play view. The marker check rejects empty or solid print maps and incomplete hoppers. Append any new saved ID, route it to its factory in `Marker.tsx`, and register the recipe sources in the marker rows in `catalog.ts`. Preserve the `livery` object for the hand switch and `stroke` for pump animation. Register the presentation profile in `src/markerFeedback.ts`. Keep the ten bot slots stable for replay and league continuity unless the intended change includes match balance. Check pump restrictions separately. Treat an appearance change separately from a new gameplay profile. Use a current profile for a cosmetic variant and verify the save round trip.

## Acceptance

- Run `npm run typecheck`, `npm test` and `npm run build`. Exercise the actual offline entry point in `dist/index.html`. Changes to a shared helper need a family review.
- Run `npm run test:animation` for exact pose samples, then `npm run test:markers` on the offline build for the full catalog. For accelerated Edge, add `-- --gpu-balanced` for Balanced or `-- --gpu` for High. The software renderer caps the saved Balanced preference to Performance.
- For the Cobalt reference, `npm run test:cobalt` covers selection, both sides, three hopper sizes, saved gear, range changes, switching hands, reload and Quick Match. Use `npm run test:pump` for shared animation changes and `npm run test:controller` for synthetic controller navigation.
- Use `tests/render.mjs` for field comparisons and `tests/animation.mjs` for player movement checks. Match the checks to the changed object. Capture the final game view and identify the graphics preset.
- Follow [the packaging guide](DEVELOPMENT.md) for local Windows builds. Verify the extracted executable and the embedded HTML hash before describing that build as tested.

## Short brief for a future session

> Follow docs/ART-WORKFLOW.md. Improve [object] using [references]. Match [key visual traits]. Preserve [existing behavior]. Run a focused art batch, inspect the relevant gameplay cameras, then verify the final local build. Export a GLB only if requested.
