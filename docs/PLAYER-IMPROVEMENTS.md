# Project Breakout player improvement log

**December 19, 2026** · Research snapshot against [main at fdfb0a1](https://github.com/AccurateTLM13/project-breakout/tree/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec) · [Current playtest form](../.github/ISSUE_TEMPLATE/playtest.yml)

**Start by making a lost point worth playing again.** A curious player should know where to go, why they got tagged and what to try next. An experienced player should be able to test a breakout, call a lane and tell whether the team responded. Both can use the same field, bots and replay.

The first comparison I would run pairs **PB01** with **PB02**. Give one group the existing welcome and replay. Give another a playable first move and a shortcut to their own elimination. Then stop prompting. Watch who chooses another point and whether their next decision changes. Test **PB03–PB05** with regular players on the same layout.

## What the evidence suggests

- **Explain disputed hits before changing the physics.** A [Backyard Paintball player and its developer][G9] disagreed about a hit behind cover. That dispute shows how easily a player can lose trust. We have no evidence here of a Breakout collision bug. Our [paint simulation](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/sim/paint.ts) records an impact position and participants. The [replay](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/sim/replay.ts) does not retain a named body region or a unique ball ID. Show the recorded position. Verify extra data before drawing an exact path or naming a mask hit.
- **Make the opening a team decision.** [MAX’D][G1] let people plan opening fire as well as destinations. [Paintball players][P1] independently asked for that distinction. Our [setup](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/ui/Screens.tsx) already assigns destinations and our [bots](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/sim/tactics.ts) already cover lanes. First show who took the call. Then test deeper assignments.
- **Teach through the field.** [First-day advice][P2] includes both learning names and limiting the number of instructions. A [review of XField][G5] found an empty field inadequate for testing a plan. Let a player inspect one bunker, then immediately try the route with opposition.
- **Protect quick solo play.** A [Steam player][P3] wanted to fill a private game with bots. [Snapshot VR][G7] pairs team play with practice. A friend challenge can test sharing cheaply, but it cannot establish demand for live play by itself. Ask partners which experience they missed.
- **Offer different ways to belong.** [Infinite][G4] gives players lineup and team choices. [Greg Hastings Paintball 2][G2] includes recreational formats. Try a returning rival for competitive players and one flag game for recreational players before funding a new environment.

## How to use this log

The [Project Breakout improvement log workbook](../outputs/01a2772d-d762-7ec3-84e0-fbc6dba3bba1/Project-Breakout-Improvement-Log.xlsx) is the editable queue. Keep status, decisions and session observations there. This page preserves the original research and IDs. The two files do not sync. Reconcile by ID when publishing a new snapshot. A proposal is a testable idea, with no development commitment.

First means the next questions to test. Next extends an existing system. Later changes a format, adds infrastructure or needs a stronger demand signal. Size is relative to the first experiment. **S** changes a view or prompt, **M** connects existing systems and **L** adds rules, persistence or service work. Players means people who already play paintball. Rec players are the subgroup most interested in recreational play. Both includes people new to the sport.

## First experiments

| ID | Improvement | Audience | Smallest useful change | How to judge it | Evidence |
| --- | --- | --- | --- | --- | --- |
| PB01 | **Teach one playable first point** (M) | Newcomers | Offer a skippable point on Palm Circuit. Highlight one bunker, prompt one snap, then let a teammate ask for a lane call. Fade prompts and restart instantly. | On the next unaided point, can they reach their assigned cover and state both win conditions? Compare with welcome alone. | [G6][G6], [P2][P2] |
| PB02 | **Show how my tag happened** (M) | Both | At the break, open two seconds before the selected elimination. Freeze the recorded impact and show both views. Label friendly paint. Offer the last controlled slot after a takeover. | Can the player identify the side and cause, then choose a different action? Check a trade, friendly tag and takeover. Never reveal opponents mid-point. | [G9][G9], [G7][G7] |
| PB03 | **Walk the field from the diagram** (M) | Both | Preview a selected bunker from the player’s height. Pair the local callout with a plain description and highlight its shape. Offer a silent walk before returning to the same plan. | Ask the player to find the named bunker from spawn, then flip the field. Check both directions without a permanent overlay. | [G5][G5], [P2][P2], [G10][G10] |
| PB04 | **Make teammates answer a call** (M) | Players | Show one short reply from the bot that actually commits. Use the teammate number and lane. Give a reason if nobody can cover. Expire stale information. | Call a lane, hold and push. Can the caller name who acted or why nobody did? Compare each response with actual movement and paint. | [G7][G7], [P1][P1] |
| PB05 | **Rehearse the opening again** (M) | Players | Run the first eight seconds against bots from Setup. Reset the same starting state, vary one route and compare who reached cover. Keep all practice separate from XP. | Change one route in two runs. Can the player describe the tradeoff? Repeating identical inputs reproduces the opening and leaves saves untouched. | [G1][G1], [G5][G5], [G7][G7] |

## Next improvements

| ID | Improvement | Audience | Smallest useful change | How to judge it | Evidence |
| --- | --- | --- | --- | --- | --- |
| PB06 | **Match prompts to the active device** (S) | Newcomers | Show the current keyboard binding or mapped pad action for the next task. Provide a usable route to range reset and marker selection on a pad. | With a physical pad, enter Practice, switch sides, reload, reset the range and return. Then switch to remapped keys and verify labels. | [G3][G3], [G8][G8] |
| PB07 | **Pin a lane to an opening route** (L) | Players | Add one optional cover lane per back player. Show a short arrow and end the assignment on a newer call, obstruction or empty hopper. | Run mirrored openings with and without an assignment. Confirm the lane gets paint when clear, allies stay safe and the default seed stays stable. | [G1][G1], [P1][P1] |
| PB08 | **Compare the plan with the run** (M) | Players | In overhead replay, overlay dashed planned paths on actual trails for the opening. Flag late arrivals and early tags using the active point’s plan. | Can a captain explain one failed route and revise it? Check a mid-match plan change, a flipped layout and a blocked runner. | [G1][G1], [G5][G5] |
| PB09 | **Test whether the bots cover each other** (M) | Players | First record repeatable examples of self-blocked paint, stalled moves and paired runs. Tune only reproduced failures, starting with one layout. | Watch the same seeds before and after. Tally stuck pairs and blocked opening shots, check both sides and preserve distinct difficulty levels. | [G2][G2], [G3][G3] |
| PB10 | **Explain the teammate handoff** (S) | Newcomers | On the first handoff, show the watched player’s number, remaining paint and a device-specific switch prompt. Confirm possession once. Leave watching available. | After an early out, can the player opt in, name the controlled teammate and distinguish the handoff from respawning? | [G6][G6], [G3][G3] |
| PB11 | **Practice finishing a close point** (M) | Both | Start a repeatable one-against-two with the clock nearly out. Offer a reverse role and a limited-paint variation. Explain the winning condition after each attempt. | Can the player win two different ways and explain the clock result? Verify trades, zero paint and no career side effects. | [S1][S1], [G7][G7] |
| PB12 | **Check snap, slide and dive timing** (M) | Players | Use a slow-motion practice view to compare press, movement, exposure and recovery. Correct visible mismatches before discussing faster movement. | Players predict when they are exposed on each edge. Check both hands, high and low cover, motion off and a real controller. | [G3][G3], [G8][G8] |
| PB13 | **Make sound useful under pressure** (M) | Both | Compare the existing mix against brief team voices with matching captions. Let the player lower crowd and calls separately. Keep location cues limited to known information. | On speakers, headphones and muted play, can testers distinguish a call, nearby impact and elimination? Check overlapping calls for fatigue. | [G7][G7], [P2][P2] |
| PB14 | **Read team and paint without color** (S) | Both | Test high-contrast symbols, lane labels and distinct line patterns. Keep team identity independent of glove or kit color. | In a grayscale capture, can a player identify friendly paint, their route and the opposing team? Retest with players who have color vision differences. | [G9][G9] |
| PB15 | **Recognize support play** (M) | Players | At the break mark one observed event, such as a call followed by a teammate’s safe arrival. Show timestamps and a replay link. Keep XP unchanged. | Can a zero-tag player point to a useful action? Suppress unrelated events and never claim the call caused an arrival. | [G7][G7], [P1][P1] |
| PB16 | **Compare two kits in the same drill** (S) | Both | Keep the last two runs side by side with marker, hopper, mode, hits, shots and reloads. Compare equivalent target patterns and explain pump timing. | Can a newcomer choose a kit for a reason and an experienced player reproduce the test? Verify stats and saved gear are unchanged. | [P1][P1], [G4][G4], [G9][G9] |
| PB17 | **Give the squad a history** (M) | Players | Save a compact season recap, a close rival and one team milestone. Let players replay a past matchup as an exhibition. | After a new season, can the player name a rival and choose a rematch? Verify old saves, import, storage limits and no duplicate rewards. | [G4][G4], [G2][G2] |
| PB18 | **Invite a friend to beat a result** (M) | Both | Offer a copyable, versioned challenge code with stock squads, fixed kit and seed. Keep it separate from Daily streaks. Include a short result summary with no personal data. | Two fresh profiles with different XP get the same start and outcome for identical inputs. Test expired versions, midnight and invalid codes. | [G8][G8], [P3][P3] |

## Larger bets

| ID | Improvement | Audience | Smallest useful change | How to judge it | Evidence |
| --- | --- | --- | --- | --- | --- |
| PB19 | **Give the team a recognizable kit** (M) | Both | Preview original crest shapes, jersey patterns and numbers in a local exhibition preset. Keep opponent contrast and the Cobalt finish intact. | Identify teammates at field distance on two graphics settings. Verify existing saves load and every cosmetic leaves match stats unchanged. | [G4][G4], [P1][P1] |
| PB20 | **Try a small three-a-side match** (L) | Newcomers | Prototype one compact 3v3 exhibition with the same buzzer and one-hit rules. Compare with the guided 5v5 before adding a permanent mode. | Ask each group which format they would replay. Verify non-five-player spawns, HUD, AI, replay and result handling before widening scope. | [S1][S1], [G7][G7] |
| PB21 | **Test a running match clock** (L) | Players | Try a separate timed exhibition with a shared clock, clear pit interval and optional concession. State how a tie ends. Leave Cup rules alone. | With one point remaining in the lead or behind, do teams change decisions? Test expiry during a tag, concession and pit break. | [S1][S1], [G4][G4] |
| PB22 | **Try a recreational objective** (L) | Rec players | Test one center flag on an existing field before commissioning an outdoor venue. Define pickup, drop, return and an AI carrier role. | Can recreational players explain the objective and request another game? Bots must defend and retrieve, even after the carrier is tagged. | [G2][G2], [G3][G3] |
| PB23 | **Save a play for teammates** (M) | Both | Start with an opt-in local still of a finished point, score, route and time. Hide callsigns by default. Consider short clips only if the still is useful. | Can another player explain the play from the saved image? Verify no private link or profile data, no live scouting and graceful cancellation. | [G7][G7], [P1][P1] |
| PB24 | **Build and share a layout** (L) | Players | Start with a mirrored template and a few moveable bunkers. Validate spawns, clearances and paths. Test locally against bots before accepting a versioned layout code. | A second player can recreate the field. Reject overlaps and blocked starts. Both sides complete a seeded game without corrupting official layouts. | [G1][G1], [G6][G6], [G7][G7] |
| PB25 | **Play a private match with a friend** (L) | Both | Test demand with the challenge in PB18. If players still want synchronous play, scope two invited players with bot fill and a private room before public matchmaking. | Require a separate decision on hosting and moderation. Test control ownership, disconnect, rejoin and identical results. Keep solo play available. | [G1][G1], [G5][G5], [P3][P3] |

## A practical playtest

1. Use a fresh profile on an identified build. Include newcomers, recreational players and regular speedball players. Record input device and prior shooter experience separately. Use different first-time participants for the current welcome and the prototype to avoid teaching them the answer.
2. Ask the player to start a one-point Club game on Palm Circuit, Open, with the default lineup. Let them decide how to start. Note the first place they hesitate. If the configuration itself requires help, record it before setting up a comparable point.
3. At the break ask “What happened?” and “What would you change?” Let the player navigate. If they were never tagged, leave the hit question unobserved. When they take over a teammate, keep track of whose elimination they discuss.
4. Return control with the neutral prompt “You can stop whenever you like.” Record whether they voluntarily start another point **before** requesting any more tasks. Distinguish a player choosing to stop from a session cut short. Ask what made them continue or stop.
5. For returning players, switch one assignment on a mirrored field. Ask who covered the move. Check their explanation against the actual run. For a recreational player, also ask what they miss from playing with friends.
6. Compare observed counts within each audience and build, including how many had the opportunity. Keep negative examples. A voluntary second point is a short-session signal. Record a later, unprompted return separately before drawing conclusions about lasting interest.

**Decision rule.** Prioritize reproducible failures that block play. For design changes, look for repeated independent examples and better unaided decisions than the baseline. Rework a feature if players succeed only with coaching or experienced players lose control. Keep audience disagreement visible. A tiny pilot can expose confusion, but cannot estimate market demand.

**Record keeping.** Give a new idea the next unused PB number. Log the build, field, mode, anonymous observation and player’s reason. Use one row per session in Playtests. Reference additional ideas in notes. Record the decision, date and evidence with its backlog item. Use Verified only after the proposed check passes on an identified build. Preserve rejected ideas with their reason.

## Existing features and boundaries

- The [public welcome](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/ui/AlphaWelcome.tsx) and [invited alpha briefing](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/alpha/AlphaBriefing.tsx) differ. Record the entry path. Keep any consent choice separate from the lesson.
- The [live HUD](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/ui/Hud.tsx) already offers takeover. [Match rules](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/sim/match.ts) require a live teammate. [Controls](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/ui/Menu.tsx) already support keyboard rebinding. Check the actual build when older design notes disagree.
- [Daily Breakout](https://github.com/AccurateTLM13/project-breakout/blob/fdfb0a1aec48b14fc598d64b6f51a3d235aff7ec/src/sim/daily.ts) selects the same fixture by day but uses the local squad and gear. A comparable challenge needs a version, fixed roster and loadout, plus a separate result record. Preserve both existing saves and streaks.
- Preserve [marker identities](MARKER-STANDARD.md), the short offline Cup and [simulation authority](MULTIPLAYER.md). Recheck against current builds before implementing. Rendering optimization is a separate effort. Any service, sharing feature, licensed content or change to the core rules needs its own decision.
- Research used published material and repository inspection. No competitor playthroughs, human Breakout sessions or representative survey were conducted for this log. The repository issue search returned no player reports at review. Private feedback may exist. Community comments suggest questions. They cannot tell us how often a problem occurs.

## Source notes

The first nine games have published feature descriptions or reviews. G10 is a watch item only. The observations below refer to the cited versions. A review of a launch build does not establish the current state of a game.

| Ref | Game or topic | Platform | Evidence | Observation |
| --- | --- | --- | --- | --- |
| G1 | [Greg Hastings’ Tournament Paintball MAX’D][G1] | Xbox | Publisher | The manager lets you assign an opening destination and a lane to shoot. The field editor works with split-screen play. |
| G2 | [Greg Hastings Paintball 2][G2] | Xbox 360 | Critic | The reviewer liked the choice of speedball, woodsball and recball careers but saw bots hit their own cover and stall. |
| G3 | [NPPL Championship Paintball 2009][G3] | Xbox 360 | Critic | A reviewer described training and field creation alongside frustration when one button meant either a dive or a vault. Bots sometimes clustered. |
| G4 | [Infinite Tournament Paintball][G4] | PC | Store listing | Career links drafts and lineup choices with a series of events. Players can create a team, practice with bots or play online. |
| G5 | [XField Paintball 3][G5] | PC | Critic, 2017 | A reviewer could walk fields and assign routes but could not test them against bots at review time. An empty lobby stopped play. |
| G6 | [2D Paintball][G6] | Browser and PC | Store listing | The developer describes a competitive browser game with a learning curve. The PC listing includes a level editor and local play options. |
| G7 | [Snapshot VR][G7] | PC VR | Store listing | Teams coordinate around one-hit play. The game offers bot practice, training targets, tracked performance and shareable layouts. |
| G8 | [Fields of Battle][G8] | Android and iOS | Developer, 2014 | The launch announcement describes gesture-based movement, leaning and rotating score events that compare individual runs. |
| G9 | [Backyard Paintball][G9] | iOS | Player reviews | One player liked simple play but felt unsafe behind cover. The developer disputed shooting through bunkers and asked for a specific location. Another liked familiar gear. |
| G10 | [Paintballers MLPB 2025][G10] | PC | Announced only | Steam listed the game as coming soon at review. The pitch includes field training, editable controls and multiple formats. |
| P1 | [What players want in a game][P1] | Paintball community | Discussion, 2025 | Participants asked for breakout targets, personal kit colors and a way for casual players to understand the sport. Opinions on simulation depth varied. |
| P2 | [Introducing a new teammate][P2] | Paintball community | Discussion | Suggestions included walking the field, naming bunkers and pairing a new player with a teammate. One reply warned about too many tips at once. |
| P3 | [Playing with a small group][P3] | PC | Player review, 2025 | One December 2025 reviewer of Infinite wanted bots to fill a game with friends. The page filters for negative reviews, so this is a failure example only. |
| S1 | [National Xball League][S1] | Organized paintball | League formats | The league describes both three-player sides and clock-based five-player X-Ball with repeated points and a buzzer. |

[G1]: https://investor.activision.com/node/16436
[G2]: https://www.worthplaying.com/article/2010/10/21/reviews/77686-xbox-360-review-greg-hastings-paintball-2/
[G3]: https://www.tech-gaming.com/stock-class-nppl-championship-paintball-2009-reviewed/
[G4]: https://store.steampowered.com/app/1341160/Infinite_Tournament_Paintball/
[G5]: https://worthplaying.com/article/2017/8/10/reviews/104710-pc-review-xfield-paintball-3/
[G6]: https://store.steampowered.com/app/696880/2D_Paintball/?l=english
[G7]: https://store.steampowered.com/app/1133580/Snapshot_VR/
[G8]: https://www.prweb.com/releases/the_1_extreme_sports_fps_franchise_does_it_again_greg_hastings_paintball_presents_fields_of_battle_on_android_ios_kindle_devices_and_ouya/prweb11705325.htm
[G9]: https://apps.apple.com/us/app/backyard-paintball/id6476069313
[G10]: https://store.steampowered.com/app/2706090
[P1]: https://www.reddit.com/r/paintball/comments/1nhrva2/core_features_youd_expect_in_a_paintball_video/
[P2]: https://www.reddit.com/r/paintball/comments/1u4az3c/what_is_something_you_always_tell_new_speedballers/
[P3]: https://steamcommunity.com/app/1341160/negativereviews/?browsefilter=toprated
[S1]: https://www.nxlpaintball.com/playing-formats
