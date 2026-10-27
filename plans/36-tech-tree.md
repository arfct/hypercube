# The tech tree

Plan 35 fixes the shape of progression: materials with quality, parts that change what a block does, blueprints that unlock recipes, machines with recipes. This plan draws the tree itself: the rungs, what each takes and gives, the machines that make things, the thruster spine that opens planets, the system and other sectors, and the staging that keeps the climb interesting. Numbers are proposals until the first playthrough; the shape is what this plan asks the group to agree.

This plan does not cover mining rates (plan 31), trade tables (plan 33), quest design (plan 34) or the surface layout (plan 16). It uses their nouns.

## Summary

The tree has six rungs, R0 to R5, and three axes that climb together: what a crew can **make** (machines and recipes), what it can **reach** (thruster tiers T1 to T6 and the places they open), and what it can **withstand** (hull quality, power, defence). Each rung is opened by one thing the crew could not get on the rung below: a metal from a planet type it could not reach, an exotic from a trade, a blueprint from a quest, or Power. The rungs are staged so that every one asks the crew to go somewhere new, bring something back, and build a machine that changes the game's pace. Nothing is bought; everything is mined, made, traded for or earned.

## Settled

- The three axes of plan 35: materials with quality, parts in block slots, blueprints as crew flags.
- Four resource classes and no cash (plan 30).
- Thruster tiers T1 to T6 and the levels they reach (plan 12).
- The ores and metals by planet type (plan 16): Laterite, Sphalerite, Malachite, Wolframite, Hematite, Titanite, Lithium; Clay, Quartz, Compound, Resin, Graphite everywhere; metals Aluminum, Zinc, Copper, Tungsten, Iron, Titanium; Ceramic and Glass.
- Fabrication is a machine with a recipe; a player at the machine does not make it faster (plan 35).
- Blueprints come from the world, not a bench (plan 35, proposal 3).

## The rungs

| Rung | Name | Opened by | What it lets a crew make | What it lets a crew reach |
|---|---|---|---|---|
| R0 | Landfall | nothing | frames, floors, the hub's pool; hand mining | the home planet's surface, the hub, driving (T1) |
| R1 | Smelting | a Smelter founded from Aluminum and Compound | metals from ore; hull plates; Solar; hover (T2) | the whole home surface; flight over rock |
| R2 | Flight | Copper and Zinc | the Constructor; Thrusters T3; the Extractor head; Cargo and Scanner parts | flight (T3); orbit of the home planet (T4) with Titanium or a Tungsten head |
| R3 | System | Tungsten or Titanium from a second planet type | T5 Thrusters; the Refinery's second stage; Turrets; drones | every body in the home system; moons |
| R4 | Reactor | Lithium plus an exotic traded or earned | the Reactor and Power; the Foundry (quality 2 and 3); T6 Thrusters; batteries | the neighbouring sectors by warp |
| R5 | Region | a blueprint from a far NPC base, one exotic per region | region-specific recipes: the Beacon, the Dock, region hulls | the region beyond the neighbours; the sector map's far side |

A rung is not a switch. A crew is on R2 when it has made one R2 thing; it keeps everything below. Two crews in one world can be on different rungs, and a crew's rung is the highest thing it has made, shown in the away log when it changes.

## Why six and why these

Each rung is opened by a different kind of scarcity, so the climb changes character:

- R1 is opened by **time**: Laterite and Compound lie on every surface; the only cost is mining and hauling enough. It teaches the loop.
- R2 is opened by **the home planet's secondary ore**: Copper or Zinc, whichever the home type lacks as its primary, lies in a smaller, farther field. It teaches the surface and driving.
- R3 is opened by **another planet type**: Tungsten or Titanium is not on the home planet, by the table in plan 16. It is the first reason to leave, and it is reachable with T4 alone because moons are near.
- R4 is opened by **other people**: Lithium is on exotic worlds, which may be in the system, but the exotic (an Isotope, say) is only in NPC stock or a quest reward. It teaches trade and standing.
- R5 is opened by **distance**: the blueprint is held by a base a warp or two away, and each region's exotic is different. It is where the sector map earns its place.

Six rungs, because the page's three tiers map to R1 to R3 and the plans added orbit, warp and regions. A seventh would need a scarcity the game does not have yet.

## Materials

