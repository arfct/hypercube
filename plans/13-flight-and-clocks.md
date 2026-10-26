# Flight and the two clocks

## Settled

- Landroid's physics flies every ship; authoritative on the server, predicted on clients. Gravity wells are the terrain (page section 06).
- Command by default, pilot by choice: at the map a ship takes an order and the Autopilot flies it; zoomed in, the owner takes the stick. Same physics, different controller (decision 2).
- Orders are go, scoop, haul, build, return (page section 02). An order can outlast a session (section 04, step 4).
- Thrust only in directions the ship has Thrusters; full cargo flies heavy (section 05 and 07).
- Piloting switches the camera to an overhead perspective view that follows the grid (plan 20); the map keeps the dimetric view.
- At the system layer, a move within the sector shows its range and fuel cost before it is ordered (plan 20). Fuel is a resource a ship carries and burns per move; this reopens "Fuel" on the page's cut list (section 09), a group decision, and makes fuel the fourth mined-or-fabricated thing a ship needs (plan 30).
- A planet base is reached by a real landing into the gravity well; a Landing Pad is where a ship sets down without a hard landing (section 03).

## Open

1. Page question 01, the two clocks: orders want sim time faster than the wall clock, piloting wants wall clock. The three options on the page are a small world at wall clock; one global speed that drops to real time while anyone pilots; a piloted encounter as its own real-time instance while the map waits.
2. How fast sim time runs at the map, and whether it varies with how many are online.
3. What piloting adds that the Autopilot cannot do: the page lists scoop by hand, salvage, scan, jump, build on what you find (section 04, step 2). Whether any of those is pilot-only.
4. Latency: how much the client predicts and how corrections show (spike S8).
5. Fuel: what it is made from, how a ship refuels (docked at a grid with fuel in its pool, plan 32), and whether running dry strands a ship or only slows it.

## Proposed

1. The second option: one global sim speed, dropping to wall clock while anyone in the sector pilots, per sector. A sector with a pilot in it runs at 1×; other sectors run at the map speed. This keeps one world and one clock per sector, and makes the cost of piloting visible to the crew (their ships in that sector slow down). Spike S3 tests all three before this is confirmed.
2. Map speed is a world constant, proposed at 10×, so an hour's orbit takes six minutes at the map.
3. Nothing is pilot-only. Piloting is a better way to do the same things, as in Landroid, where the Autopilot can fly everywhere the finger can.
4. Predict the piloted ship only; everything else is drawn at the server's last state with interpolation.
5. Fuel is refined from one ore kind (plan 31) and held in a Cargo block like any resource; a move at the system layer costs fuel by distance and mass; a dry ship drifts on and can be fetched by a loaner with fuel aboard. Surface and orbit moves cost no fuel; launch costs a fixed amount. Warp costs fuel by a separate table.

## Depends on

- Spikes S1 (physics port), S3 (clock options), S8 (latency).
- Plan 12 for the plane, lift levels and collision rules the physics runs under.
- Plan 03 for how the server ticks and catches up.

## Exit test

- S3's decision record replacing proposal 1 above.
- Two people in one sector: one gives an order at the map, one pilots; both see the same ship positions, and the pilot's ship responds within the latency S8 names.
- A landing on a Landing Pad and a hard landing without one, both reported in the log.
