# Private Alpha — Playtest Kit

Copy-paste material for running the 10-day test. Pair with [PRIVATE-ALPHA.md](PRIVATE-ALPHA.md) and [ALPHA-TECH.md](ALPHA-TECH.md).

---

## 1. Test charter

**Product:** Project Breakout, single-player 5v5 speedball, desktop browser.  
**Build:** `0.3.0-private-alpha.1`  
**Cohort:** 24 invited testers, all unmoderated. No interviews — playing does the talking.  
**Duration:** 10 days.  
**Core question:** Is the current bare loop understandable, fun and worth another development cycle?

### What we are testing

- First-run comprehension and time to first meaningful action.
- The breakout choice and the point loop.
- Match readability, fairness and difficulty at Club.
- Cup progression and the reason to play again.
- Daily Breakout as a return hook.
- Settings, rebinding, replay and save portability.
- Performance and stability on real hardware.

### What we are not testing

- Multiplayer, matchmaking, accounts, monetisation.
- Mobile or touch.
- Final art, final audio, final balance.
- A public launch message.

---

## 2. Tester guide (what testers see)

Nobody is watched and nobody is interviewed. Testers play on their own
schedule; the guide just points at what's worth trying and where to speak up.

> Play however you like — that's the test. If something confuses, breaks or
> delights you, hit the in-game feedback button or drop it in Discord. The
> people who want real change speak up; silence plus telemetry tells its own
> story too.

Worth trying at some point (not homework):

| # | Try this | What it tells us |
| --- | --- | --- |
| 1 | Start a Quick Match on the defaults. | Whether the first run teaches itself. |
| 2 | Play a full point, then a full match. | Whether tags/buzzer and the outcome read clearly. |
| 3 | Change the field, opponent and difficulty. Play again. | Whether setup controls make sense. |
| 4 | Start a Tournament qualifier. Find the standings. | Whether the Cup gives direction. |
| 5 | Play today's Daily Breakout. Check your best/streak. | Whether Daily is a return hook. |
| 6 | Try Practice, then the Shooting Range. | Whether the modes explain themselves. |
| 7 | Open Settings. Change sensitivity. Rebind one action. | Whether controls are findable and trustworthy. |
| 8 | After a point, open the replay. Switch camera. Scrub. | Whether replay is discoverable and readable. |
| 9 | Export your career. Import it in a private window. | Whether save portability works in the wild. |
| 10 | Get tagged. Take over a teammate. Call a push. | Whether takeover and calls land under pressure. |
| 11 | Send one feedback report from the in-game button. | Whether the feedback path itself works. |
| 12 | If you have one handy, try a gamepad. | Input differences and blockers. |

---

## 3. What to watch (telemetry, not people)

The evidence comes from how the build is used. Per tester cohort, watch:

```
Invite -> access login -> first match -> first point -> first match completed
Cup qualifier started:    Daily played:      Second-day return:
Replay opened:            Settings opened:   Save exported:
Feedback reports sent:    Client errors:     p50 FPS / p95 frame time:

Where sessions end early:
Modes ignored:
Confusion signals (repeated setup views, instant quits, error spikes):
Voluntary feedback themes:
Top 3 changes testers asked for unprompted:
```

A complaint that shows up in telemetry *and* in voluntary feedback is the
strongest signal there is. A feature nobody touches is also an answer.

---

## 4. Entry survey (before first session, 3 minutes)

1. How old are you? (18–24 / 25–34 / 35–44 / 45+)
2. Country/timezone.
3. How would you describe your paintball experience? (none / rec / tournament / pro)
4. How would you describe your competitive FPS experience? (none / casual / ranked / tournament)
5. What browser and OS will you use?
6. What input will you use? (mouse + keyboard / gamepad / both)
7. How many sessions can you play in the next 10 days? (1–2 / 3–5 / 6+)
8. What do you expect from a browser paintball game? (open)
9. What would make this alpha a success for you? (open)
10. Consent to anonymous telemetry and the tester agreement. (yes/no)

---

## 5. Post-session pulse (2 minutes, after sessions 1, 2 and 3)

Rate 1–5 (1 = strongly disagree, 5 = strongly agree):

1. I understood what I was trying to do.
2. The controls felt responsive.
3. I could tell what was happening during a point.
4. The difficulty felt fair.
5. I had fun.
6. I wanted to play another match.
7. I knew where to go next.

Open:

- What was the most confusing moment?
- What did you want to do that you could not?
- Did anything feel unfair or broken?
- One thing to keep; one thing to change.

---

## 6. Exit survey (10 minutes, day 10)

Rate 1–5:

1. Overall, I enjoyed the alpha.
2. The game was easy to understand.
3. The controls felt good.
4. The matches were readable.
5. The difficulty was fair.
6. The Cup gave me a clear goal.
7. Daily Breakout gave me a reason to return.
8. The game ran well on my hardware.
9. I would play this again.
10. I would recommend it to a friend who likes paintball or competitive shooters.

Open:

- What was the best moment?
- What was the worst moment?
- Which mode did you play most? Why?
- Which mode did you ignore? Why?
- What are the top three things we should fix or build next?
- Did you ever want to stop? What almost made you quit?
- Did you understand the difference between Quick Match, Cup and Daily?
- Did the breakout choice change how you played?
- Did you use the replay, settings, rebinding or save export? Why or why not?
- How did the game compare to your expectation of a browser paintball game?
- Would you join a second alpha? (yes / maybe / no)
- Anything else we should know?

---

## 7. Prompts that invite speaking up (optional, in Discord)

