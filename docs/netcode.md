# Netcode: what the server computes and what the client shows

Linked from [plan 03](../plans/03-server-and-state.md). The server is authoritative for everything; this file says, for each thing that moves or runs on a clock, who computes it, how the client draws it, and what it should be.

## The link today

- The server (one Durable Object per world) steps the sim every 50 ms (`DT`) and broadcasts the whole world state every second step, 10 times a second, plus at once after a land, dock, undock, found, extractor, turn or pause message. Each connection gets the state with only the ships it may see (`canSee`: your own, and others while signed in and online; plan 03); the sim keeps them all.
- The client sends input: stick messages (`pilot`) on every change and every 500 ms while piloting, orders, edits. While your ship is under your hand it also sends where the ship is (`pose`, below) every 100 ms while that changes. A `ping` carries its send time every 2 s; the server echoes it as a `pong`, which gives the client its round trip.
- The server's sim clock is not the wall clock: its tick timer drifts under load (0.82 to 0.89 of real time measured on a local worker). Nothing on the client may assume `state.t` advances at one second a second.

## The client clock

`client/predict.js`, `createClock`. One clock drives everything drawn: the server time at which a message sent now takes effect. It is the least-delayed state of the last 4 s carried forward at the server's fitted rate (a line fitted through the states' times against their arrival), plus the round trip, plus one step of margin so a new state never lands in the clock's future. It advances every frame at the fitted rate, slewed by at most 10 percent toward that target, so it never runs backward; it jumps forward only when more than 1 s behind (the first state, a tab back from the background).

## The table

