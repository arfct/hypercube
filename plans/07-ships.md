# Ships

## Settled

- Every player owns one ship (proposed, page question 05), small grid, three layers deep, flown by the Autopilot by default and by the owner when zoomed in (page section 03).
- Six ship blocks: Hull, Thruster (bottom layer, acceleration where it faces), Gun (fires forward), Cargo (scoops ore by flying through it; full cargo flies heavy), Scanner (reads Richness and Habitability), Extractor beam (breaks ore off asteroids; also the welder) (section 05).
- A ship is a small factory: with ore in its cargo it lays frames and welds any Tier 1 structure anywhere (section 03). Workshops build ships; ships build bases (section 05).
- Death leaves a wreck; the owner fetches their stuff back in a loaner the Autopilot flies (section 03; page question 07 proposes this over respawn in the bay).
- A ship cut in half stops on the far side; thrust only in directions you have Thrusters (section 07).
- One interior deck: every system is a room; a hit through the roof breaches a room and its system goes dark until welded (section 07).

## Open

1. Page question 07: wreck plus loaner and salvage run, or respawn in the bay minus cargo.
2. Page question 05: ships per player. One is proposed; an RTS layer invites a small fleet.
3. Page question 03: does anyone walk the passageways. Cheapest is nobody.
4. Capacity: how much Cargo holds per block, how fast the Extractor beam breaks ore, what a Scanner reveals at what range.
5. What the starter ship is: a fixed component every player begins with, or a bare cockpit on a Landing Pad.
6. Vehicles: the page names them (small grid, wheels on the bottom layer) and says nothing else.

## Proposed

1. Wreck and loaner. The loaner is a fixed component (cockpit, one Thruster, one Cargo) that the Autopilot flies from the home bay to the wreck; the salvage run is grinding the wreck back into cargo. Respawn minus cargo is the fallback if wrecks pile up in play.
2. One ship. A second ship is a base module (a Turret, an Attractor) or a crewmate.
3. Nobody walks. The interior exists for systems and damage. The figure that leaves the ship to build works outside the hull; see [12-player-builder.md](12-player-builder.md).
4. Cargo holds 10 ore per block; the beam breaks 1 ore a second; the Scanner reads any body in the sector from anywhere in it.
5. A fixed starter component, the ship in FIG. 03 (12 cells, three layers), so every crew starts from the same drawing and the first act is refitting it.
6. Reversed by plan 19: a vehicle is a grid on a planet's face with wheels or hover or flight thrusters, carrying more and reaching less than a ship.

## Depends on

- Plan 06 for the grid and the editor.
- Plan 04 for flight and orders.
- Plan 09 for damage.

## Exit test

- The FIG. 03 ship as a component, flyable in the S2 world, refitted in the editor, scooping ore by order.
- A ship destroyed, a wreck left, the loaner sent, the wreck ground back into cargo, all appearing in the away log.
- Capacities in this file replaced by tuned values.
