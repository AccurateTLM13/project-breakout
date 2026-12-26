# Vale Stage 6F

Vite selects the game variant at startup or build time. Set `$env:VALE6F = '1'` in PowerShell before `npm run dev` or `npm run build`. Remove the variable and restart or rebuild to restore stock behavior.

The two Vite aliases select the fitted simulation and renderer together. The flag changes hit detection and shot origins. Use the same variant for match playback. The stock Node test suite uses the default TypeScript modules.

The runtime files come from the frozen 6F GLB, close and distance tiers, numeric rig and motion, hand transfer and fitted paint modules. Arena loads the GLB through its existing lazy entry point. Art sources and the standalone evaluation viewer stay outside the game repository.

## Simulation and playback qualification

Use Node 22 and run these commands from the checkout root. Install the locked Chromium runtime if missing.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run typecheck
npm.cmd test
node tests/qualify.mjs stock
node tests/qualify.mjs vale
```

Each process selects its own Vite configuration, checks both resolved modules and counts fitted competitors in a real match. Setting VALE6F on the ordinary Node league alone still exercises stock rules.

The default run includes simulation regressions, headless WebGL comparisons and the unchanged 108-match league (seeds 8200–8307). Append `sim`, `render` or `league` to select one suite. Inspect the exit code and the current run's console output before using files in `out/qualification/<variant>/`. A failed run can leave earlier artifacts there.

The renderer test reads the game canvas with pointer lock disabled. Labels give the tick and camera (0 sideline, 1 player, 2 overhead). It checks actor visibility, fitted state, marker and paint transforms and framebuffer differences. A pixel counts as changed if any RGB channel differs by more than three units. At most 0.1% may differ, and the maximum sampled transform error must stay below 0.00001.

PointTape stores the active clip weights and times, transfer progress and finalized release paths for one point. Seeking uses the presentation match's own rig. Contact history starts at the sought pose so jumps cannot sweep through unrelated frames. This tape is for display only. It is cleared at the next point.

## Player and team variations

Edit src/sim/teams.ts for team names, two hex colors and five [name, number] pairs in role order. Keep team IDs and slot order stable for existing saves. The home captain uses the saved My Team callsign. Rebuild with VALE6F=1 after editing. Colors affect the athlete kit only. All slots share the same model, dimensions, motion and fitted collision rules.

## Career cosmetics

Loadout / Style shows team palettes, personal masks and marker finishes. Options in src/sim/styles.ts unlock from the captain's existing XP at 500 XP per level. Keep IDs stable for saved careers. Only equipped IDs are persisted. Old saves start with the original kit and keep earned access. The printed team name and roster stay unchanged. The Style equipment finish applies to the selected catalog marker and loader. Original preserves the catalog finish. The first-person view uses the native rig. The field view sizes the catalog model to the Vale barrel endpoint and retains the 6F contact zones. Shell and peak changes are visual and preserve the rig and fitted simulation.
