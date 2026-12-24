# Capture mode — filming vertical hype videos

## Where it runs (and where it never does)

Capture mode is filming tooling, so it only activates in:

- **Private alpha** — `https://alpha.playprojectbreakout.com/?capture=1`
  (behind Access, after the normal alpha→staging promotion), or
- **Standalone single-file build** — `npm run build` produces
  `dist/index.html`; open it from disk and append `?capture=1`. This is the
  desktop filming route: copy that one file to the filming machine, no
  server, no deploy, nothing public.
- **Local dev** — `npm run dev`, then `?capture=1`.

On the public game (`playprojectbreakout.com/play/`) and the GitHub Pages
mirror, `?capture=1` is inert by build-time gate — same rule that keeps
`alpha/capture.html` off public hosts (see DEPLOYMENT.md).

## Filming workflow

1. Build standalone (`npm run build`) or open the alpha URL above.
2. Add `?capture=1` plus any options below; stage the moment with keys 1–4.
3. Record the 9:16 stage (OBS guidance at the bottom), same seed = same
   take from every camera angle.
4. Edit vertical, hook on frame one, post only after owner approval.

Add `?capture=1` to the game URL. You land straight in a staged match on a
centered 9:16 stage (black bars on a landscape monitor — crop to the stage in
OBS, or size the browser window portrait). Bots play by default; you direct.

## URL options

| Option | Values | Default |
| --- | --- | --- |
| `field` | 0 Palm Circuit, 1 Crosswind, 2 Split Peak, 3 Switchyard, 4 High Desert, 5 Timberline | 0 |
| `seed` | any number — same seed = same take, every time | 20261218 |
| `watch` | 1 bots play / 0 you play first-person | 1 |
| `marker` | 0–8 (see loadout order; 8 = Cobalt ’05) | your saved gear |
| `skill` | 0 Club, 1 Open, 2 Pro | 1 |
| `scenario` | breakout, snap, run, pointwon | breakout |
| `hud` | 1 show HUD | 0 clean |
| `cam` | fp, free, orbit | orbit (fp if watch=0) |

Example: `?capture=1&field=3&scenario=snap&seed=7`

## Keys (also listed on the on-screen panel)

- **1** Breakout run · **2** Snap battle · **3** Run-through · **4** Point won · **N** Next point
- **F** Free camera (WASD move, Q/E down/up, Shift fast, mouse look after clicking the field)
- **O** Orbit camera around the viewed player · **R** auto-orbit on/off
- **[ ]** orbit distance · **; '** orbit height · **, .** lens (field of view)
- **T** slow motion (1x → 0.5x → 0.25x) · **Space** freeze/unfreeze
- **H** HUD on/off · **`** hide/show the panel · **Arrows** switch viewed player · **Esc** pause

Scenarios restage deterministically from the seed: press the same number and
the identical moment replays, so you can shoot it from three cameras.
Point-won lands 1.5 seconds before the point ends. The result screen never
interrupts a take; press N or a scenario key to move on. Nothing in capture
mode touches your save, record, or XP.

## Recording guidance (RTX-class desktop)

- Browser window as tall as your monitor allows; the stage renders at a true
  1080×1920 backing store on a real GPU.
- OBS: Window Capture the browser, crop to the stage, canvas 1080×1920,
  60 fps, NVENC. Record each staged moment several times; keep the best
  two seconds.
- Settings → Rendering → High for shadows/grass in beauty shots.