| Thing | Computed by, now | Client shows it, now | Should be |
|---|---|---|---|
| Your ship in space | Your client, while the ship is under your hand (`poseOwned`: no order, pad, hold or lane): it steps the ship with `stepShip` (the same sim step) and your stick every frame and sends the result as a `pose`; the server takes it in place of its own step's (`acceptPose`) and steps the ship from there until the next. Under an order, on a pad, holding or in a lane: the server | Your client's own position: a new server state replaces everything about the ship but its position and motion. The server's is taken back when the ship leaves your hand, changes sector or surface on the server's side, or the two differ by more than `poseSlack` (1.5 s at the ship's top speed), as after a refused pose; then the last state is replayed as before and eased in by the spring (0.15 s) | As now |
| Your ship on a surface | Your client, the same way: `stepShip` runs Bolo's ticks (`surfaceTicks`). A face change across an edge you crossed is yours until the server's state catches up; a move to another face on the server's side is the server's | The same | As now; `scripts/pose-path.mjs` (in `npm test`) checks which poses the server takes and that a server state leaves your ship where you have it; `scripts/predict-path.mjs` checks the replay matches the server's step |
| Your ship docked, holding, in a lane | Server | Docked: fixed (pad landing is client animation, plan 12). Holding: rides its planet at the clock time. Lane: progress by the clock between the warp's `t0` and `t1` | As now |
| Other ships | Server; only the ships `canSee` allows are sent (plan 03) | Carried along their last velocity to the clock time (at most 0.5 s), riding their planet when holding, eased by the same spring at each state | Interpolated between the last two states, drawn a little in the past, if extrapolation shows wrong turns at high latency |
| Planets' orbits and spins, the star's spin | Pure functions of time and seed: `planetAt(p, t)`, `spinAt(body, t)`; the server uses them for gravity and holding. Orbits take days (the innermost 2, the rest by Kepler's ratio; plan 13); spins one turn a minute | Drawn at the client clock, every frame | As now |
| Bases in a planet's space, surfaces | Positions follow `planetAt` | Drawn at the client clock | As now |
| Loose ore | Server spawns (extractors) and removes (scooping, drift out of range); the position is `orePos(state, ore, t)`, a function of time | Drawn at the client clock from the last state's list | As now; a chunk scooped shows until the next state (100 ms) |
| The builder figure (welding trips) | Client only: `stepFigure` in `main.js`, welds committed one message each | Stepped every frame; a trip under way finishes even if a state reads the ship out of reach for a moment (the weld is then skipped, the frame waits for the next trip) | As now |
| The mining figure (a field trip) | Server: `tickFigure`, 50 ticks a second inside the step | Follows each state's position with a 0.1 s ease, facing the way it moves | As now |
| Delete shots | Server: `removeAt` in sim time, the piece goes when the shot lands | Drawn from the client's own shots list | As now |
| Warps | Server: `beginWarp` sets `t0` and `t1`; `arriveWarp` at `t1` | Galaxy mark and the countdown by the client clock | As now |
| Machines and Power | Server: `tickEconomy` every step (batches, charge, darkness) | The last state's Power report and machine states in the telemetry and the Computer menu | As now: nothing on screen moves with them |
| Mining progress | Server: the ship's `mining` accumulator | The telemetry bar from the last state | As now |
| The away log | Server | New lines flash for 3 s | As now |

A pose is refused, quietly, when the ship is not under your hand, names another sector, surface, or a face not across an edge (or across one by a ship that may not cross), has a non-number, lies off the surface or in a cell the ship cannot enter, is further from the server's position than `poseSlack`, or is further from the last pose taken than the ship's top speed covers in the sim time since plus 0.5 s. The server's position then stands, and the client takes it back at the next state.

Why the client: the server stepped your ship from your stick at the time the stick reached it, and the client from the clock time it predicted for that, so each state could put the ship somewhere other than where it was drawn and the spring pulled it there. Driving 12 s on a surface over `?lag=300&jitter=150` on a local worker, the largest move a server state made to your ship's model was 90 and 79 sim units, about a third of a 256-unit cell (12 and 14 of about 110 states over 50), before, and 0 in all four runs after; at rest the server's position and the client's were the same to the unit.

Why orbits take days: a planet is drawn from the client clock, not from the server's states, so any error in the clock shows as an offset between a planet and what rides it. With the 12 to 30 minute periods of Landroid's constants the innermost planet moved about 100 to 450 units a second, so the clock's slew after a correction, or a tab's jump forward, visibly slid planets and their holding ships; at a 2 day period it moves 0.6 to 2.5 units a second, so the clock's errors (tens of milliseconds) no longer show, and a body does not cross the map within a session.

## Testing on a slow link

- `?lag=300&jitter=150` on the game URL holds every incoming message 300 ± 150 ms (uniform), in order (`client/net.js`). Only incoming messages are held, so the measured round trip is the added lag while the stick reaches the server at once; the prediction assumes a symmetric link, so this test overstates the input mismatch.
- `node scripts/lag-probe.mjs <origin> <world> <lag> <jitter> <codeUrl>` signs in through the email-code gate, flies about 12 s on the stick (thrust, turns under thrust both ways, a coast) and samples your ship's drawn position each frame (`__dbg("track")`). It prints how far each frame strays from where the previous two frames carried it, in sim units: physical acceleration (1000 units/s²) strays under a unit a frame at 60 fps, and a snap to a server state strays tens to hundreds.
- `__dbg("clock")` gives the clock, the latest state's time, the round trip, the fitted rate and the lead.

Measured on a local worker (`wrangler dev`), headless Chrome at about 40 to 54 fps, ship speeds up to about 3,000 units/s:

| Link | Before: max stray | p99 | frames over 10 units | After: max stray | p99 | frames over 10 units |
|---|---|---|---|---|---|---|
| No added lag | 331 | 221 | 140 of 644 | 11.3 | 5.6 | 1 of 470 |
| 300 ± 150 ms | 529, 511 | 356, 366 | 187, 184 of about 650 | 18.3, 11.9 | 8.1, 6.8 | 3, 2 of 476 |

"Before" is `main` with only the sampling hook added; the residue after is the 50 ms sim step (the velocity changes once a step while frames come every 17 to 33 ms) and the eased corrections when the stick changes.