Metals carry quality 1 to 3 (plan 35). Quality comes from the ore's richness and the machine's rung: a Smelter makes quality 1 from any ore; a Foundry (R4) makes quality 2 from rich ore and quality 3 from rich ore with an exotic flux. Quality multiplies a block's hit points by 1, 2 and 4, and divides its mass by 1, 1.25 and 1.5. A ship of quality 3 Titanium hull is twice as hard and a third lighter than quality 1 Aluminum, and looks the same except for a hairline colour the group may choose.

| Material | Made at | From | First use |
|---|---|---|---|
| Aluminum | Smelter | Laterite | frames, floors, plates, the Constructor's body |
| Zinc | Smelter | Sphalerite | wiring, the first parts, Solar backing |
| Copper | Smelter | Malachite | Power blocks, Attractor coils, the Scanner |
| Glass | Smelter | Quartz | Solar, Scanner lens, windows (look only) |
| Ceramic | Smelter | Clay | Refinery lining, Reactor lining, heat shields for T4 |
| Tungsten | Smelter | Wolframite | Extractor and Miner heads, Gun barrels, T5 nozzles |
| Iron | Smelter | Hematite | heavy frames, Turret mounts, Dock plates |
| Titanium | Smelter | Titanite | hull plates for orbit and beyond, T4 to T6 Thruster bodies |
| Lithium | Refinery stage 2 | Lithium ore | batteries, the Reactor's start charge, T6 |
| Stock | Refinery | Compound, Resin, Graphite | welding stock the figure burns per frame; fuel at R3 |

Every frame the figure welds burns one Stock. That is the tree's running cost: a crew that stops mining Compound stops building.

## Fabricators

Machines are structures or blocks in structures, founded from the ship's pool as one-cell frames and grown with the edit tool (plan 16). Each has one recipe queue and a rate on the day clock (plan 31); a crew wanting more throughput founds a second machine.

