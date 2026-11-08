# Movement

Amended 2026-11-07: plan 36's five stages make the thruster tiers gates, with their own blocks (Thruster T1, Flight thruster, Launch thruster, Orbital thruster, Thruster Mk3, Warp drive) and refusals; the face's edge is crossed by [plan 55](55-face-crossing.md); [36-tech-tree.md](36-tech-tree.md), Reach.

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

## Summary

Everything moves on a 2D plane. A vehicle turns and moves on the plane; a flying vehicle also lifts to a fixed height set by its thrusters: 1 cell for a hovercraft, 4 for a flyer, and space for a launch. Grounded vehicles carry far more, because mass sets mobility: turn rate and acceleration fall as cargo rises. Vehicles collide with fixed structures and pass through each other, so no client ever has to agree with another about a collision between two moving things. This plan sets the rules the sim and the renderer share; the two clocks and piloting are [13-flight-and-clocks.md](13-flight-and-clocks.md).

This plan reverses plan 22's cut of vehicles: a vehicle is a grid that moves on a planet's face, and the lift tiers are what distinguish it from a ship.

Amended 2026-10-26: model points 8 to 10 add the damping setting, the pointer and touch input while piloting and outside it, and tap to navigate; open questions 6 to 8 and their proposals follow.

![Fig. M1. Thruster tiers T1 to T6 and the levels they reach](img/thrusters.svg)

## Settled

- Landroid's physics flies every ship: thrust, drag, gravity wells (page section 06).
- Thrust only in directions you have Thrusters; full cargo flies heavy; a ship cut in half stops on the far side (section 07).
- Three layers: foundation (wheels on a vehicle, thrusters on a ship), interior, roof (decision 10).
- A planet is a cube and its top face is the build surface; reaching it is a real landing into the gravity well; a Landing Pad is where a ship sets down without a hard landing (section 03).

## The model

1. **The plane.** Position is (x, y) on a surface: one of a planet's six faces, or the sector plane in space. Height is a level, not a coordinate: 0 (ground), 1 (hover), 4 (flying), or space. A grid is at one level at a time; changing level is a transition with a duration, not a flight path. Space itself has two layers, orbit above a face and the system plane (plan 20); a launch arrives in orbit, and a burn leaves orbit for the system plane.
2. **Turning and moving.** A grid has a heading and a speed. Turn rate and acceleration come from its Thrusters (or wheels) divided by its mass. Built for acceleration in space with plan 47's Thrust and mass: thrust over mass against the starter's, clamped to half and one and a half times it; the turn rate is still the sim's constant. Movement is Landroid's integrator on the plane; on a planet the gravity well is replaced by ground friction at level 0 and by nothing at level 1 and 4.
3. **Thruster tiers.** Thrusters come in six tiers, and the highest tier on a grid sets how far it can go:

   | Tier | Reaches | Note |
   |---|---|---|
   | T1 | Level 0 | Wheels. No lift, no Power. |
   | T2 | Level 1, hover | Clears thirds (plan 21), nothing else. |
   | T3 | Level 4, flight | Clears any grid on the face. |
   | T4 | Orbit | Launch: the landing in reverse, piloted or by Autopilot. |
   | T5 | The system layer | Burns between planets and moons; costs fuel by distance and mass (plan 13). |
   | T6 | Warp | Jumps between sectors from the sector's edge (plan 10). Warp is a thruster tier, not a separate part. |

   A grid at level 1 clears ground pieces of ⅓ and ⅔ height and nothing else; at level 4 it clears any grid on the face; in orbit it has left the face.
