# Autopilot orders: follow, the shift queue and the path on the ground

Amended 2026-11-15: the Go menu lists only destinations the ship can reach now (`canGo` returns no reason): Go to the selection and Haul to base only when allowed, Home when it can go there, the recent fields and planets (sent to or selected) that are reachable, the fields detected on the ship's face (seen by the crew or shown by a Material sensor's scan, not worked out, nearest first), and Warp rows only for lanes it can take. Pilot stays. Nothing greyed with a reason is listed.

Written 2026-11-10, from a request after the 2026-11-08 playtest and issue #192 ("Double-clicking another player should start following them", "Draw the path on the ground"). Amends plan 13 (the autopilot is one order), plan 54 (the second tap on a selected rock) and plan 44 (the selection's ring). Issue #174's rule stays: a double-click goes to what was clicked, never to something the player did not pick.

## Prior art

| Game | Order | Modifier | Drawn |
|---|---|---|---|
| Warcraft II and III | Move, Attack, Patrol, Harvest (gold, lumber), Return cargo; a right-click picks the order from the target (ground moves, a mine harvests, a friendly unit follows) | Shift + order appends to the unit's queue; a plain order empties the queue and replaces the current one | WC3: with the unit selected and Shift held, the queued waypoints as a line with a marker at each |
| StarCraft and StarCraft II | the same right-click rule; Follow is Move on a unit, which tracks it and never ends while the unit lives | Shift appends; up to about 16 queued in SC2 | SC2: the current leg and the queued legs as lines with a flag per waypoint, shown while selected or with Shift held |
| Age of Empires II | Shift-click waypoints for Move | Shift appends | flags at the waypoints |

What carries over: the target decides the order (one gesture, the double-click this game already uses for Move), Shift appends, a plain order replaces, follow is move-on-a-unit that never ends on its own, and the queue is drawn as legs with a marker per order. What does not: there is no selection of units (a player has one ship), so the queue is always the player's own ship's and always drawn.

## The rock bug

Reported: after harvesting one rock you cannot click the rock next to it; either the pathing or the circle gets in the way.

Reproduced headless (`scripts/orders-path.mjs`, the adjacent-rock case; a scratch replay of the client rule): two rock cells side by side, A harvested, then B tapped.

| Candidate | Finding |
|---|---|
| The pick (`pick3`) | Picks the rock under the ground plane at z = 0, while rock piles stand 0.5 to 2.5 cells tall; at an angle the pick lands a cell behind the pile drawn under the pointer. Not the block, but the reason for the slop below. |
| **The second-tap rule** (`tap()`, plan 54) | **The cause.** A tap within one cell of the selected rock "clears it, whatever the cell under it". The selection stays on A after A is cleared, so every tap on any of A's eight neighbours sends `clear` for A again; the server answers NOT ROCK (or THE FIGURE IS OUT while the builder is still out) and B is never selected. The one-cell slop was there to absorb the pick's error above. |
| The circle | The selection ring for a rock has a radius of one cell, so it is two cells across and drawn over every neighbour (overlay, no depth test): it hides that B is a separate pile. It intercepts no input (it is a WebGL line), but it makes the bug look like occlusion. |
| The harvest state machine | `clearRock` refuses with THE FIGURE IS OUT while the builder is walking to A or back (about 3 s for an adjacent rock), so even a correct tap on B right after A was refused. |
| The autopilot's arrival radius | Not involved: harvesting rock gave no order. |
| Found on the way: the pick behind the camera | From a tilted surface view a planet or a station below the horizon projected with a near-zero depth, so its pick radius came out in the billions of pixels and it won every tap on the ground: a double-click there selected a moon instead of moving. `pick3` now drops points outside the clip depth. |

Fix (Settled 8 to 10): pick rock by marching the pointer's ray down through the pile heights, so the cell picked is the pile drawn under the pointer; the second tap must land on the selected cell itself; the selection drops when its rock is cleared; harvesting a rock is an order that waits for the builder, so a second rock ordered while the builder is out runs when he is back; and the marker is the cell's square.

## Settled

