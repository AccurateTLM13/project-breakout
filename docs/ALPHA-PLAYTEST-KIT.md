# Private Alpha — Playtest Kit

Copy-paste material for running the 10-day test. Pair with [PRIVATE-ALPHA.md](PRIVATE-ALPHA.md) and [ALPHA-TECH.md](ALPHA-TECH.md).

---

## 1. Test charter

**Product:** Project Breakout, single-player 5v5 speedball, desktop browser.  
**Build:** `0.3.0-private-alpha.1`  
**Cohort:** 24 invited testers; 8–10 moderated sessions, 6–8 interviews.  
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

## 2. Moderated session script (45 minutes)

### Before the session

- Confirm consent to record (optional) and to anonymous telemetry.
- Send the build link and ask them to use a desktop browser.
- Ask them to close other heavy tabs.
- Have the task list, observation sheet and timer ready.

### Opening (5 min)

> "Thanks for helping. This is an early private alpha of a 5v5 paintball game. I'm testing the game, not you. There are no wrong answers. Please think aloud as you play — what you notice, what confuses you, what you expect. I may stay quiet so I can see what the game teaches on its own. You can stop at any time."

- Confirm 18+ and the tester agreement.
- Confirm they are on the build ID shown in the footer.
- Start recording only if they explicitly agree.

### First impressions (5 min, no help)

- Open the game. Do not explain anything.
- Ask: "What do you think this is? What would you do first?"
- Note the first click, hesitation and any misread labels.
- If they ask for help, say: "What would you try?"

### Task list (25 min)

Read each task, then stay quiet. Record success, time, errors and quotes.

| # | Task | Success looks like |
| --- | --- | --- |
| 1 | Start a Quick Match with the default settings. | Reaches the match without help. |
| 2 | Play one point. Explain what happened and why. | Can describe tags/buzzer and the outcome. |
| 3 | Change the field, opponent and difficulty. Start again. | Finds the setup controls; understands the change. |
| 4 | Start a Tournament qualifier. Find the standings. | Reaches the Cup and understands the next fixture. |
| 5 | Play today's Daily Breakout. Find your best/streak. | Finds the Daily entry and the result state. |
| 6 | Try Practice. Then try the Shooting Range. | Finds both modes; understands the difference. |
| 7 | Open Settings. Change mouse sensitivity. Rebind one action. | Completes a rebind and confirms it works. |
| 8 | After a point, open the replay. Switch camera. Scrub. | Finds replay and understands the camera. |
| 9 | Export your career. Import it in a private window. | Completes the transfer and sees the same record. |
| 10 | Get tagged. Take over a teammate. Call a push. | Uses takeover and a call without help. |
| 11 | Find the feedback button. Send a test report. | Completes the form; diagnostics included. |
| 12 | If available, try a second browser or a gamepad. | Notes differences; no blocker. |

### Open play and questions (10 min)

- "What did you want to do that the game would not let you do?"
- "What was the most confusing moment?"
- "Was the difficulty fair? Too easy, too hard, or right?"
- "Would you play another match right now? Why?"
- "What would make you come back tomorrow?"
- "If you could change one thing, what would it be?"
- "Did you feel the breakout choice mattered?"
- "Did you trust the hit feedback and the tag feedback?"

### Close (5 min)

- Ask them to complete the post-session survey.
- Ask for permission to quote them anonymously.
- Thank them and explain the incentive and next steps.
- Note any bugs to reproduce with the build ID and diagnostics.

---

## 3. Observation sheet

```
Tester:            Build:             Date:
Browser/OS:        Input:             GPU:
Session length:    Moderated: Y/N     Recording: Y/N

Time to first match:
Time to first completed point:
Time to first completed match:
Modes tried:
Cup reached:       Daily played:      Replay used:
Settings/rebind:   Save export:       Feedback sent:

Confusion points (timestamp + quote):
Bugs (severity + steps):
Performance notes (FPS, stutter, load):
Emotional beats (delight, frustration, boredom):
Quotes:
Top 3 changes the tester asked for:
Researcher notes:
```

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

## 7. Interview guide (20–30 minutes, 6–8 testers)

### Warm-up

- Tell me about your history with paintball and competitive shooters.
- What did you expect before you opened the build?

### First experience

- Walk me through your first five minutes. What did you notice first?
- When did you feel you understood the goal?
- What did you almost do that turned out to be wrong?

### The point loop

- Describe a point you remember. What happened, and why?
- How did you decide where to go at the breakout?
- Could you tell when you were hit? By whom? Did it feel fair?
- Did the buzzer objective matter, or did you mostly chase tags?
- What did you look at most on the HUD?

### Progression and return

- What made you start a second match? Or not?
- How did the Cup feel? Did you know what was next?
- Did Daily Breakout change how you thought about returning?
- What would make you play tomorrow?

### Usability and trust

- Show me how you would change a setting or rebind a key.
- Did you ever lose progress or worry about losing it?
- Did anything feel unfinished in a way that broke trust?

### Close

- If you could give the team one instruction for the next build, what would it be?
- Anything I did not ask that matters?

---

## 8. Invite email

**Subject:** You're in — Project Breakout private alpha

Hi {{name}},

You're invited to the Project Breakout private alpha. It's a free, single-player 5v5 speedball game that runs in a desktop browser. No install, no account.

**Test window:** {{start}}–{{end}}  
**Build:** {{build}}  
**Your link:** https://alpha.playprojectbreakout.com  
**Sign in with:** {{email}} (one-time PIN)

What I'm asking:

- Play at least 3 sessions of 20–40 minutes.
- Complete the 3-minute entry survey before your first session.
- Send at least one in-game feedback report per session.
- Join the Discord for updates and support: {{discord}}
- Complete the 10-minute exit survey at the end.

This is an early build. It may crash, and local progress may change between builds. Use **Settings → Export career** if you care about a run.

You'll receive a $25 gift card after 3 sessions and the exit survey. Interview participants receive an additional $25.

Before you start, please read the tester agreement and privacy notice: {{links}}.

Thanks for helping. Your feedback decides what we build next.

— {{sender}}

---

## 9. Welcome / Day 0 email

**Subject:** Start here — Project Breakout alpha day 0

Hi {{name}},

Your access is live. Start with the 3-minute entry survey: {{entry_survey}}

Then:

1. Open https://alpha.playprojectbreakout.com and sign in with {{email}}.
2. Read the in-game briefing and choose whether to share anonymous telemetry.
3. Play one Quick Match on the defaults. Don't read a guide first — I want to see what the game teaches you.
4. Try one Cup qualifier and today's Daily Breakout.
5. Send one feedback report from the in-game button.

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

Please complete the 10-minute exit survey: {{link}}

If you'd like to go deeper, book a 20-minute interview: {{calendar}}

After the survey, I'll send the gift card and a short summary of what we learned. Access closes on {{date}}; export your career first if you want to keep it.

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

Your gift card is on its way. If it hasn't arrived by {{date}}, reply here.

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
- Cohort, dates, build, sessions, interviews, surveys, telemetry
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
- Interview quotes (anonymised)
- Telemetry queries
- Build IDs and changelog
```

---

## 16. Analysis prompts

- Which moment produced the strongest positive reaction? Can we do more of it?
- Where did the most testers hesitate? Is that a teaching problem or a design problem?
- Which feature was ignored? Was it invisible, unnecessary, or badly timed?
- Did the players who returned differ from those who did not? How?
- Which complaint appeared in telemetry and interviews independently? That is the strongest signal.
- What would we fix if we could only fix three things?
- What should we deliberately not build yet?
