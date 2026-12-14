# Project Breakout — Private Alpha Operating Plan

**Status:** Draft for approval  
**Owner:** Product/Design lead  
**Build/Ops:** engineering  
**Cohort:** 24 testers (30 invites, 20–30 target)  
**Format:** 10-day remote private alpha, desktop browser only  
**Build:** `0.3.0-private-alpha.1`, frozen at tag `private-alpha-1`  
**Public site:** `https://playprojectbreakout.com`  
**Game:** `https://alpha.playprojectbreakout.com` (Cloudflare Access)  
**Last updated:** 2026-12-14

---

## 0. Decision summary

Run a small, invited, time-boxed alpha of the current single-player build. Do not add gameplay features during the test. Add only the things a playtest needs: access control, consent, anonymous telemetry, in-game feedback, error recovery, a landing page, and an operations kit.

The alpha exists to answer five questions:

1. Do new players understand what a point is and what to do without being taught?
2. Is choosing a breakout meaningful, or is it noise?
3. Is the match readable and the difficulty fair?
4. Does the Cup give players a reason to play a second session?
5. What breaks, confuses, or disappoints players on real hardware?

The output is a prioritised findings report and a go/no-go recommendation for the next development cycle — not a marketing launch.

---

## 1. Goals and non-goals

### Goals

- Validate the core loop: first launch → first match → first completed point → first completed match.
- Measure comprehension, fun, difficulty, readability and intent to return.
- Find P0/P1 defects and hardware/performance problems before a wider audience sees them.
- Test the onboarding, Daily Breakout, Cup progression, replay, settings/rebinding and save export/import.
- Produce a reusable alpha operation: access, consent, telemetry, surveys, interviews, triage, report.
- Give the next cycle evidence for what to build and what to cut.

### Non-goals

- No multiplayer, matchmaking, accounts, leaderboards, monetisation or new content.
- No public launch, press campaign or paid acquisition.
- No mobile support. The alpha is desktop keyboard/mouse or standard gamepad.
- No promise that every tester's save survives. Alpha builds can break saves; export is provided.
- No feature work beyond blocker fixes during the test window.

---

## 2. Hypotheses and research questions

| # | Hypothesis | How we test it | Evidence |
| --- | --- | --- | --- |
| H1 | A new player understands the objective within one point. | First-run observation + post-session survey | % who explain "tag all five or hit the buzzer"; time to first shot |
| H2 | Breakout choice feels meaningful. | Task: change breakout and describe the difference | Survey item; interview quotes; route-selection telemetry |
| H3 | The match is readable at speed. | Observe first three points; ask what happened | Clarity rating; confusion notes |
| H4 | Club difficulty is fair for new players. | First 3 matches; win rate; frustration rating | Win rate, points lost, survey |
| H5 | The Cup gives direction. | Task: start a qualifier and find standings | % who start a Cup match; % who understand progression |
| H6 | Performance is acceptable on mid-range laptops. | Telemetry perf samples + device survey | p50 FPS, p95 frame time, load time, low-FPS reports |
| H7 | Players want another match after the first. | Session count, return day 2/7, exit survey | Return rate; "would play again" |
| H8 | Daily Breakout creates a reason to return. | Daily plays, streak, survey | % who play Daily; % who return for a second day |

### Research questions

- Where do players hesitate or get stuck in the first 10 minutes?
- Which HUD elements are ignored, misread or missed?
- Does the recommended route help or distract?
- Is the buzzer objective understood, or do players only chase tags?
- Does getting tagged feel fair? Does takeover work when it matters?
- Do players find Settings, rebinding, replay and save export without help?
- What do players expect after the first match, and does the game deliver it?
- Which three changes would most increase the chance of a second session?

---

## 3. Audience and recruitment

### Cohort design

| Segment | Target | Why |
| --- | --- | --- |
| Paintball / speedball players | 10 | Authenticity, rules literacy, terminology |
| Competitive FPS players | 8 | Aim/movement expectations, readability, difficulty |
| Browser / indie / daily-game players | 6 | Friction, onboarding, retention, "one more go" |
| **Total** | **24** | 30 invites allow for drop-off |

### Inclusion criteria

- 18 or older (simplifies consent and data handling for the first alpha).
- Desktop or laptop with WebGL 2; keyboard and mouse or a standard gamepad.
- Able to play at least 3 sessions of 20–40 minutes across 10 days.
- Willing to complete a 10-minute entry survey, two short pulse surveys and a 10-minute exit survey.
- Comfortable with an alpha that may crash, change or lose local progress.
- Not a current contributor to the codebase (a separate internal dry run covers that).

