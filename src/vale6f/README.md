# Vale Stage 6F

Vite selects the game variant at startup or build time. Set `$env:VALE6F = '1'` in PowerShell before `npm run dev` or `npm run build`. Remove the variable and restart or rebuild to restore stock behavior.

The two Vite aliases select the fitted simulation and renderer together. The flag changes hit detection and shot origins. Use the same variant for match playback. The stock Node test suite uses the default TypeScript modules.

The runtime files come from the frozen 6F GLB, close and distance tiers, numeric rig and motion, hand transfer and fitted paint modules. Arena loads the GLB through its existing lazy entry point. Art sources and the standalone evaluation viewer stay outside the game repository.

## Player and team variations

Edit src/sim/teams.ts for team names, two hex colors and five [name, number] pairs in role order. Keep team IDs and slot order stable for existing saves. The home captain uses the saved My Team callsign. Rebuild with VALE6F=1 after editing. Colors affect the athlete kit only. All slots share the same model, dimensions, motion and fitted collision rules.

## Career cosmetics

Loadout / Style shows team palettes, personal masks and marker finishes. Options in src/sim/styles.ts unlock from the captain's existing XP at 500 XP per level. Keep IDs stable for saved careers. Only equipped IDs are persisted. Old saves start with the original kit and keep earned access. The printed team name and roster stay unchanged. The Style equipment finish applies to the selected catalog marker and loader. Original preserves the catalog finish. The first-person view uses the native rig. The field view sizes the catalog model to the Vale barrel endpoint and retains the 6F contact zones. Shell and peak changes are visual and preserve the rig and fitted simulation.
