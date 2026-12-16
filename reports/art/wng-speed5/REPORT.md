# WNG Speed5 v3 — bespoke rebuild evidence

Reference: WDP Angel 05 Speed (black/red) product photos — Curated Paintball
listing C3670 set and a Reddit side-profile shot. Fictional WNG branding kept.
`comparison.jpg` = reference (left) vs studio render (right), same session.

## What changed vs v1 (generic `competitionMarker` shell)

v1 reused the shared tube shell + frame with a printed relief. v2/v3 are a
bespoke builder (`src/arena/WngSpeed5.ts`, modeled on `Cobalt.ts`) with
Angel-derived geometry built from primitives, not textures:

- Long, low stacked-tube body: boxier superellipse sections (flat slab top),
  baked two-tone red shading, tube-split seam groove, machined lower-rail
  inset with milling slots, accent pinstripe, stepped breech saddle.
- Teardrop eye covers with recessed Torx screws, plus the black eye band
  wrapping over the body top ahead of the feedneck. Flatter rear face with
  stepped cap, accent ring and red bolt tip.
- Low feedneck: taller neck, knurled clamp ring (real rib geometry) with
  lever tab and Torx screws.
- 45° wrap grip (metal spine, rubber wrap, paneled sides with finger
  grooves on the front edge, badge print).
- Large open trigger guard ribbon (slimmed) with a slim red blade.
- Vertical foregrip as a turned capsule grip with collar and front screw;
  macroline fitting at its base, red macroline loop to the rear ASA
  (on/off knob, side gauges) — the Angel air path, as geometry.
- Two-piece barrel: silver back with step rings and hex wrench flat,
  ported black tip.
- Smoked hopper on a flat top plateau: loft shell, seam cords, window
  inset, flush seated lid with lip, rear control pad (dial, speedo
  needle, status LED) for first-person.
- Shared finishes (anodized / rubber / smoke) + WNG livery ink; player
  color trims rings, pinstripes and tank band. Four draw batches.

## Budgets and gates

- Marker review: 21,414 triangles / 4 draws (limits 25,000 / 4). Cobalt: 24,264.
- `npm run test:marker-art`: 120 combinations pass (incl. distant-proxy
  bounds vs the retuned design envelope, palette hashes, loader ordering).
- `npm test`: 44/44. `npm run build`: clean (exit 0 standalone).
- `npm run test:markers`: WNG range 156 hits; quick match 88 draws /
  116,538 triangles (live limits 125 draws / 120,000).
- `npm run test:browser`: 90 peak draws / 115,286 triangles.
- First-person: `out/marker-play/9-match.jpg` — framing matches Cobalt;
  body print, silver barrel and slimmer hopper read correctly in-hand.

## Scores (v1 → v3, judged against the reference photos)

| Axis | v1 | v2 | v3 |
| --- | --- | --- | --- |
| Silhouette / proportions | 6 | 9 | 9 |
| Geometric fidelity | 6 | 8.5 | 9 |
| Surface curvature / machining | 5 | 8 | 8.5 |
| Materials / reflections | 6 | 8 | 8 |
| Component detail | 6 | 8.5 | 9 |
| Close-up quality | 6 | 8 | 8.5 |
| First-person quality | 7 | 8.5 | 8.5 |
| Performance | 9 | 10 | 10 |
| **Overall** | **6.5** | **8.5** | **8.8** |

## Honest remaining gaps (why not 9.5)

- The reference product shots show no hopper; the in-game Halo-type hopper
  is rounder than a real Halo shell, following the Cobalt precedent. Further
  slimming fights the shared loader envelope and proxy bounds.
- Body machining edges could be crisper still (more facet detail) within
  the remaining ~3.5k-triangle review headroom.
- Tank diameter follows the family tank profile (shared with Cobalt).

No gameplay or stat changes. Public alpha untouched; this lands via PR #7
against `alpha/development`.