| Machine | Rung | Founded from | Takes | Gives | Rate |
|---|---|---|---|---|---|
| The figure | R0 | nothing | ore by hand, frames from the pool | hand mining, welding | 1 ore per 2 s; 1 frame per 0.4 s with Stock |
| Refinery | R0 | 4 Aluminum, 2 Compound (the hub has these) | raw ore, Compound, Resin | cleaned ore (the page's chain), Stock | 1 unit per 5 s |
| Smelter | R1 | 4 Aluminum, 2 Ceramic | cleaned ore | metal, quality 1 | 1 unit per 10 s |
| Constructor | R2 | 6 Aluminum, 2 Zinc, 2 Copper | metals, Stock, Glass | blocks, parts, Thrusters T1 to T3 | 1 item per 20 s |
| Workshop | R2 | 8 Aluminum, 4 Iron | a ship's pieces, parts | refits a docked ship: swap parts, grow hull | by the edit tool |
| Foundry | R4 | 8 Iron, 4 Ceramic, 1 exotic flux | rich ore, flux | metal, quality 2 and 3 | 1 unit per 20 s, needs Power |
| Reactor | R4 | 8 Titanium, 4 Ceramic, 2 Lithium | Lithium | Power on the grid | 1 Lithium per hour per 10 Power |
| Assembler | R4 | 8 Titanium, 4 Copper, 2 Lithium | parts, metals, exotics | Thrusters T4 to T6, Turrets, drone cores, Scanners of range | 1 item per 60 s, needs Power |
| Dock | R5 | 12 Iron, 4 Titanium, a blueprint | a visiting ship | trades by table with other crews; fuel | by the visit |
| Beacon | R5 | 8 Copper, 4 Glass, a blueprint | Power | reads a region's NPC tables from afar; marks the sector on the map for everyone | always on |

The Constructor is where the tree's middle lives: its recipe list is the things a crew sees it cannot make yet, greyed with the missing input named. That list is the tree as the player meets it. No separate tree screen.

## The thruster spine

Thrusters are the parts that open places (plan 12). Each tier is a recipe that needs the metal of a planet the crew reached with the tier below, so the spine climbs by itself:

| Tier | Made at | Recipe | Needs first | Opens |
|---|---|---|---|---|
| T1 Wheels | Constructor | 2 Aluminum | R1 | driving |
| T2 Hover | Constructor | 2 Aluminum, 1 Zinc | R1 | flight at level 1 over thirds |
| T3 Flight | Constructor | 2 Aluminum, 2 Copper, 1 Glass | R2 | flight at level 4 over rock; the whole surface fast |
| T4 Orbit | Constructor | 2 Titanium or 2 Tungsten, 2 Ceramic, 1 Copper | R2 with a moon's metal or a traded plate | liftoff to the planet's space; moons; the system at the autopilot's pace |
| T5 System | Assembler | 4 Titanium, 2 Tungsten, 1 Lithium | R3, Power | burns between planets at speed; fuel cost by distance and mass |
| T6 Warp | Assembler | 6 Titanium, 2 Lithium, 1 exotic (Isotope) | R4 | a jump from the sector's edge to a neighbour |

The hinge is T4. A crew on a terran home planet has Zinc and Copper but no Titanium or Tungsten; its moon has Tungsten. The loaner ship every player starts with (plan 22) has one T4 Thruster, so the first trip to the moon is possible before the crew can make T4, and a crew that loses its loaner can trade a Titanium plate from the home NPC base for Copper. Either way the first T4 the crew makes is the moment it stops depending on the starter.

## Access: planets, the system, regions

What a crew can reach is a function of thruster tier, fuel and what it can withstand:

- **The home surface** at R0. Rock blocks driving; T3 clears it.
- **The planet's space and its moons** at T4. A moon's surface type differs from its planet's (plan 16's moon types), so the moon is where the first foreign metal is.
- **Other planets in the system** at T4 slowly or T5 at speed. Each planet type has a hazard that costs something to withstand, so reaching is not the same as working there: arid worlds heat (Ceramic shields on the ship or the figure cannot leave it by day), tundra worlds cold (a Reactor or a battery on the ship or the figure's trips halve), volcanic worlds burn (Titanium hull or the ship takes damage on the surface), moons have no air (nothing, they are the easy ones). Hazards are blocks the ship must carry, so a far world asks for a refit before the trip.
- **Neighbouring sectors** at T6, from the sector's edge, for a fuel cost. The neighbour's star class sets its planet mix (plan 10), so a crew can read on the map which neighbour has the type it lacks.
- **Regions** are the sector map's far side: sectors two or more jumps out, with NPC bases that hold blueprints, exotics the near sectors do not, and planet types with richer ore. A region is reached with T6 and fuel for two jumps and a Dock or Beacon that lets the crew come back without flying.

The pull outward is always one thing: the next rung's metal or exotic is not here. The map shows what a sector has once a crew has scanned it (plan 22's Scanner) or a Beacon has read it, so the decision where to go is made with information, not luck.

## Staging: what each rung feels like

| Rung | The hour | The ask | The pace change |
|---|---|---|---|
| R0 | mine Laterite and Compound by hand, haul to the hub, lay frames | learn drive, tap, figure, haul | the figure welds; the base grows by hand |
| R1 | found the Smelter, make Aluminum, plate the hub, make T1 and T2 | find the Clay field for Ceramic | metal replaces ore; hover crosses thirds |
| R2 | drive to the far field for the secondary ore, found the Constructor, make T3 | the first long drive; the first machine queue | flight; the surface shrinks; the Extractor head makes mining passive |
| R3 | take the loaner to the moon, mine Tungsten, make T4, refit the ship at a Workshop | leave the planet; refit | the system opens; drones and Turrets; the day clock matters |
| R4 | trade for the exotic, found the Reactor, Power, the Foundry, T5, T6 | talk to an NPC base; standing | Power; quality; speed between planets; the first jump |
| R5 | jump to the region, earn the blueprint, found a Dock or Beacon | a quest chain; a second base | the crew is somewhere its home cannot see; other crews can visit |

Each rung's ask is a different verb (learn, find, drive, leave, trade, jump), and each pace change removes a chore from the rung before (hand welding, hand mining, driving everywhere, the loaner, the day's wait, the flight home). That is the rule for adding a rung later: a new scarcity, a new verb, a chore removed.

## What makes it interesting

