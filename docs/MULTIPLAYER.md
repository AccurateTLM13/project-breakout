# Multiplayer boundary

The alpha is deliberately single-player. Nothing in this repository opens a socket, hosts a lobby or fakes a remote player. This note records the seam that a future online build must use, so the current game does not have to be rewritten to get there.

## What already exists

- `Match.step(input)` advances exactly one 1/60 s tick. It has no React, Three.js, DOM, storage or timer dependency. `step(input, driven)` accepts externally ordered `Controls` per player id for lockstep remote humans; slots without an entry stay bot-driven, so offline play is unchanged. `Match.checksum()` hashes quantized authoritative state for per-tick desync detection.
- Every match is seeded. `Match.random()` is a local LCG, and bots consume it in a fixed order. Bots read the same public state a remote player would read; they never read the local player's input or future samples.
- The player's intent is already a small value object (`Controls` in `src/sim/player.ts`): movement axes, look deltas, fire, pump, stance, call. That is the wire-shaped unit.
- Presentation is downstream. `HudSnap`, `ResultSnap`, the replay tape and the arena all read the match; they never write it. `src/ui/dailyStore.ts` is the only storage edge for Daily Breakout, and `src/sim/daily.ts` stays pure.
- `tests/simulation.test.ts` replays the same seed plus the same human command stream twice and asserts a tick-for-tick state hash. That test is the determinism contract, not a rendering test.

## The rule for future work

Keep the simulation headless and deterministic; put every network concern outside it.

1. A client samples local intent once per fixed tick and appends `{ tick, controls }` to an input journal. It does not step the authoritative match before the command is ordered.
2. A transport adapter (WebSocket, WebRTC data channel, LAN, whatever wins) exchanges journals. No transport types enter `src/sim`.
3. The authority orders commands for a tick, every peer calls the existing `Match.step` with the ordered inputs, and peers exchange a cheap state checksum. Divergence is repaired with a snapshot, not by trusting the renderer.
4. Reconnect starts from a snapshot plus the tick number; it never replays the whole match.
5. Accounts, matchmaking, lobbies, voice, moderation and anti-cheat are separate product layers. They must not become prerequisites for the offline career.

## Known determinism limits

- The same build on the same engine is deterministic, as the command-stream test shows.
- Cross-browser or cross-version floating point can differ in the last bits. An online build should quantize inputs, use a fixed math profile, and verify checksums before shipping competitive play.
- The career save is local and user-controlled by design. It is not an online trust boundary and should never be used to seed a ranked match.

## Intentionally absent

No sockets, no lobby UI, no bot-backfill, no fake "searching for players" state, no remote profile. The public alpha earns its next cycle on the single-player tournament and Daily Breakout first.
