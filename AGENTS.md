# Project Breakout release rules

Read [DEPLOYMENT.md](DEPLOYMENT.md) before changing branches, build flags, infrastructure or releases. This applies in every clone. Historical plans and journey logs are not deployment instructions.

## Start safely

1. Run `git remote -v`, `git status --short --branch`, `git worktree list` and `git fetch origin --tags`. Confirm the repository is AccurateTLM13/project-breakout. Preserve local edits, ignored exports and other agents' work. Stop on unexpected divergence. Never reset, force push or clean another checkout.
2. Start changes from current `origin/dev`, even when a clone opens on main. Use a new short-lived branch and a separate worktree, for example `git worktree add --no-track -b feat/example ../breakout-example origin/dev`. Use Node 22, `npm ci` and the locked tools. Never edit a generated site/play build. Keep Asset Lab sources and credentials outside Git. Import approved assets through a feature PR.
3. Inspect the entire diff. Test affected behavior and run typecheck, unit tests, league and standalone/web builds before integration. Regenerate generated evidence in isolation. Keep unrelated report changes out of PRs. Preserve save slots, including Angel 9, Mantis 10, Vanguard 11 and WNG Speed5 12.

## Promotion and authority

| Change | Only normal route | Effect |
| --- | --- | --- |
| Feature, content, fixes | topic PR → dev | Integration only. No deployment. |
| Release candidate | dev PR → staging | After authorization, deploy that staging SHA to private alpha only. |
| Public release | staging PR → main | Merge publishes the GitHub Pages mirror automatically. Cloudflare production needs separate explicit authorization. |

- Require authorization before pushing, opening PRs, merging, deploying, tagging or changing external systems. Check the requested base, current head SHA, diff and reviewer. Use the repository-scoped GitHub App to open PRs for the sole owner. Never approve on the owner's behalf. No direct pushes to permanent branches, bypasses or changes to protections. Both `delivery` and `reference-integrity` must succeed on the current revision. For protected paths require the authorized `perf-reference-update` label and independent approval on the latest head per §5. Recheck after changes. Preserve ancestry with merge commits.
- Before staging, verify the exact candidate with `npm run verify:delivery`, `npm run verify:full`, `npm run build:alpha`, `npm run test:alpha`, `npm run build:site-play` and `npm run test:site`. Reuse equivalent passing evidence for identical inputs. Reconcile fixes through dev and re-cut staging. Never rewind staging or main. Verify the approved candidate tree matches the release tree.
- Private alpha uses **staging** → `dist-alpha` → `breakout-alpha` → https://alpha.playprojectbreakout.com/ behind Access. Verify signed-out redirects and authenticated consent, gameplay, feedback and capture. Never publish the harness or private data on public hosts.
- Public uses **main** → `site/` including rebuilt `/play/` → `breakout-site` → https://playprojectbreakout.com/. GitHub Pages is a separate public mirror. Never deploy a feature, dev, tag, preview or combined target. Cloudflare's `--branch main` means the selected Pages project's production slot even for private alpha. It does not select the Git source. Confirm project, config, remote tip, build ID and rollback snapshot before publishing. Both projects share D1. Obtain approval for migrations.
- Stop on failed gates or product decisions. Report exact pending steps. After authorized publication run §7 live checks, record commit, deployment IDs and evidence, then tag the verified main commit `release-YYYY-MM-DD` using the release date and push only that tag with authorization. Report testing, merge, publication and user acceptance separately. Preserve rollback history.


# Desktop-safe testing

Keep the user's physical mouse, keyboard and desktop available throughout automated work.

- Use headless, isolated browser contexts and page-scoped input simulation. Do not move the physical cursor, steal focus, send desktop keystrokes, or confine the pointer. Avoid native desktop automation when testing a website.
- Headless Chromium on Windows can still confine the system cursor. Disable real Pointer Lock before game entry, including in nested frames, reloads, retries and older builds. For the game, use the existing unlocked input path under WebDriver. For other artifacts, install a browser context init script before navigation or use an isolated desktop.
- Verify the pointer remains free during gameplay and after the browser exits. If confinement occurs, release the test's lock immediately, identify the responsible test and process, and isolate subsequent input. Keep the assignment running and leave unrelated processes alone. Do not run a permanent system-wide cursor reset.
- If a test specifically requires real pointer lock or physical input, use a separate desktop or obtain explicit user approval before taking control. Report what could not be tested with simulated input.
