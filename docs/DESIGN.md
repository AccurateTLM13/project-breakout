# Project Breakout / game design

## Pitch

An offline, first-person speedball circuit. Five players per team. You are the Raptors' flex player and caller, not a floating commander. Pick a breakout, read the flight of paint, choose which edge to expose and decide whether to bump or wait. Being hit takes you off the turf for that point, not out of the match. Change the team play between points and live with the consequences in the standings.

The sports-game lineage is a reason for purposeful mechanics, not a source of game assets, title treatments, teams, courses or exact rules. See `JOURNAL.md` for the supporting reading and design decisions. All teams, field layouts, equipment profiles, branding and format here are fictional. This is a game design, not real-world equipment guidance.

## Modes

- Quick Match offers six tournament layouts, reversible side lanes, three rival squads, Club/Open/Pro opponent behavior, a single point or race to two or three. Play or watch the same simulation. Quick play counts for player experience but never alters the Cup table.
- Breakout Cup: a four-team round robin followed by a championship and a third-place game. Each fixture is Open, race to two, on that round's published layout. After your result, the remaining pair also contest a full simulated match. Qualifier ranking uses wins, point differential, points won, then stable entry order. The final and placement results determine the four final positions; the W/L and differential columns remain qualifying records. Start the next season without losing the roster.
- Practice: 90 seconds alone against five moving, returning, non-shooting opponents. Unlimited replenishments but a real reload interval. Tags and paint accuracy are reported without affecting standings, record or XP.
- Spectate: Quick Match's watch action runs ten bots. Cycle first-person views and an overhead broadcast. Between points in this mode play advances automatically. Once eliminated in a normal match, follow living teammates only. No opponent camera or overhead while a competitor, no taking possession of an AI player.

## Point contract

Three-second audible count. Looking and changing hands are possible during the count, but moving and firing are gated. Each competitive point has a 75-second live clock. There is no health bar: the first simulated direct paint impact on a player's hit volumes takes them out. Friendly paint counts but earns no tag credit. Cosmetic fragments and stains cannot hit twice. Only a player still live after impact resolution can score at the opposing center buzzer. Entering its small scoring zone automatically registers the press. Otherwise eliminating the entire other team wins the point. Same-tick trades are possible; the whole tick resolves first.

At time, more live bodies wins, then the most advanced live player. Exact ties or a complete trade fall back to the first successful opposing tag, then the seeded lot if no such tag exists. A single point is awarded and the winning score ends the fixture. A point break resets players, paint, contacts and ammo, but not the score and match stats. The shortened format and end conditions favor quick offline sessions. They are not an exact professional league rulebook.

## Field language

The nominal 36 by 46 game-unit turf is mirrored across midfield, with a starting arch at each end. The base arrangement has a low snake rail on the left, triangular doritos on the right, cans and bricks at posts, corners and inserts, and larger midfield towers. Mirroring reverses both the physical lanes and callout vocabulary. Palm Circuit has a low central Home, Spillway lines corrugated pipe walls around a split center gate and Split Peak changes the vertical cover profile. Switchyard splits midfield around twin towers, High Desert exposes low islands and Timberline adds paired outside rails. The diagram and simulation use the same coordinates.

Balanced, Snake pressure, Center rush and Dorito overload set five initial assignments. Select a player and cycle their destination or click a near-side bunker in the playbook. Occupied destinations swap, so two routes never claim the same initial slot. The human's line and callout are a recommendation, not auto-movement. Route lines indicate a nominal route: the bot's individual choice of edge can shift it. On the field, call a lane, order a push or hold cover. These are time-limited instructions, not guaranteed outcomes. Teammates can still duck, finish a route, avoid a teammate, or react to a more urgent sighting.

## Feel and feedback

Movement has acceleration, bounded stamina, continuous head-height transitions and short committed slides and dives. Acceleration is shared across both movement axes. Direction changes, braking and momentum into a slide affect the runner's path. Paint inherits a fraction of the runner's velocity. The reticle reflects spread from movement, recovery and repeated shots. Focus and crouch reduce spread. A held side snap moves the camera and the exposed volumes; releasing pulls them in. A player's hand affects shot origin, kit model and exposed equipment volume. Focus narrows the view without adding a sight attachment. The two colors of paint are readable through the air, on vinyl and in the elimination feedback. Swapping the finish changes the first-person kit, not the identity colors.

Quick Match offers Open, Pump only, Pump 10 and Limited 30. Both pump variants restrict the full roster. Pump 10 and Limited 30 give each player their stated paint allowance per point and zero pods. A player without paint still counts for team survival and can win at the buzzer. Bots in these formats conserve paint for recent sightings. The two pumps require a separate cycle action and a fresh trigger press. Relay P cycles in 25 ticks and Meridian P in 38. Reloading cannot bypass the cycle.

In unrestricted paint games, hoppers trade capacity for reload time. A reload replaces the remaining contents and charges one of three reserve pods on completion. Fictional marker profiles trade off cadence, spread and pace. Fresh supplies are issued each point. There is no real-world hardware simulation or operator procedure. On the HUD, home is chartreuse, visitors coral; five bars under each name are players still active. The team radio appears low left and paint supply low right. Elimination, pressure, hit confirmation, crowd, directional pops, call tones and the horn use an offline Web Audio mix. The synthesized menu loop starts only after an input gesture.

## Rosters

Each athlete has a name, number, role, pace, aim and read attribute. The human controls decisions; read controls AI latency. Raptors start with Rookie (renameable), Vega, Banks, Cruz and Frost. The rivals are Havoc, Surge and Onyx with distinct opening preferences. The Raptors' first player has 100 initial XP. Every completed non-spectated competitive fixture grants each Raptor 80 XP plus 60 for a win and 20 per credited tag. Profile level is 1 + floor(XP / 500). Every 320 XP adds one to the athlete's three attributes, up to 14 increases. Progression is automatic, not a store. No purchases, login, remote service or competitive matchmaking.

## Art direction

Distressed custom lettering, angular club marks and high-contrast graphite and acid-lime graphics tie together the cover, field, jerseys, diagrams, markers and broadcast HUD. The live game uses stylized procedural athletes instead of reproducing the photographic menu. The physical sport, team identity, bright outdoor atmosphere and moving color are the visual references, not military scenery or ranks.