### Exclusion / deferral

- Mobile-only or tablet-only players.
- Players who cannot use Discord or email for support.
- Anyone under 18.
- Anyone who needs an account, cloud save or multiplayer to participate.

### Recruitment sources

1. Existing paintball communities and Discords (invite-only, no public link).
2. Competitive FPS / movement-game communities.
3. Browser-game and daily-challenge communities.
4. Direct invitations to 5–8 people who have given useful feedback before.
5. A small public application form on the landing page, used only to fill gaps.

Do not mass-post the alpha link. The landing page collects applications; the build link is sent individually.

### Screening questions

- Age confirmation (18+).
- Country/timezone.
- Paintball experience: none / rec / tournament / pro.
- Competitive FPS experience: none / casual / ranked / tournament.
- Browser and OS; GPU if known.
- Input: mouse + keyboard / gamepad / both.
- Hours available over the test window.
- What would you most like to test? (open text)
- Are you willing to join a 20-minute interview? (yes/no)
- Consent to anonymous telemetry and the tester agreement.

### Incentive

- **$25 gift card** for testers who complete at least 3 sessions and the exit survey.
- **$50 gift card** for interview participants (6–8 people).
- Optional credit: "Private Alpha Testers" in the credits/README.
- Budget: **$600–$750**. If there is no budget, use credits and early access; do not promise cash you cannot pay.

---

## 4. Tester experience

### Journey

1. **Apply** on the landing page (2 minutes).
2. **Selected** — receive an invite email with dates, access instructions, the tester guide, Discord link and the entry survey.
3. **Access** — sign in to `alpha.playprojectbreakout.com` with the invited email and a one-time PIN.
4. **First session (20–40 min)** — first-run briefing, consent, Quick Match, one Cup qualifier, Daily Breakout, feedback.
5. **Days 2–9** — unmoderated play; daily Discord prompt; pulse surveys on days 2 and 5; optional interview.
6. **Close** — exit survey, thank-you, access revoked, findings summary shared.

### Session structure (moderated, 8–10 testers)

- 0–5 min: welcome, consent, think-aloud instructions.
- 5–10 min: first impressions, no help.
- 10–30 min: task list (below).
- 30–40 min: open play, questions, bug reproduction.
- 40–45 min: post-session survey and thanks.

### Unmoderated testers

- Receive the same task list in the tester guide.
- Asked to submit at least one feedback report per session.
- Telemetry fills the gaps; surveys capture the "why".

### Support

- Discord `#alpha-support` and `alpha@playprojectbreakout.com`.
- Response target: within 24 hours on weekdays.
- Office hours: two 60-minute Discord voice sessions during the test.
- Known-issues page pinned in Discord and linked from the in-game alpha panel.

---

## 5. Access and hosting

### Domains

| Host | Purpose | Protection |
| --- | --- | --- |
| `playprojectbreakout.com` | Landing page, information, application, privacy/terms | Public |
| `www.playprojectbreakout.com` | Redirect to apex | Public |
| `alpha.playprojectbreakout.com` | The alpha build | Cloudflare Access, email OTP allowlist |

The domain is already on Cloudflare nameservers. Cloudflare Pages is the primary host. GitHub Pages remains a fallback and a public mirror of the non-alpha build.

### Capacity

The game is a single self-contained HTML file of about 4.34 MB (2.81 MB gzip). Thirty testers loading it once is about 130 MB of transfer. Cloudflare Pages' free tier is far above this. The API receives batched events; 24 testers × 30 minutes × 6 events/minute ≈ 4,300 events/day, well inside D1's free tier. No scaling work is required for this cohort.

### Access

- Cloudflare Zero Trust → Access → self-hosted application on `alpha.playprojectbreakout.com`.
- Policy: allow a named email list (or a Google Group) with one-time PIN.
- Session duration: 1 week.
- Add the build team to the same policy.
- At close, remove the application or replace the policy with a deny rule.
- Fallback if Access is unavailable: a client-side invite code plus an unguessable path. This is friction, not security; use only as a temporary measure.

### Deployment

- `site/` → Cloudflare Pages project `breakout-site` (no build command, output `site`).
- `dist-alpha/` → Cloudflare Pages project `breakout-alpha` (build `npm ci && npm run build:alpha`, output `dist-alpha`).
- Both projects bind the same D1 database `breakout-alpha`.
- The alpha project includes `functions/` for `/api/events`, `/api/feedback`, `/api/health` and `/api/apply`.
- Public GitHub Pages keeps deploying the non-alpha build from `alpha/development`; it is not the alpha host.

