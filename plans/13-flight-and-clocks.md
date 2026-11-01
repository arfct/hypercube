# Flight and the two clocks

Amended 2026-10-26: a navigation target set by one tap, the full-speed-and-brake profile the autopilot flies it with, and the ETA, as open question 6 and its proposal.

## Settled

- A planet's space is shown, not only computed: a ring at 2.5 radii appears faint when your ship is within twice that of the nearest planet and lights chartreuse while it holds there.

- Landroid's physics flies every ship; authoritative on the server, predicted on clients. Gravity wells are the terrain (page section 06).
- Command by default, pilot by choice: at the map a ship takes an order and the Autopilot flies it; zoomed in, the owner takes the stick. Same physics, different controller (decision 2).
- Orders are go, scoop, haul, build, return (page section 02). An order can outlast a session (section 04, step 4).
- Thrust only in directions the ship has Thrusters; full cargo flies heavy (section 05 and 07).
- Piloting switches the camera to an overhead perspective view that follows the grid (plan 20); the map keeps the dimetric view.
- At the system layer, a move within the sector shows its range and fuel cost before it is ordered (plan 20). Fuel is a resource a ship carries and burns per move; this reopens "Fuel" on the page's cut list (section 09), a group decision, and makes fuel the fourth mined-or-fabricated thing a ship needs (plan 30).
- A planet is reached by entering its space, a radius round the body; nothing lands by contact and ships pass through bodies (decision 16). Descent to the surface and liftoff are commands, plan 16.
- Fuel, as built with plan 47's Thrust and mass: Carbon (refined by the Kit from Graphite, on every surface), carried in the cargo and burned only by thrust in space, in proportion to the thrust asked: 1 Carbon per 60 s of full thrust per Thruster, per 40 s per Thruster Mk2; Ion thrusters burn Power instead. Surface and orbit moves, descent, liftoff and warp burn none. A ship keeps 6 Carbon when it unloads and tops up to 6 from the pool where it unloads; a dry ship cannot take an order or the stick (`NO FUEL`), and one that runs dry under way ends its order and drifts. Fetching a dry ship with a loaner, and fuel by distance shown before an order, are not built.
- Orbits take days of sim time: the innermost planet goes round in 2 days and the others by Kepler's ratio to it (period as orbit^1.5, so about 3.4 to 52 days for the outer planets of the seeds sampled), from `INNER_ORBIT_PERIOD` in `game/sim/constants.ts`; spins stay at one turn a minute. Landroid's periods (12 to 30 minutes for the innermost) made bodies cross the map within a session, so a planet's space, its bases and an autopilot's target moved under the player, and every client had to draw a fast-moving body exactly in step with the server's clock (docs/netcode.md). At days per orbit the innermost turns 7.5 degrees an hour, still a pure function of time and seed, and a tenth of a second of clock error moves a planet by under a unit. A world stored with the old periods takes the new ones on load (state v10); a ship holding in a planet's space is moved by the planet's jump at the switch, so it keeps its offset, and bases, loose ore and surfaces are stored relative to the planet. This supersedes proposal 2's "an hour's orbit".
- A tap on a target while piloting hands the ship to the autopilot as a navigation target; the stick is taken back by the first key or drag (plan 12, model point 10). The damping setting (plan 12, model point 8) applies under both controllers.

## Open

1. Page question 01, the two clocks: orders want sim time faster than the wall clock, piloting wants wall clock. The three options on the page are a small world at wall clock; one global speed that drops to real time while anyone pilots; a piloted encounter as its own real-time instance while the map waits.
2. How fast sim time runs at the map, and whether it varies with how many are online.
3. What piloting adds that the Autopilot cannot do: the page lists scoop by hand, salvage, scan, jump, build on what you find (section 04, step 2). Whether any of those is pilot-only.
4. Latency: how much the client predicts and how corrections show (spike S8).
5. Fuel: what it is made from, how a ship refuels (docked at a grid with fuel in its pool, plan 32), and whether running dry strands a ship or only slows it.
6. How the autopilot flies a navigation target: the speed it holds, when it brakes, and what the ETA in the telemetry is computed from.

## Proposed

1. The second option: one global sim speed, dropping to wall clock while anyone in the sector pilots, per sector. A sector with a pilot in it runs at 1×; other sectors run at the map speed. This keeps one world and one clock per sector, and makes the cost of piloting visible to the crew (their ships in that sector slow down). Spike S3 tests all three before this is confirmed.
2. Map speed is a world constant, proposed at 10×, so an hour of sim time takes six minutes at the map. (Orbits now take days, Settled above.)
3. Nothing is pilot-only. Piloting is a better way to do the same things, as in Landroid, where the Autopilot can fly everywhere the finger can.
4. Predict the piloted ship only; everything else is drawn at the server's last state with interpolation. Built: [docs/netcode.md](../docs/netcode.md) has the table and the latency numbers.
5. Fuel is refined from one ore kind (plan 31) and held in a Cargo block like any resource; a move at the system layer costs fuel by distance and mass; a dry ship drifts on and can be fetched by a loaner with fuel aboard. Surface and orbit moves cost no fuel; launch costs a fixed amount. Warp costs fuel by a separate table.
6. Full speed, then brake. The autopilot commands the lower of the speed limit and the speed from which it can still stop over the remaining distance at its braking rate (55 percent of the main engine, so the brake has margin against gravity), which makes the flight accelerate to the limit, cruise, and brake to arrive; the go, scoop and haul orders already fly this profile and a tap target is one of them. The ETA is the time of that profile from the ship's present speed, accelerate, cruise, brake, over the straight-line distance, shown in seconds beside the target in the telemetry; it ignores gravity and the detour round the star, so it is a floor, not a promise.

## Depends on

- Spikes S1 (physics port), S3 (clock options), S8 (latency).
- Plan 12 for the plane, lift levels and collision rules the physics runs under.
- Plan 03 for how the server ticks and catches up.

## Exit test

- S3's decision record replacing proposal 1 above.
- Two people in one sector: one gives an order at the map, one pilots; both see the same ship positions, and the pilot's ship responds within the latency S8 names.
- An arrival in a planet's space reported in the log, and no event for passing through a body.
- A tap on a planet from the stick: the telemetry shows TGT and ETA, the ship reaches the speed limit, brakes and arrives in the planet's space, and the flight takes no less than the ETA shown at the tap.
