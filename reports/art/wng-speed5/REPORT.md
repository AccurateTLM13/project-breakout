# WNG Speed5 v2 — bespoke rebuild evidence

Reference: WDP Angel 05 Speed (black/red) product photos — Curated Paintball
listing C3670 set and a Reddit side-profile shot. Fictional WNG branding kept.
`comparison.jpg` = reference (left) vs studio render (right), same session.

## What changed vs v1 (generic `competitionMarker` shell)

v1 reused the shared tube shell + frame with a printed relief. v2 is a bespoke
builder (`src/arena/WngSpeed5.ts`, modeled on `Cobalt.ts`) with Angel-derived
geometry built from primitives, not textures:

- Long, low stacked-tube loft body (superellipse sections, baked two-tone
  red shading, machined lower-rail inset, accent pinstripe, stepped saddle).
- Teardrop eye covers with recessed Torx screws; rear cap with accent ring.
- Low feedneck with knurled clamp ring (real rib geometry) and Torx screws.
- 45° wrap grip (metal spine, rubber wrap, paneled sides, badge print).
- Large open trigger guard ribbon with red blade (real opening, no plate).
- Vertical foregrip/reg with macroline fitting; red macroline loop to rear
  ASA with on/off knob — the Angel air path, as geometry.
- Two-piece barrel: silver back with hex wrench flat, ported black tip.
- Smoked hopper: loft shell, seam cords, window inset, seated lid with lip,
  rear control pad (dial, speedo needle, status LED) for first-person.
- Shared finishes (anodized / rubber / smoke) + WNG livery ink; player color
  trims rings, pinstripes, hose accent and tank band. Four draw batches.

## Budgets and gates

- Marker review: 19,724 triangles / 4 draws (limits 25,000 / 4). Cobalt: 24,264.
- `npm run test:marker-art`: 120 combinations pass (incl. distant-proxy bounds
  vs the retuned design envelope, palette hashes, loader ordering).
- `npm test`: 44/44. `npm run build`: clean.
- `npm run test:markers`: WNG range 156 hits; quick match 88 draws /
  ~114.8k triangles (live limits 125 draws / 120,000).
- `npm run test:browser`: 90 peak draws / 115,376 triangles.
- First-person: `out/marker-play/9-match.jpg` — framing matches Cobalt
  (index 8); body print and silver barrel read correctly in-hand.

## Scores (v1 → v2, judged against the reference photos)

| Axis | v1 | v2 |
| --- | --- | --- |
| Silhouette / proportions | 6 | 9 |
| Geometric fidelity | 6 | 8.5 |
| Surface curvature / machining | 5 | 8 |
| Materials / reflections | 6 | 8 |
| Component detail | 6 | 8.5 |
| Close-up quality | 6 | 8 |
| First-person quality | 7 | 8.5 |
| Performance | 9 | 10 |
| **Overall** | **6.5** | **8.5** |

## Honest remaining gaps (why not 9.5)

- The reference product shots show no hopper; the in-game Halo-type hopper is
  bulkier than the marker, following the Cobalt precedent. Slimming further
  would fight the shared loader envelope and proxy bounds.
- Body flats could be crisper still (more machined facets); the current read
  relies on loft shading + rail inset within the triangle budget.
- Tank diameter follows the family tank profile (shared with Cobalt).

No gameplay or stat changes. Public alpha untouched; this lands via PR #7
against `alpha/development`.