Full setup: [ALPHA-TECH.md](ALPHA-TECH.md).

---

## 6. Instrumentation

### Principles

- Consent first. No telemetry until the tester chooses "Allow anonymous telemetry".
- No accounts, no ads, no third-party tracking, no IP storage.
- Anonymous player ID and session ID; tester identity is stored only as a salted hash derived from the Access JWT.
- Events describe the game, not the person.
- Telemetry is for learning, not surveillance.

### Event set

| Event | When | Key properties |
| --- | --- | --- |
| `session_start` | App loads, consent granted | viewport, webgl renderer, platform, language, version, build |
| `consent` | Tester chooses | granted |
| `mode_select` | Menu choice | mode |
| `setup_view` | Setup screen | mode, field, away, variant, difficulty, race |
| `match_start` | Match begins | mode, field, away, variant, difficulty, race, seed |
| `point_end` | Point resolves | point, winner, score, tags, shots, duration, reason |
| `match_end` | Final whistle | mode, result, score, tags, shots, duration, points |
| `cup_start` / `cup_result` | Cup entry / result | round, opponent, result |
| `daily_result` | Daily completes | day, win, score, tags, streak |
| `replay_open` | Replay opened | point, camera |
| `settings_open` | Settings opened | from |
| `feedback_open` | Feedback opened | from |
| `feedback_submit` | Feedback sent | type, severity, fun |
| `client_error` | Error boundary / global error | message, stack (truncated), source |
| `perf` | Every 30 s | fps, p50, p95, draw calls, triangles, build ms |
| `save_export` / `save_import` | Save transfer | ok |

### What is not collected

- Name, email, Discord handle, IP address, precise location, cookies for advertising.
- Keystrokes, mouse paths, voice, screen recordings (unless a separate interview consent is given).
- Anything from the public build. The public build has telemetry disabled.

### Storage and retention

- D1 tables: `events`, `feedback`, `applications`.
- Telemetry: 90 days. Feedback: 12 months. Applications: 6 months. Delete on request.
- Salted tester hash only; raw email never enters D1.
- Export a CSV before deleting at close.

Full schema and queries: `alpha/schema.sql`, `alpha/queries.sql`.

---

## 7. Feedback system

| Channel | Purpose | Cadence |
| --- | --- | --- |
| In-game feedback button | Quick bug/confusion/idea reports with diagnostics | Always available |
| Discord `#alpha-feedback` | Conversation, screenshots, bug reproduction | Daily |
| Entry survey | Background, expectations, hardware | Before first session |
| Pulse survey | Fun, clarity, difficulty, blockers | Day 2 and Day 5 |
| Exit survey | Overall evaluation, retention intent, priorities | Day 10 |
| Interviews | Depth, "why", usability | 6–8 sessions, days 3–7 |
| Telemetry | Funnel, retention, performance, error rates | Continuous |

### Bug report fields

- What happened?
- What did you expect?
- Steps to reproduce.
- Mode, field, difficulty, build.
- Browser, OS, input.
- Screenshot or clip (optional).
- Diagnostics JSON (copy from the in-game button).
- Severity: blocker / major / minor / polish.

### Triage

- **P0:** crash, cannot start, cannot complete a match, data loss, security/privacy issue. Fix or mitigate immediately.
- **P1:** major confusion, broken core interaction, severe performance, progression blocker. Fix during the alpha if feasible.
- **P2:** noticeable but non-blocking bug or UX issue. Log for the next build.
- **P3:** polish, copy, minor visual issue. Log.
- Review new reports daily. Reply to the tester. Link duplicates. Close with the fix build ID.

---

## 8. Build and release management

- Freeze gameplay at tag `private-alpha-1` before invites.
- Allowed changes during the test: P0/P1 fixes, telemetry/feedback fixes, copy that prevents confusion, performance hotfixes.
- Not allowed: new modes, new art, balance changes that invalidate comparisons, refactors without a blocker.
- Version format: `0.3.0-private-alpha.N`; display the build ID and date in the footer and diagnostics.
- Every build: typecheck, unit tests, public build, alpha build, browser smoke test, deploy, verify Access, verify telemetry.
- Keep the previous Pages deployment for rollback. Roll back if a new build raises crash rate or blocks access.
- Changelog in Discord and the alpha panel: what changed, what to retest.
- Save compatibility: warn testers to export before each build; do not promise save migration.

