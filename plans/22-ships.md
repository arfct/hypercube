# Ships

## Settled

- Every player owns one ship (proposed, page question 05), small grid, three layers deep, flown by the Autopilot by default and by the owner when zoomed in (page section 03).
- Six ship blocks: Hull, Thruster (bottom layer, acceleration where it faces), Gun (fires forward), Cargo (scoops ore by flying through it; full cargo flies heavy), Scanner (reads Richness and Habitability), Extractor beam (breaks ore off asteroids; also the welder) (section 05).
- A ship is a small factory: with ore in its cargo it lays frames and welds any Tier 1 structure anywhere (section 03). Workshops build ships; ships build bases (section 05).
- Ships are built and edited at the ship level of the zoom path (plan 20), one step in from wherever the ship is: space, a surface, or structure view, by the View menu's Ship row, a second tap on your own ship, EDIT SHIP while docked, or More's Edit ship row. Built as it works: the ship carries `pieces` on a 6 by 6 by 3 grid at half a structure's cell, starting as the FIG. 03 hull (proposal 5), and the structure view's editor is pointed at it with the same picker, figure and server validation; the pool is the ship's cargo, plus the docked base's pool; existing ships are edited the same way, not only built new; the change is shared through the world state, so the second tab sees the piece. Escape or Zoom out returns to the level it was entered from. The six ship blocks are not yet kinds of their own: a thruster is a peach slope and the cockpit a cyan cube, pieces with no effect on flight. A ship's mark at every level is drawn from its own pieces, centred on their footprint, so an edit shows wherever the ship is; taking the stick at the ship level leaves it.
- Death leaves a wreck; the owner fetches their stuff back in a loaner the Autopilot flies (section 03; page question 07 proposes this over respawn in the bay).
- A ship cut in half stops on the far side; thrust only in directions you have Thrusters (section 07).
- One interior deck: every system is a room; a hit through the roof breaches a room and its system goes dark until welded (section 07).

The starter and the start are "The ground start" below, which supersedes Open 5 and 6 and Proposed 5 and 6.

Damage, breaches, the wreck and the loaner are specified in [40-threat.md](40-threat.md), which supersedes proposal 1's detail; the Gun is a planned block there.

## The ground start

Settled 2026-11-03: the world builds nothing for its players. There is no hub; every base is one a player founds (plan 23), and the world gives a crew a planet and a vehicle.

- **The starter is a rover**, a minimal ground vehicle: a Cockpit (the Kit, a 10 U battery, holds 10), one Cargo (holds 10) and two Wheels on the foundation layer, four pieces on the ship's 6 by 6 by 3 grid. It holds 20 and starts empty. Wheels are an R0 ship block (1 Aluminum ingot, flat, plan 47). A ship with Wheels or any thruster drives on a surface; a ship with neither cannot move.
- **Ground only until a Thruster.** With no usable thrust the rover cannot fly: the surface's fly mode (over rock), Launch and every order that leaves the ground (Go to a body, Haul, Return, Warp, Scoop in space) are refused with `NO FLIGHT ENGINE`, `NO FUEL` or `NO POWER`, the sim's existing reasons. Driving, Scoop over a field, the figure's mining trips, Found base and every edit work on the ground.
- **Flight is built.** A ship's own grid is edited anywhere (plan 21), so the first Thruster (2 Aluminum ingot, 1 Ceramic: 6 Aluminum ore and 3 Clay through the Kit) is welded onto the rover on the ground, and Carbon from Graphite (the Kit, 3 to 1) is its fuel. With both it lifts off, holds in orbit and flies the system as every ship does. The 6 Carbon reserve of plan 47 starts with the first fuel thruster. Founding a base is not a way off the planet: pads take ships that already fly.
- **Everyone starts on one planet.** The world's home planet is a terran planet of the home sector, picked from the seed among those not holding the depot (any terran planet if every one does). A home sector with no terran planet makes the picked planet terran (`home: true` on the planet; its surface follows), so no one starts under a hazard (plan 40). Its surface always has the first Thruster's ores and its fuel's: two large fields (300 each) of Aluminum ore, Clay and Graphite over its own draw, since every new rover mines there. On it there is one landing site: the clear cell nearest the middle of the Aluminum ore, Clay and Graphite fields nearest the surface's centre. A rover with a hold of what it does not need jettisons it on the ground, where it is lost (plan 32). Every new ship sets down at the site, the first on it and the next ones three cells apart on a widening spiral round it, on a clear cell with no structure's piece, at rest and driving. The client opens on the surface level.
- **What replaced each hub service:**

