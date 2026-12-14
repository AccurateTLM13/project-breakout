# Pump playtest

Open [the offline build](../../dist/index.html) and select **Quick Match → Pump 10 → Switchyard**. Pick Relay P for a quicker stroke or Meridian P for a tighter group. A shot spends one of ten balls for the point. Release fire and tap V, middle click or D-pad right. The meter shows when the next shot is available. A player out of paint can still score at the buzzer.

## Matched bot comparison

Each row covers the same 36 starting conditions. Both teams' paint and opposing tags are summed. The tag percentage is opposing tags divided by shots. A buzzer win ends the point even with opponents still live.

| Game | Shots per point | Tag percentage | Buzzer wins | Players who ran dry |
| --- | ---: | ---: | ---: | ---: |
| Open | 180.5 | 3.8% | 7 / 36 | 0 |
| Pump only | 42.1 | 16.4% | 10 / 36 | 0 |
| Pump 10 | 40.2 | 16.8% | 10 / 36 | 27 |
| Limited 30 | 59.6 | 11.8% | 6 / 36 | 0 |

The [paired sample](paired.json) uses single points seeded 9300 through 9335, covering all six fields in both orientations at each difficulty. Each group of four shares the seed, field, flip, breakout plan, skill and opponent. Bots change their decision-making under restrictions. These results describe their behavior and do not predict a human player's accuracy. A separate [108-match league](../league.json) exercises multi-point transitions.

## Local checks

- `npm.cmd run verify:full` ran type checks, 26 automated tests, the league, the offline build, [a Cup fixture](../browser.json), controller navigation and [the new formats in Chromium](balanced/results.json).
- `node tests/pump.mjs --gpu` exercises the same new-game flow on High in offline Edge. See [render and input observations](high/results.json).
- Both new-game runs use keyboard, mouse and a synthetic standard controller. No physical controller or packaged Windows executable was tested.

## High screenshots

[Relay P](high/relay.jpg) · [Meridian P](high/meridian.jpg) · [Match plan](high/setup.jpg) · [Pump prompt](high/pump.jpg) · [Result](high/result.jpg)

![Switchyard](high/switchyard.jpg)

![High Desert](high/high-desert.jpg)

![Timberline](high/timberline.jpg)