---

## 9. Metrics and success criteria

### Funnel

1. Invite sent → Access login.
2. Login → first match started.
3. First match → first point completed.
4. First match → first match completed.
5. First match → Cup qualifier started.
6. First match → Daily Breakout played.
7. Day 1 → Day 2 return.
8. Day 1 → Day 7 return.

### Targets (learning targets, not marketing KPIs)

| Metric | Target |
| --- | --- |
| Invite → access | ≥ 80% |
| Access → first match | ≥ 90% |
| First match → match completed | ≥ 70% |
| Cup qualifier started | ≥ 50% |
| Daily played | ≥ 50% |
| Day-2 return | ≥ 40% |
| Day-7 return | ≥ 20% |
| Fun (1–5) | ≥ 3.5 |
| Clarity (1–5) | ≥ 3.5 |
| Difficulty "fair" (1–5) | 3.0–4.0 |
| Would play again | ≥ 70% |
| P0 bugs open at close | 0 |
| P1 bugs open at close | ≤ 5 |
| p95 load time (broadband) | < 8 s |
| p50 FPS (mid-range laptop) | ≥ 50 |

If a target is missed, that is a finding, not a failure. The report explains why.

---

## 10. Timeline

Relative schedule; proposed calendar anchored to a January start to avoid the holiday dip.

| Day | Work |
| --- | --- |
| T-14 | Approve plan, domain/Cloudflare access, contact email, budget, dates |
| T-13 | Landing page, privacy/terms, tester agreement, surveys drafted |
| T-12 | Alpha build instrumentation, consent, feedback, error boundary |
| T-11 | D1 schema, Functions, Access app, DNS, deploy staging |
| T-10 | Internal dry run with 3 people; fix blockers |
| T-9 | Freeze build, tag, changelog, known issues |
| T-8 | Open applications; screen; send first invites |
| T-7 | Access list, welcome email, Discord, entry survey |
| T-6 | Second invite batch; confirm hardware/timezone |
| T-5 | **Alpha Day 0** — onboarding, first sessions |
| T-4 | Day 1 — observe, triage, reply |
| T-3 | Day 2 — pulse survey, interviews begin |
| T-2 | Day 3 — fix P1s, ship hotfix if needed |
| T-1 | Day 4 — office hours |
| T+0 | Day 5 — "Beat the dev" challenge, pulse survey |
| T+1 | Day 6 — interviews |
| T+2 | Day 7 — retention check |
| T+3 | Day 8 — final hotfix window |
| T+4 | Day 9 — exit survey, thank-you |
| T+5 | Day 10 — close access, export data |
| T+6–T+9 | Analysis, findings report, roadmap |
| T+10 | Go/no-go review |

Proposed calendar: **January 5–15, 2027** for the test, with prep December 15–January 4. If the holidays make recruitment hard, shift one week to January 12–22.

---

## 11. Roles

| Role | Responsibility |
| --- | --- |
| Product/Design lead | Decisions, interviews, synthesis, report, go/no-go |
| Build/Ops | Hosting, Access, telemetry, builds, monitoring, rollback |
| Community/Support | Invites, Discord, reminders, tester questions |
| Data | Queries, dashboard, funnel/retention, report evidence |

For 24 testers, two people can run this. Three is comfortable. One person is possible but support and analysis will be thin.

---

## 12. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Holiday/low turnout | Medium | High | Over-recruit 30; flexible sessions; reminders; small incentive |
| Hardware/WebGL issues | Medium | High | Screen for WebGL 2; collect specs; Performance preset; 3-device dry run |
| Telemetry outage | Low | Medium | Local queue; surveys as fallback; health check; Cloudflare logs |
| Access lockout | Low | High | Dry run with 3 accounts; admin access; fallback invite code |
| Privacy incident | Low | High | Minimal data; no IP; salt; retention; deletion process |
| Feedback noise | Medium | Medium | Structured tasks; severity rubric; daily triage |
| Scope creep | High | High | Change freeze; only P0/P1; roadmap parking lot |
| Domain/DNS failure | Low | High | Test before invites; keep GitHub Pages fallback; TTL plan |
| Harassment/conduct | Low | Medium | Discord rules; moderation; removal |
| Leak of build link | Low | Low | Repo is public; Access protects the host; watermark build |
| Support overload | Medium | Medium | One channel; FAQ; office hours; 24h SLA |

