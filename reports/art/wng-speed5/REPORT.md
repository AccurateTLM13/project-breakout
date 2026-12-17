# WNG Speed5 v6 — shape-first sculpt evidence

**v6 pivot (current):** the user supplied a new target — an **Angel LCD**
product photo (`ref-lcd.png`, from `DSC_0393.avif`, blue/black, no loader, no
tank) — and set the goal: *shape it as close as possible to this, color
excluded*. The photo is a ~3/4 high-angle shot, not a flat side profile, so the
harness gained `shape-lcd.py`: threshold the dark gun off the white cloth,
keep the largest blob, then **rectify on the gun's own barrel axis** (the
min-bbox trick fails on an L-shaped silhouette — the grip+ASA mass keeps the
box tall at any roll). Length ratios are yaw-invariant and the residual pitch
is small (~12°), so our true side render scores against the rectified
elevation with the v5 metrics. `comparison-lcd.jpg` = photo vs a 3/4 render
(`tools/art/sculptShot.ts` now also writes `wng-3q.png`, yaw 18° / pitch 20°,
roll-matched in post).

### What the LCD re-block changed (layer by layer)

- **L-LCD1 — the axis stack.** The LCD stacks everything on one high line: the
  bolt chamber domes to a crest at +25 (was +9), steps down at x178 to a
  slimmer valve tube **whose top edge is flush with the barrel's top** (the
  barrel axis sits at +2, not −8), and the belly holds deep to x310 before
  sweeping up fast into the cone that hands off to the thin barrel at x344.
  The 05's up-swept nose shroud is gone. The feedneck clamps at x166 (clamp
  radius 25, top +70), and a **bolt knob** — new — exits the rear dome low.
- **L-LCD2 — the furniture.** The grip is a **wide slab with a nearly vertical
  back edge** (the rake moves to the front edge), raised ~35 and moved ~40
  forward; the tang shelf is deleted (the ref's rear underside sweeps up
  clean); the guard deepens and its front strand climbs into the cone
  junction; the foregrip is a fatter, shorter lozenge; the ASA re-poses under
  the heel with the macroline in a shallower loop; the tank re-hangs with its
  regulator meeting the ASA.
- **L-LCD3/4 — micro:** clamp lever tab, cone underside, heel cap, barrel tip
  to x530, trigger blade position.

### Score (`shape-lcd.py`, baseline `shape-baseline-lcd.json`)

| Stage | IoU | Outline | Mass | Aspect | Composite |
| --- | --- | --- | --- | --- | --- |
| v5 sculpture vs the LCD ref (baseline) | .457 | .460 | .889 | .797 | .5736 |
| L-LCD1 axis stack | .474 | .445 | .888 | .805 | .5771 |
| L-LCD2 furniture | .677 | .738 | .907 | .945 | .7698 |
| L-LCD3 rear dome / vertical-back grip / raised guard | .717 | .829 | .942 | .974 | .8227 |
| L-LCD4 lever / cone / foregrip / tip | .717 | .857 | .943 | .996 | **.8348** |

The loop flattened at .8348 (three passes within .0015). Residuals, documented
not hidden: the guard window's internal arrangement (trigger/strand positions
the side view can barely resolve), the photo's perspective skew (the muzzle is
farther from the lens, so the ref's barrel tip rides low), and the feed port's
projected ellipse widening the ref's clamp top. The IoU ceiling here is the
camera approximation, not the sculpt; the 3/4 evidence render
(`comparison-lcd.jpg`) is the honest visual check and reads as the same gun.

---

# WNG Speed5 v5 — the 05 Speed cycle (superseded, kept for provenance)

Reference: WDP Angel 05 Speed — Reddit black side profile (`ref-reddit.jpg`,
tankless + hopperless) for the silhouette, Curated Paintball C3670 set for
materials. Fictional WNG branding kept. `comparison.jpg` = reference vs render.

v4 is superseded: its "19° grip rake" and "flat slab body" came from a rotated
product shot, not the side profile. Both were wrong. v5 rebuilds the block
shape against the side photo, which is the only view with a true side elevation.

## What v5 corrected in the block (layer by layer)

1. **The bore rides high in the receiver.** The Angel hangs its ram/valve stack
   below the barrel, so the crest sits ~18 units above the bore and the belly
   ~39 below. v4 centered the body on the bore — that single error drove the
   whole "boxy slab" read.
2. **The section is a round tube, not a flat slab.** Superellipse exponent
   .29 → .78, with a machined flank groove and a pinstripe sampled from the
   section so it sits on the surface.
3. **The belly sweeps up into a nose shroud** (receiver runs to x242, the
   barrel emerges at that face). The barrel is a 14"-class 277/533 of length,
   matching the photo instead of v4's short stub.