No interviews. A few open prompts across the test give anyone who wants
change a door to walk through — nobody is chased for answers.

- "What was the first thing that confused you?"
- "What did you want to do that the game wouldn't let you do?"
- "Was the difficulty fair? Where did it feel cheap, either way?"
- "Did the breakout choice matter, or was it noise?"
- "What would make you come back tomorrow?"
- "If you could change one thing in the next build, what is it?"

Quote testers anonymously in the findings report; ask before using a name.

---

## 8. Invite email

**Subject:** You're in — Project Breakout private alpha

Hi {{name}},

You're invited to the Project Breakout private alpha. It's a free, single-player 5v5 speedball game that runs in a desktop browser. No install, no account.

**Test window:** {{start}}–{{end}}  
**Build:** {{build}}  
**Your link:** https://alpha.playprojectbreakout.com  
**Sign in with:** {{email}} (one-time PIN)

What I'm asking: play when it suits you over the test window. That's it.
No interviews, no homework. If something confuses, breaks or delights you,
the in-game feedback button and the Discord ({{discord}}) are there — the
people who want real change speak up. There's an optional 3-minute entry
survey if you feel like it: {{entry_survey}}

This is an early build. It may crash, and local progress may change between builds. Use **Settings → Export career** if you care about a run.


Before you start, please read the tester agreement and privacy notice: {{links}}.

Thanks for helping. Your feedback decides what we build next.

— {{sender}}

---

## 9. Welcome / Day 0 email

**Subject:** Start here — Project Breakout alpha day 0

Hi {{name}},

Your access is live. Optional 3-minute entry survey if you feel like it: {{entry_survey}}

Then:

1. Open https://alpha.playprojectbreakout.com and sign in with {{email}}.
2. Read the in-game briefing and choose whether to share anonymous telemetry.
3. Play one Quick Match on the defaults. Don't read a guide first — I want to see what the game teaches you.
4. Try one Cup qualifier and today's Daily Breakout.
5. If anything stands out — good or bad — send a feedback report from the in-game button.

If something breaks, post in `#alpha-support` with the build ID from the footer and, if possible, the diagnostics JSON.

Office hours: {{times}}.

— {{sender}}

---

## 10. Day 2 / Day 5 prompts

**Day 2 (Discord):**

> Day 2 check-in: What was the first thing that confused you? What made you want a second match — or not? Two-minute pulse survey: {{link}}

**Day 5 (Discord):**

> Day 5 challenge: play today's Daily Breakout and post your score (screenshot or text). I'll post mine. Pulse survey: {{link}}. Office hours tonight at {{time}}.

---

## 11. Exit email

**Subject:** Last call — Project Breakout alpha exit survey

Hi {{name}},

The alpha closes on {{date}}. Thank you for the time and the reports — they are already changing the next build.

If you have ten minutes, the exit survey is here: {{link}} — optional, like everything else in this test.

I'll share a short summary of what we learned. Access closes on {{date}}; export your career first if you want to keep it.

— {{sender}}

---

## 12. Thank-you email

**Subject:** Thank you — what we learned

Hi {{name}},

Thank you for testing Project Breakout. Here's the short version of what your feedback changed:

- {{finding_1}}
- {{finding_2}}
- {{finding_3}}

The next build will focus on {{next_focus}}. If you'd like to join the next alpha, reply "yes" and I'll keep you on the list.


— {{sender}}

---

## 13. Discord structure

```
#announcements        read-only updates, build notes, office hours
#alpha-general        tester chat
#alpha-feedback       structured feedback and discussion
#alpha-bugs           reproducible bugs (template pinned)
#alpha-support        access, crashes, hardware
#off-topic            everything else
```

Rules:

- Be respectful. No harassment, hate, or personal attacks.
- No sharing the access link or build outside the cohort.
- No spoilers of unannounced content (there is none yet).
- Report bugs in `#alpha-bugs`; use the template.
- Do not post personal information about yourself or others.
- The team may remove access for conduct or security reasons.

---

## 14. Bug report template

```
Build:
Browser / OS:
Input:
Mode / field / difficulty:
What happened:
What I expected:
Steps to reproduce:
Frequency:
Screenshot/clip:
Diagnostics JSON:
Severity: blocker / major / minor / polish
```

---

## 15. Findings report template

```
# Project Breakout Private Alpha — Findings

## Executive summary
- What we set out to learn
- What we learned (3–5 bullets)
- Recommendation: green / yellow / red
- Next cycle focus

## Method
- Cohort, dates, build, sessions, voluntary feedback, telemetry
- Limitations and biases

## Metrics vs targets
- Funnel table
- Retention table
- Experience scores
- Performance and stability
- Bugs by severity

## Findings
For each theme:
- What we observed
- Evidence (telemetry, quotes, clips)
- Why it matters
- Recommendation (now / next / later)
- Confidence

## Prioritised recommendations
| Rank | Change | Evidence | Impact | Effort | Confidence |
| --- | --- | --- | --- | --- | --- |

## Bug list
| ID | Severity | Status | Area | Summary |

## Appendix
- Survey questions and raw distributions
- Feedback quotes (anonymised)
- Telemetry queries
- Build IDs and changelog
```

---

## 16. Analysis prompts

- Which moment produced the strongest positive reaction? Can we do more of it?
- Where did the most testers hesitate? Is that a teaching problem or a design problem?
- Which feature was ignored? Was it invisible, unnecessary, or badly timed?
- Did the players who returned differ from those who did not? How?
- Which complaint appeared in telemetry and voluntary feedback independently? That is the strongest signal.
- What would we fix if we could only fix three things?
- What should we deliberately not build yet?