| The hub gave | Now |
|---|---|
| Where a new ship appears, docked, and the view the client opened on | The home landing site on the home planet's surface, driving; the view opens at the surface level |
| A pool of 500 with 20 Regolith to start | Nothing: the rover's 20 and the pool of a base someone founds (20, plus Storage) |
| Its Computer, which anyone could upgrade | Every base's own Computer, laid when a player founds it (plan 50) |
| Carry jobs (plan 34) | The home sector's depot posts them; a job is delivered docked at the depot, from the cargo, and its pay goes into the cargo (refused `NO ROOM FOR THE PAY` when it does not fit) |
| A drone's destination (plan 17) | Any base the drone's owner may use in its sector; there is no default end |
| Haul to the hub | Haul to your base: the newest base you own or are crew at in this sector with a Computer. To an orbit base the ship flies to the planet's space and sets down on a free pad, unloading as a dock does; to a surface base it flies there, descends at the base and unloads into its pool. Refused `FOUND A BASE TO HAUL TO` without one |
| Return to the hub | Return home: fly to the home planet's space and descend to the landing site |
| A safe dock by drifting in, and the default `landed: hub` | None: a ship holds in a planet's space or sits on a surface or a pad. The `landed` field stays, always null |
| The loaner's home and a wreck's respawn (plan 40) | The landing site: the loaner (a Cockpit, one Thruster, one Cargo, lent, with the fuel reserve) is set down there |
| The light reference and the sector's edge (plans 41, 48) | The same point, renamed the sector's `rim`: light is 1 at its distance from the star, and the warp edge is 1.04 times it |
| The MCP's `hub` target and docking there (plan 53) | An agent ship sets down beside its player's ship on the home planet (at the landing site when the player's ship is elsewhere); `fly_to home` returns home; `haul` goes to your base; `jobs` work at the depot |
| A trade point near home | Unchanged: the depot (plan 49) in the home system, the trade point |

- **State v19** removes the hub structure and the sector's `hub` point (kept as `rim`), and sets any ship still docked at the hub down at the landing site. Worlds were reset with the change (`RESET_EPOCH`), so the migration runs only on a world stored in between.

## Open

1. Page question 07: wreck plus loaner and salvage run, or respawn in the bay minus cargo.
2. Page question 05: ships per player. One is proposed; an RTS layer invites a small fleet.
3. Page question 03: does anyone walk the passageways. Cheapest is nobody.
4. Capacity: how much Cargo holds per block, how fast the Extractor beam breaks ore, what a Scanner reveals at what range.
5. Settled by "The ground start": the starter is a rover, a Cockpit, a Cargo and two Wheels.
6. Settled by "The ground start": the rover is the first vehicle; wheels on the bottom layer drive, a Thruster flies.

## Proposed

1. Wreck and loaner. The loaner is a fixed component (cockpit, one Thruster, one Cargo) set down at the home landing site, which its owner flies to the wreck; the salvage run is grinding the wreck back into cargo. Respawn minus cargo is the fallback if wrecks pile up in play.
2. One ship. A second ship is a base module (a Turret, an Attractor) or a crewmate.
3. Nobody walks. The interior exists for systems and damage. The figure that leaves the ship to build works outside the hull; see [14-player-builder.md](14-player-builder.md).
4. Cargo holds 10 ore per block; the beam breaks 1 ore a second; the Scanner reads any body in the sector from anywhere in it.
5. Superseded by the ground start: the FIG. 03 hull stays the reference for thrust over mass (plan 47) and is no longer anyone's starter.
6. Reversed by plan 12: a vehicle is a grid on a planet's face with wheels or hover or flight thrusters, carrying more and reaching less than a ship.

## Depends on

- Plan 47 for the block catalog (costs, capacity, Power, unlocks); plans 46 and 48 for materials and Power.

- Plan 21 for the grid and the editor.
- Plan 13 for flight and orders.
- Plan 40 for damage.

## Exit test

- The FIG. 03 ship as a component, flyable in the S2 world, refitted in the editor, scooping ore by order.
- A ship destroyed, a wreck left, the loaner sent, the wreck ground back into cargo, all appearing in the away log.
- Capacities in this file replaced by tuned values.
- A new world: two players spawn as rovers at the home landing site a few cells apart; neither can launch (`NO FLIGHT ENGINE`); each mines, smelts in the Kit, welds a Thruster on the ground, takes on Carbon and lifts off (`game/scripts/start-path.mjs`).
- A ship docked at a base gains a piece from the base's pool and the change shows in the second tab.