4. **The grip frame is a tall, near-vertical paddle** (~6° rake, not 18.5°)
   with a palm swell and a tapered heel; the reference grip reaches nearly as
   far below the bore as the receiver does above it. The whole grip sits ~14
   units further back than v4.
5. **The trigger guard is large and open** with its bottom at the frame's
   lower third — v4's guard was small, shallow, and too far rearward.
6. **The foregrip/regulator is a long vertical piece** ahead of the guard, with
   the macroline leaving its base and hanging in a deep loop to the rear ASA.
7. **The feedneck is a fat clamp** (r15.5) with a knurled ring, set 9 units
   forward of v4 and 59 units above the crest.

Body/frame/ASA positions come from the bare silhouette only — no loader and no
air system are scored, because neither reference photo has them.

## Fidelity loop (v5 shape harness, `shape.py`)

Bare marker rendered through a true orthographic side camera
(`tools/art/sculptShot.ts` → `out/shape/wng-side.png`), flipped and normalised
to the reference's width. Score = `.40·IoU + .30·outline + .15·mass +
.15·aspect` where outline is the per-column top/bottom agreement, mass is the
column-mass correlation, and aspect is the bounding-box ratio.

The reference mask is the photo's largest dark region minus the bed crease,
minus the cast shadow. The shadow is nearly as dark as the marker, so at L5 it
was cut by the marker's own solid-black edge: per row, the rightmost pixel
below luminance 22 bounds the gun, plus a 12 px soft-edge margin. The earlier
rectangular window deleted real geometry (the ASA) to dodge the shadow; rows
scored before the L5 revision used that window and are not directly
comparable with rows after it.

| Stage | IoU | Outline | Mass | Aspect | Composite | vs base |
| --- | --- | --- | --- | --- | --- | --- |
| v5 baseline (v4 block) | .388 | .575 | .889 | .703 | .5664 | — |
| L1 round tube + proportions | .479 | .681 | .841 | .856 | .6506 | +14.9% |
| L2 bore high / long shroud / deep grip | .587 | .883 | .895 | 1.000 | .7839 | +38.4% |
| L3 bore on the barrel line | .633 | .883 | .897 | 1.000 | .8027 | +41.7% |
| L4 feedneck + grip position + guard/foregrip | .675 | .894 | .939 | 1.000 | .8290 | +46.4% |
| L5 mask revised (shadow cut at the solid-black edge), previous sculpture rescored | .684 | .919 | .950 | .956 | .8352 | +47.5% |
| L5a solid feedneck lower flare, barrel section, hose reshaped | .695 | .947 | .937 | .995 | .8517 | +50.4% |

Every row is a fresh render and a fresh score; `out/shape/overlay.png` (red =
reference, cyan = ours, white = agreement) is regenerated each pass and was
inspected before the next layer. Cycle gates: +20% over the cycle baseline was
the target, hit at L2 and extended four times. `shape-baseline.json` now holds
the current best score (the next cycle's baseline); the original v4-block
baseline lives in the table above.

**Residual gaps** (documented, not hidden): the photo truncates the muzzle at
the frame's left edge, so the reference's muzzle column is contaminated by the
photo's dark border and the reference's aspect is biased; the heel shadow is
still partly inside the margin at the grip's back. Both markers now agree on
the receiver length, the bore line along the crest, the feedneck stack, the
guard window, and the hose loop's low point; the remaining differences are
concentrated in those two photo artefacts and in the grip's heel, where the
shadow makes the true edge unreadable. The score has flattened at .85 for
four consecutive passes - further changes were moved to photo-ambiguous
detail, so the loop stopped there and the mesh was verified instead.

## Budgets

- 20,438 triangles, 4 draw calls (marker review cap 25,000 / 4).
- No lighting, camera, or texture tricks used to pass the shape pass — the
  silhouette harness renders flat white on black with an orthographic camera.

## Construction (all geometry)

- Long tapered receiver, domed crest, belly sweep into a barrel shroud, machined
  flank groove, two-tone baked red shading, lower-rail inset, accent pinstripe.
- Teardrop eye covers with recessed Torx screws; black eye band over the top.
- Fat clamp feedneck: knurled ring with real ribs, lever tab, accent collar.
- Tall open trigger guard as a thin ribbon, slim red blade, pivot screw.
- Long vertical foregrip/regulator with collar, side port, macroline fitting,
  red hose loop to the rear ASA (on/off knob, side fittings).
- Two-piece barrel: silver back with step rings + hex wrench flat, ported tip.
- Tank (radius 38) with accent band, dovetail at the ASA.
- Smoked hopper: faceted Halo-style loft, seam cords, window insets, seated
  lid, rear control pad. Shared finishes; player color trims rings/pinstripes.