---

## 13. Legal, privacy and safety

- **Age:** 18+ for this alpha. Revisit for a public beta with guardian consent.
- **Tester agreement:** lightweight, not an NDA. The code is public; the private parts are the access list and the feedback. Covers eligibility, acceptable use, feedback licence, no warranty, data use, conduct and termination.
- **Privacy notice:** what is collected, why, retention, sharing, rights, contact. No sale of data. No ads.
- **Consent:** in the application, in the tester agreement, and in-game before telemetry.
- **Data subject requests:** `privacy@playprojectbreakout.com`; delete within 30 days.
- **Recordings:** separate consent for interviews; no recording without a clear yes.
- **Security:** Cloudflare Access, least-privilege D1 token, no secrets in the client, salted hash, rate/size limits on APIs.
- **Not legal advice.** Have a lawyer review the privacy notice and tester agreement before a public launch.

---

## 14. Budget

| Item | Cost |
| --- | --- |
| Domain | Already owned |
| Cloudflare Pages / Access / D1 / Web Analytics | $0 on free tier |
| Discord | $0 |
| Survey tool (Tally/Google Forms) | $0 |
| Incentives: 24 × $25 | $600 |
| Interviews: 6 × $25 extra | $150 |
| Contingency | $100 |
| **Total** | **≈ $850** |

---

## 15. Runbook

### T-14 to T-8

- [ ] Approve plan, dates, budget, contact email.
- [ ] Confirm Cloudflare account access and domain ownership.
- [ ] Create Pages projects, D1, Access app, DNS records.
- [ ] Deploy landing page and alpha staging.
- [ ] Write privacy, terms, tester agreement.
- [ ] Build surveys and tester guide.
- [ ] Instrument the alpha build; verify consent and events.
- [ ] Dry run with 3 internal testers.
- [ ] Freeze build; tag; changelog; known issues.

### T-7 to T-1

- [ ] Open applications; screen; send invites in batches.
- [ ] Add testers to Access; verify each can log in.
- [ ] Send welcome email and Discord invite.
- [ ] Confirm entry survey completion.
- [ ] Test support channel and response time.
- [ ] Prepare interview slots.

### Daily during the test

- [ ] Check health endpoint, error rate, new feedback, Discord.
- [ ] Triage new reports; reply; assign severity.
- [ ] Review funnel and retention numbers.
- [ ] Post one prompt or update.
- [ ] Ship a hotfix only if a P0/P1 requires it; announce the build.

### Close-out

- [ ] Send exit survey and interview invites.
- [ ] Thank testers; explain what happens next.
- [ ] Revoke Access; archive the Access list.
- [ ] Export events, feedback and applications to CSV.
- [ ] Delete raw data after the retention window; confirm deletions.
- [ ] Write the findings report and roadmap.
- [ ] Run the go/no-go review.

### Incident response

1. Acknowledge in Discord within 1 hour during office hours.
2. Reproduce; capture diagnostics and build ID.
3. If access is broken, check Cloudflare Access/DNS first.
4. If a build is bad, roll back to the previous Pages deployment.
5. If data/privacy is involved, stop collection, preserve evidence, notify the owner, follow the privacy process.
6. Post a short status update; close the loop when fixed.

---

## 16. Deliverables

- Landing page + application flow.
- Protected alpha build with consent, telemetry, feedback and diagnostics.
- Tester guide, surveys, interview guide, comms templates.
- Access list, D1 database, dashboards/queries.
- Daily triage log.
- Findings report: executive summary, metrics vs targets, themes, evidence, prioritised recommendations, bug list, appendix.
- Go/no-go recommendation and next-cycle scope.

---

## 17. Open questions (blockers only)

1. **Cloudflare access:** Can you add the build team to the Cloudflare account for `playprojectbreakout.com`? We need Pages, Access, D1 and DNS. Nameservers already point to Cloudflare.
2. **Contact/legal identity:** What public email should `hello@`, `privacy@` and `alpha@` forward to? What name/entity should the privacy notice and tester agreement use?
3. **Tester pool:** Do you already have 20–30 people, or should recruitment be part of the plan? If public, which communities may we approach?
4. **Dates:** Is January 5–15, 2027 realistic, or should we shift?
5. **Incentives:** Is the ~$750 budget approved, or should we use credits only?
6. **Support:** Who is on point for Discord/email during the test?

Everything else has a default in this plan and can be changed without blocking preparation.