1. **The target decides the order.** A double-click (a double-tap) on: open ground of your face is **Move** to the cell (as now); interior rock is **Harvest rock**; a field is **Harvest field**; another player's ship is **Follow**; a base is **Go to the base**; a planet or loose ore keeps what the second tap did (Go, Scoop). Your own ship keeps its zoom.
2. **A plain double-click replaces** the current order and empties the queue. **Shift + double-click appends** to the queue; with no order running the appended order starts at once.
3. **Touch: double-tap and hold.** The second tap held for `HOLD_MS` (450 ms) before lifting appends, as Shift does. A double-tap is two taps whose presses are under `DOUBLE_TAP_MS` (400 ms) apart, measured press to press so the hold does not break it.
4. **Keys are read by `e.code`**; Shift is the pointer event's `shiftKey` or the held ShiftLeft/ShiftRight that already raises the drive speed (Shift alone still never takes the stick).
5. **What ends each order:**

   | Order | Message | Ends when |
   |---|---|---|
   | Move | `order move x y` | the ship is stopped in the cell, or it leaves the face |
   | Harvest rock | `order clear x y` | the builder is back with the Stone; or the rock is gone, the cargo is full, or there is no way |
   | Harvest field | `order scoop target field face` | the cargo is full or the field is spent (as now) |
   | Follow | `order follow target=<ship id>` | never on its own: only a new plain order, the stick, or the target leaving (another face, another surface or space, a lane, offline from the world) |
   | Go to a base | `order go target=<base id>` | at the base's area or on its pad (as now) |
   | Haul, Home | `order haul`, `order return` | unloaded at the base, set down at home (as now) |

6. **The queue is sim state.** `ship.queue` holds the waiting orders as the client sent them (`kind`, `target`, `field`, `face`, `x`, `y`); the server validates each one twice, its shape when appended and the full refusal (`orderRefusal`) when it starts, because a queued Move cannot be checked against where the ship will be. An order refused at its start is logged (`<ship> skipped <order>: <reason>`) and the next one starts. At most `ORDER_QUEUE_MAX` (8) orders, the current one included; one more is refused with QUEUE FULL.
7. **The stick, Dock and a new plain order empty the queue.** Taking the stick (any path) is a plain order in Warcraft's sense.
8. **The path on the ground.** On a surface, with the ship on the face shown: the current leg solid, along the path the ship will drive (the sim's `findPath` round rock and structures); the queued legs dashed, straight from one order's end to the next; a numbered square at each order's end (1 the current). Follow is a solid line to the target ship, at every tier where both are drawn. Lines and markers are the ship's cyan, drawn over the ground (overlay).
9. **The rock marker is the cell's square:** the selection of a rock is the outline of its cell at the pile's top, chartreuse, not a ring. Samples and everything else keep the ring.
10. **The second tap on a selected rock must hit that cell** (the ray pick of Settled 8's fix); it sends Harvest rock, plain or appended by Settled 2 and 3. A tap on a neighbouring rock selects it.
11. **The queue's count is in the telemetry** (was Open 1; built): the EXE line reads `+N QUEUED`, since the corner is capped at five lines.

## Proposed

1. `ORDER_QUEUE_MAX` 8 and `HOLD_MS` 450 are first guesses.
2. **Follow keeps `FOLLOW_CELLS` (3) behind** on a surface: drive toward the target's cell round what blocks, brake inside 3 cells. In space it is the autopilot's steer onto the target's position and velocity with an arrival distance of `DOCK_RADIUS`. Follow is accepted on the same face of the same body, or both in space in the same sector, and refused otherwise (NOT ON YOUR FACE, NOT IN SPACE WITH YOU).
3. **Harvest rock drives into the builder's range** (`FIGURE_RANGE_CELLS` along a walkable path), stops, sends the builder (`clearRock`), and waits for him; if the builder is already out on other work it brakes and waits (WAITING). The order is accepted for interior rock seen on the ship's face (not the range); the range check is at the send.
4. **Away (fast-forward), only the current order is run**, as now; a Move ends in its cell, a Harvest rock or a Follow waits. The queue resumes live when someone is in the world. A queue that runs away is a later change (plan 15).
5. **The Go menu's rows append with Shift held** (Home, Haul, recent destinations), the same rule as the double-click. Touch has no Shift there; it uses the double-tap and hold on the target.
6. Toasts: an appended order toasts QUEUED <n>: <what>.

## Open

1. Whether agents (plan 53) get a `queue` flag on their order tools. Not built; their orders still replace.

## Depends on

Plan 13 (the autopilot), plan 54 (rock, the builder's walk, fog), plan 55 (an order that crosses faces stays one order), plan 60 (Go to a base ends in its area).

## Exit test

- `npm test` with `scripts/orders-path.mjs`: a plain order replaces the queue and Shift appends; the cap; each order completing and the next starting (Move then Harvest rock then Move); Harvest rock driving into range, waiting for the builder and ending with the Stone; the adjacent rock ordered while the builder is out on the first and harvested right after; follow tracking a ship that drives away and ending when it leaves the face; Go to a base after a Move; the stick emptying the queue; the client's rules (`client/orders.js`): the order a double-click makes from each kind of hit, the second tap on a selected rock only on its cell, and the legs drawn for a queue.
- Screenshots at 1280 x 800 and 390 x 844: a queue of three or more orders drawn on the ground; the square rock marker; two signed-in players, one following the other.
