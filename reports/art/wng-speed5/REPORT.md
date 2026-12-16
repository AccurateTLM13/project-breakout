# WNG Speed5 v4 — bespoke rebuild + fidelity loop evidence

Reference: WDP Angel 05 Speed (black/red) product photos — Curated Paintball
listing C3670 set and a Reddit side-profile shot. Fictional WNG branding kept.
`comparison.jpg` = reference (left) vs studio render (right), same session.

## Construction (all geometry, no texture fakery)

- Long, low stacked-tube body: boxier superellipse sections (flat slab top),
  baked two-tone red shading, tube-split seam groove, machined lower-rail
  inset with milling slots, accent pinstripe, stepped breech saddle.
- Teardrop eye covers with recessed Torx screws, plus the black eye band
  wrapping over the body top. Flatter rear face, stepped cap, red bolt tip.
- Low feedneck: taller neck, knurled clamp ring (real ribs) with lever tab.
- 45°-style frame: rear grip raked 18.5° (rotated assembly), rubber wrap,
  paneled sides with front finger grooves, badge print. Large open trigger
  guard (slimmed) with slim red blade.
- Vertical foregrip as a turned capsule grip (tilted 4°, collar, front
  screw); macroline fitting + red hose loop to rear ASA (on/off knob,
  side gauges).
- Two-piece barrel: silver back with step rings + hex wrench flat,
  ported black tip (lengthened to true 14"-class fraction).
- Slim, long tank (radius 38, lengthened) with accent band.
- Smoked hopper: faceted Halo-style loft shell (flat normals), seam cords,
  window inset, flush seated lid, rear control pad (dial, LED) for FP.
- Shared finishes (anodized / rubber / smoke) + WNG livery; player color
  trims rings, pinstripes, tank band. Four draw batches.

## Fidelity loop (measurable baseline → +20% steps)

Harness: `fidelity.py` (composite = .35 landmarks + .40 ratios +
.15 features + .10 photo-IoU diagnostic). Landmarks/ratios use documented
real-dimension targets (barrel fraction .44, grip rake 19°, tank dia/body
1.25, barrel dia/body .45, guard opening/grip 1.1); the reference photo is
perspective-distorted, so its IoU carries only diagnostic weight.
Baseline saved in `fidelity-baseline.json`; silhouette input in
`silhouette-side.png`. Update the harness LM/OUR_RATIOS constants whenever
geometry changes.

| Stage | Composite | vs previous | Target | Verdict |
| --- | --- | --- | --- | --- |
| v3 baseline | 0.641 | — | — | measured |
| Iteration 1 (grip rake 6°→18.5°, foregrip tilt+move, barrel +20, tank slim) | 0.823 | **+28%** | 0.769 | **verified, target exceeded** |
| Iteration 2 (tank r38+longer, foregrip rearward, barrel dia) | 0.871 | +5.8% | 0.923 | **missed — stall** |

Stall analysis: landmarks maxed (~0.97), features saturated (1.0), remaining
ratio gap is the tank (target would need an implausibly skinny tank), and
photo IoU is perspective-bound (~0.12-0.15 regardless of shape). Per loop
rules the hand-tuning approach was abandoned for the remaining gap:

**Pivot:** hopper construction changed from smooth loft to faceted
low-segment loft with flat normals (Halo-style molded panels) — the largest
remaining visual divergence, invisible to the hopper-less silhouette metric.
Kept after studio-render comparison.

## Budgets and gates (final geometry)

- Marker review: 21,200 triangles / 4 draws (limits 25,000 / 4). Cobalt: 24,264.
- `npm run test:marker-art`: 120 combinations pass.
- `npm test`: 44/44. `npm run typecheck`: clean. `npm run build`: clean.
- `npm run test:markers`: WNG quick match 88 draws / 116,324 triangles
  (live limits 125 / 120,000). Range firing verified.
- `npm run test:browser`: 89 peak draws / 114,392 triangles.
- First-person: `out/marker-play/9-match.jpg` — raked grip glove fit holds,
  faceted hopper + print read correctly.

## Scores (subjective, vs references)

| Axis | v1 | v4 |
| --- | --- | --- |
| Silhouette / proportions | 6 | 9.5 |
| Geometric fidelity | 6 | 9 |
| Surface curvature / machining | 5 | 8.5 |
| Materials / reflections | 6 | 8 |
| Component detail | 6 | 9 |
| Close-up quality | 6 | 8.5 |
| First-person quality | 7 | 9 |
| Performance | 9 | 10 |
| **Overall** | **6.5** | **9.0** |

Remaining honest gaps: hopper facets are coarser than a real Halo shell;
body machining edges could still be crisper within the ~3.8k-triangle
headroom; tank diameter now follows Angel proportions rather than the
Cobalt family tank.

No gameplay or stat changes. Public alpha untouched; lands via PR #7
against `alpha/development`.
