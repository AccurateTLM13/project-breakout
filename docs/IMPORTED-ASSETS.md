# Imported markers

## Vanguard S1

Asset Lab published `vanguard-s1` from `generic_03` on 2026-12-19 using the `generic_marker` recipe. The original design was approved for visual inspection, geometry verification and in-game checks. It has no photographic target.

[Six-view review](../reports/art/vanguard-s1/review.png) · [Game GLB validator](../reports/art/vanguard-s1/validator.json) · [Generated packet](../src/arena/imported/vanguard-s1.ts)

The run's `game_publish.json` records 14,026 metal triangles, 1,420 rubber triangles, 208 static distant triangles and 276,272 packed bytes. The assembled default kit renders in four draws with 24,298 triangles. The validator reported zero errors and zero warnings.

- Geometry SHA-256 — `e75ef115196a563b787915c21aadf155a6125be0ef1b3d33a4f587b945314bd3`
- Published TypeScript SHA-256 (CRLF) — `570a49f1dfa18d4e4467904df071635777d9d0c3a84f7a867c0faadf243e3edc`

Keep slot 11 stable. Rebuild changes in Asset Lab under a new asset ID. Never hand-edit the packet. Run `npm run test:marker-art` and `npm run test:animation`, then build and run `npm run test:markers` to check the complete offline catalog.