1. **The missing input is always named.** The Constructor's grey rows say what is lacking and the map says where it is. The player's question is never what to do but whether to go now.
2. **Every rung costs a trip and a build.** No rung is opened by stockpiling at home. The trip is risky in proportion to the rung (farther, hotter, a jump), and the build is a structure the crew can see.
3. **Planet types are a hand of cards.** The home type decides which rung is easy and which is hard. A tundra home has Titanium at R1 and no Copper until a trip; a terran home has the reverse. Two crews on different home types climb the same tree by different roads, and a trade between them is worth more than a trade with an NPC base.
4. **Quality is a second climb inside each rung.** A crew can stop at quality 1 and move on, or stay and make the hub hard. Both are right; the away log reports what each crew chose.
5. **Parts are per block, so placement is a decision.** Two Thrusters need two parts; a Turret at each corner needs four. A crew can make one good ship or two plain ones.
6. **Hazards make refitting a habit.** A ship fit for the moon is not fit for the volcanic world. The Workshop and the ship level of the zoom path are where a crew spends time between trips.
7. **Blueprints are the only thing that cannot be mined.** They come from quests, so the quest plan has a reason to exist, and they are held by the crew, so a crewmate who joins late can use them at once.
8. **Power is a budget, not a stock.** The Reactor's Lithium burn makes the R4 base a thing that needs feeding; a crew that goes to a region for a week comes back to a dark base and a log that says when it went dark.
9. **Nothing is hidden that a visit would show.** No research screen, no percentages. The tree is the Constructor's list, the map and the log.

## Open

1. The exotics: how many, their names and which rung each gates. The placeholder above is one, the Isotope, for T6 and the Foundry's flux.
2. Hazards: whether they are blocks the ship carries (proposed) or a per-ship rating.
3. Whether the Workshop and the Constructor are one machine with two queues.
4. Fuel: the Refinery makes Stock; whether fuel is Stock, a second refined thing from Resin, or Lithium.
5. Quest chains for the R5 blueprints: how many steps, and whether a region's blueprint can be traded between crews.
6. Whether a crew's rung is per crew or per world (a world where one crew reaches R4 lights the Reactor recipe for everyone).
7. The first-hour pacing numbers: field sizes and hand rates that put R1 at about thirty minutes and R2 at the end of a first evening.

## Proposed

1. Three exotics: the Isotope (T6, flux), the Lattice (Scanner range, the Beacon), the Culture (drone cores, a quest reward only). Each region adds one of its own.
2. Blocks. A Heat Shield (Ceramic), a Cold Cell (a battery of Lithium), a Burn Plate (Titanium). Hazards are visible on the ship and cost a slot.
3. Two machines. The Constructor makes; the Workshop refits. A crew can have one without the other.
4. Fuel is a refined thing from Resin at the Refinery's second stage (R3), so Resin, which moons lack, is worth hauling.
5. Three steps per region blueprint, the last one at the region's NPC base; blueprints are per crew and not tradable, so a region is earned.
6. Per crew. A world is shared; a tree is a crew's story.
7. Hand rate 1 per 2 s, the first Laterite field of 120 within 20 cells of the hub, the Smelter costing 4 Aluminum, puts R1 at about 25 minutes of one player's time or 12 of two. R2's far field at 60 cells and the Constructor at 6 Aluminum, 2 Zinc and 2 Copper puts R2 at about 90 minutes.

## Depends on

- Plan 37 for the names and symbols every resource, machine and recipe row carries.

- Plan 16 for ores by planet type, the surface and the machines' founding.
- Plan 12 for thruster tiers and plan 13 for fuel and the autopilot.
- Plan 10 for the sector graph, star classes and what a neighbour holds.
- Plans 33 and 34 for exotics, standing and blueprints.
- Plan 22 for the loaner and the six ship blocks; plan 21 for pieces and parts in slots.
- Plan 32 for pools and Power.
- Plan 03 for machines that run while nobody is there (the day clock on the server).

## Exit test

- A crew starting at the hub on a terran world reaches R1 in under 30 minutes and R2 in one evening, with every input it needed found on the home surface by the map alone.
- The same crew's first trip off the planet is the moon, for Tungsten, and its first T4 Thruster is made from it; the loaner is not needed after that.
- A crew on a tundra home climbs by a different order (Titanium first, Copper by trip), and both reach R3 with the same machines built.
- The Constructor's grey rows name the missing input, and the map shows a body that has it, for every row at every rung.
- A Reactor left for 24 hours of away time burns the Lithium the table says and the log reports the hour the base went dark.
- A T6 jump to a neighbour costs the fuel the table says and the neighbour's planet mix matches its star class.
- Every rung's ask is a different verb and removes a chore, as the staging table says, confirmed by one playthrough's log.