4. **Grounded carries more.** Cargo blocks on a grounded vehicle hold more per block than on a ship (proposed 3×), and a grounded vehicle's wheels cost no Power. The trade is speed and reach: a grounded vehicle cannot cross what it cannot drive over, and cannot leave the face. Mass sets mobility on every grid: the page's "full cargo flies heavy" becomes a formula, turn rate and acceleration proportional to thrust over mass.
5. **Collision.** A moving grid collides with fixed structures: bases and, on a surface, rock (plan 16). It stops or slides along the face it hit, and the hit is logged if it was hard. Moving grids pass through each other, and every grid passes through bodies: planets, moons and stars are reached by entering their space, never touched (decision 16). Two ships, a ship and a drone, two vehicles: no contact. Guns and threat hit grids by position, not by contact, so passing through costs nothing the game wants.
6. **Why pass-through.** Collision between two moving things needs both clients and the server to agree on where both were at the same instant, which is the hard part of netcode and the reason spike S8 exists. Collision with fixed things needs only the server's position of the mover, which the client already predicts. The game loses ramming and loses traffic jams. It keeps every other kind of contact through weapons and the figure.
7. **Fixed structures are grids too.** A base is a grid at level 0 that does not move. Docking (plan 32) is a moving grid stopping adjacent to a Bay or on a Pad at the same level; there is no snap.
8. **Damping.** Every ship carries a damping setting. On, a ship that is not thrusting slows: a drag on its velocity, applied every tick while thrust is zero, so letting go of the stick brings it to rest. Off, there is no drag and the ship coasts under gravity alone until it thrusts again. The setting is a field of the ship in the sim, set through the pilot message and applied on the server, so every client sees the same flight; the autopilot flies under whichever is set. It shows in the telemetry as a line and is toggled by a button and a key.
9. **Piloting input.** Keyboard: A, D or the arrows turn, W, up or space thrust. Pointer: one finger, or the mouse button, dragged on the view boosts along the drag: the drag vector is taken on the ground plane, the ship's heading snaps to it, thrust is the drag's length over a fixed distance, clamped to full, and release is no thrust. Two steering modes, chosen in the Settings dialog (plan 38): Turn, the above; Direct, where the pressed direction (keys, stick or drag) is the direction to thrust in, in screen space, the ship turning toward it at its turn rate and thrusting once within 45 degrees of it. Two fingers dragged pan the camera from the ship; a pinch zooms the driving camera. Outside piloting, one finger or the mouse pans, pinch and wheel step the zoom path (plan 20), and a tap selects, orders or zooms. Pointer Events, each pointer tracked by its id, no library.
10. **Tap to navigate.** While piloting, a tap on a planet, a station, loose ore or the hub sets a navigation target: the ship leaves manual thrust, the order goes to the autopilot, the ship accelerates to the speed limit toward the target and the autopilot brakes to arrive (plan 13). The target and the ETA show in the telemetry; a key or the stick takes the ship back.

## Open

1. Whether a grid can be at a level between the three (a flyer at level 2 to clear a 1-cell wall).
2. Whether height matters to threat and Turrets (a hovercraft under a Turret's reach).
3. Whether stations in space move at all (plan 23 said not in v0.5).
4. Whether a grounded vehicle can be lifted by a flyer (carrying a vehicle to another face).
5. Whether the lift transition is instant, timed, or piloted.
6. Whether damping is on or off for a new ship, and how strong the drag is.
7. Whether a drag to boost turns the ship at its turn rate or snaps the heading, and what drag length means full thrust.
8. Whether a tap to navigate while piloting keeps the driving camera or returns to the level the ship was ordered from.

## Proposed

1. No. Three levels and space. A flyer clears everything on the face at 4; a hovercraft clears thirds only. Walls are what hovercraft go around.
2. Yes, as a flag per Turret rung: Tier 2 Turrets hit levels 0 and 1, Tier 3 all.
3. Not in v1.
4. Not in v1.
5. Timed, 2 s of sim time per level, drawn as the grid rising.
6. On. The drag is 0.5 per second of the velocity while thrust is zero (speed halves in 1.4 s, the speed limit falls to docking speed in 5 s), which is stronger than the 2 percent per second the first build applied to every ship at every tick and replaces it; with damping off there is none. Landroid has no drag, so off is Landroid's flight.
7. The heading snaps to the drag direction, since a 2D ship has no inertia in its heading and a lag between the finger and the thrust reads as a fault; full thrust at 80 CSS px of drag.
8. Keeps the driving camera, following the ship under the autopilot, with the stick hidden; the first key or drag takes the stick back and cancels the order.

## Depends on

- Plan 13 for piloting, orders and the two clocks.
- Plan 21 for thirds and block heights.
- Plan 32 for docking.
- Spike S1 for the physics port; S8 for prediction.
- [../sources/bolo-reference.md](../sources/bolo-reference.md) for the numbers to mirror from WinBolo and Orona (both GPL, read for numbers, never copied).

## Exit test

- In the S2 world, on a planet face: a grounded vehicle driving around a wall it cannot cross; a hovercraft crossing a ⅓ floor and stopping at a full cube; a flyer passing over the base; a launch into the sector plane and a landing back on a Pad.
- Two vehicles driven through each other with no contact; one driven into the base, stopping and logged.
- A vehicle loaded to full cargo turning measurably slower than empty, with the factor from the formula.
- In the game: a ship thrust to speed, the stick released, stopping within 6 s with damping on and still moving a minute later with it off, both tabs reading the same DAMP line; a drag on a touch screen moving the ship along the drag and release stopping the thrust; two fingers panning and a pinch zooming while piloting; a tap on a planet from the stick, the stick dropping and the autopilot landing there.
