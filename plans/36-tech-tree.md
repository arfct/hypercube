# The tech tree

Redrawn 2026-10-28 on the materials and blocks of plans 46 and 47 (Astroneer's ores and composites, Space Engineers' refining tiers and unlock by welding). The six rungs, the idea that each is opened by a different scarcity, the access by place and the staging rule are kept; the machines, recipes and thruster spine are restated in the new materials. Plan 35 is the shape; this plan is the climb.

This plan does not cover mining rates (plan 31), trade tables (plan 33), quest design (plan 34) or the surface layout (plan 16).

## Summary

The tree has six rungs, R0 to R5. A rung opens when a crew welds the block that unlocks it (plan 35), and each unlocking block needs a material the rung below could not reach: the universal ores, then the home planet's own, then a second body's, then the system's, then other people's, then a far region's. The axes climb together: what a crew can **make** (machines), what it can **reach** (thrusters and the places they open), and what it can **withstand** (armor, Power, later hazards).

## Settled

- Raw, material, composite, block (plan 35); the catalogs in plans 46, 47 and 48.
- Unlock by welding the prerequisite, per world in v1 (plan 35).
- The ores by planet type (plan 16, `TYPE_ORES`): terran Zinc ore and Copper ore; arid Copper ore and Tungsten ore; tundra Titanium ore and Iron ore; exotic Lithium ingot and Titanium ore; terran moons Tungsten ore and Zinc ore; exotic moons Iron ore and Lithium ingot; Aluminum ore, Clay, Quartz, Graphite, Compound and Resin everywhere (no Resin on moons).
- Nothing is bought or researched; everything is mined, made, traded for or earned.

## The rungs

| Rung | Name | Opened by welding | Which needs | What it lets a crew make | What it lets a crew reach |
|---|---|---|---|---|---|
| R0 | Landfall | nothing | | the Kit's refining; Light armor, Pad, Cockpit, Cargo, Storage, Thruster, Solar panel, Furnace | the hub, the home planet, the system (open in v1) |
| R1 | Furnace | a Furnace | Aluminum ingot and Ceramic, from the universal ores | every ore refined; Battery, Generator, Extractor, Chemistry Lab | Power stored; passive mining |
| R2 | Chemistry | a Chemistry Lab | Tungsten ingot | composites; Heavy armor, Drill, Refinery | faster mining; the better yield |
| R3 | Reactor | a Refinery | Steel, so Iron ingot | Reactor, Large battery, Thruster Mk2 | the system at speed |
| R4 | Foundry | a Foundry | an exotic, traded or earned (plan 33) | quality 2 and 3; Warp drive | the neighbouring sectors |
| R5 | Region | a Dock or Beacon | a blueprint from a far NPC base (plan 34) | region recipes | the region beyond the neighbours |

R0 to R3 are in the game (plan 47), and the Foundry of R4: its Isotope comes only from an NPC base's Exotic row (plan 49), so trade is the climb's fourth verb. In v1 the Foundry refines every raw 1 to 1 in 2 s for 8 U/s, standing in for quality, which is not in the sim. The rest of R4 and R5 are planned blocks, listed below, built once exotics and blueprints exist. A rung is not a switch: a crew on R2 keeps everything below, and the away log reports a rung when its unlocking block is first welded.

## Why these scarcities

| Step | Scarcity | What it teaches |
|---|---|---|
| To R1 | **Time**: Aluminum ore and Clay lie on every surface; the Kit is slow and wasteful | the mine, refine, weld loop |
| Within R1 | **The home planet's own ores**: a Battery needs Zinc ingot and Copper ingot, a Generator Copper ingot | the surface, and which hand the home type dealt |
| To R2 | **A second body**: the Lab needs Tungsten ingot, which only arid planets and terran moons have | leaving home for the nearest body that has it |
| To R3 | **The system**: the Refinery's Steel needs Iron ingot (tundra, exotic moons); the Reactor needs Titanium ingot and Lithium ingot (exotic worlds) | reading the map for a planet type |
| To R4 | **Other people**: the Foundry's exotic is only in NPC stock or a quest reward | trade and standing |
| To R5 | **Distance**: the blueprint is held a warp or two away | the galaxy map |

## Hands dealt by the home type

| Home | Easy | Needs a trip for |
|---|---|---|
| Terran | Battery (Zinc ingot, Copper ingot), Generator | Tungsten ingot (its moon), Iron ingot, Titanium ingot, Lithium ingot |
| Arid | Generator, Chemistry Lab (Tungsten ingot at home) | Zinc ingot for the Battery; Iron ingot |
| Tundra | Iron ingot, so Steel once a Lab exists; Titanium ingot | Copper ingot and Zinc ingot for Power; Tungsten ingot |
| Exotic | Lithium ingot and Titanium ingot for the Reactor | almost everything below it |

Two crews on different home types climb the same tree in different orders, and a trade between them is worth more than one with an NPC base.

## Planned blocks for R3 to R5

| Block | Grid | Cost | Power | Does | Needs | Rung |
|---|---|---|---|---|---|---|
| Thruster Mk2 | S | 2 Titanium ingot, 1 Carbide, 1 Ceramic | | system speed (plan 12's T5): thrust 2, burns Carbon | Refinery | R3 |
| Foundry | B | 8 Steel, 4 Ceramic, 1 Isotope | −8 | quality 2 and 3 metals | Reactor | R4 |
| Warp drive | S | 4 Titanium ingot, 2 Alloy, 1 Isotope | −10 while jumping | a jump to a neighbour (T6) | Foundry | R4 |
| Drone core | drone | 2 Alloy, 1 Glass, 1 Culture | −1 | a drone that runs a standing order ([17-drones-and-standing-orders.md](17-drones-and-standing-orders.md)) | Refinery | R4 |
| Dock | B | 8 Steel, 4 Titanium ingot, a blueprint | | trade by table with other crews | Foundry | R5 |
| Beacon | B | 4 Copper ingot, 4 Glass, 1 Lattice, a blueprint | −2 | reads a region's tables from afar | Foundry | R5 |

Fuel for flight (formerly Open 3) is settled by plan 47's Thrust and mass: Carbon for the Thruster and Thruster Mk2, Power for the Ion thruster. Thruster Mk2 is built with plan 47's thrust and mass (the catalog row there is the rule): a fuel thruster, not a Power draw, so Power on a ship stays the Ion thruster's choice (R2, after the Battery). The rest of this table is not built.

## The thruster spine

Plan 12's six tiers collapse in v1: the R0 Thruster covers T1 to T4 (driving, hover, flight, orbit), and every level is open, as now. Thruster Mk2 is T5 and the Warp drive T6. The lower tiers come back as Wheels (Rubber, plan 46) and Hover if surface travel needs its own climb. The hinge moves from T4 to T5: the first thruster a crew builds beyond the starter's needs Titanium ingot and Carbide, which no home type has both of.

## Access: planets, the system, regions

- **The home surface and the hub** at R0.
- **The nearest other body** for R2's Tungsten ingot, by the starter Thruster.
- **Other planets in the system** for R3's Iron ingot, Titanium ingot and Lithium ingot. Hazards cost something to withstand (plan 40): arid heat (a Ceramic shield block), tundra cold (a Battery aboard), volcanic burn (Titanium armor), moons nothing. Hazards are blocks a ship carries, so a far world asks for a refit first.
- **Neighbouring sectors** with the Warp drive at R4.
- **Regions** two or more jumps out at R5, with NPC bases holding blueprints and exotics the near sectors do not.

## Staging: what each rung feels like

| Rung | The hour | The ask | The pace change |
|---|---|---|---|
| R0 | mine Aluminum ore and Clay by hand, let the Kit refine, weld the Furnace | learn mine, dock, weld | the Kit's 3 to 1 gives way to the Furnace's 2 to 1 |
| R1 | Solar panel and Battery, an Extractor, the Lab's cost gathered | find the home type's ores | refining needs no person; mining becomes passive |
| R2 | the trip for Tungsten ingot, the Lab, Steel, the Refinery | leave the planet | composites; the Refinery's yield; Drills |
| R3 | Iron ingot and Lithium ingot from the system, the Reactor | read the map | Power stops being the limit |
| R4 | trade for the exotic, the Foundry, the Warp drive | talk to an NPC base | quality; the first jump |
| R5 | the region's blueprint, a Dock or Beacon | a quest chain | other crews can visit |

Each rung's ask is a different verb and each pace change removes a chore from the rung before (the Kit's waste, hand mining, the wait for Power, the trip home). The rule for adding a rung later: a new scarcity, a new verb, a chore removed.

## What makes it interesting

1. **The missing input is always named.** The picker's grey rows name the prerequisite or the shortfall, and the map shows which bodies have the ore.
2. **Every rung costs a trip and a build.** No rung opens by stockpiling at home past R1.
3. **Planet types are a hand of cards** (the table above).
4. **Machines run without a person.** A crew's base keeps refining while it is away, as long as the Power holds; Power is the thing that needs feeding.
5. **Blueprints are the only thing that cannot be mined**, so quests have a reason to exist.
6. **Nothing is hidden that a visit would show.** No research screen, no percentages: the picker, the map and the log.

## Open

1. The exotics: how many, their names, which rung each gates. Placeholders: the Isotope (Foundry, Warp drive), the Lattice (Beacon).
2. Hazards as blocks (proposed) or ratings.
3. R5 quest chains: how many steps; whether blueprints trade.
4. The first-hour pacing numbers.

## Proposed

1. Three: the Isotope, the Lattice, the Culture (drone cores, a quest reward only). Each region adds one. Sources, rows and gates are in [49-npc-bases.md](49-npc-bases.md): the Isotope from rim Depots, the Lattice from middle Works.
2. Blocks: a Heat Shield (Ceramic), a Battery aboard for cold, Titanium armor for burn. Specified in [40-threat.md](40-threat.md), with costs and the damage each answers.
3. Three steps; blueprints are per crew and not tradable. The Dock and Beacon chains are in plan 34.
4. Hand mining 1 ore per 2 s, the Kit at 3 to 1: the Furnace's 3 Aluminum ingot and 2 Ceramic take 15 raw, about 30 s of mining and 50 s of refining, so R1 comes inside the first ten minutes; R2 at the end of a first hour; R3 in a first evening.

## Depends on

- Plan 50 for Core tiers: a block's rung sets the Core tier its grid needs.

- Plans 35, 46, 47 and 48 for the shape and catalogs; plan 37 for the symbols.
- Plan 16 for ores by planet type; plan 12 for thruster tiers; plan 13 for fuel.
- Plan 10 and 41 for the sector graph; plan 49 for NPC bases and exotics; plans 33 and 34 for trade and blueprints.
- Plan 40 for hazards and damage.

## Exit test

Each playthrough below is recorded with [../docs/playtest-template.md](../docs/playtest-template.md), whose worked example is proposal 5's Furnace.

- A crew starting at the hub on a terran world welds a Furnace in under ten minutes from the home surface alone, and a Battery after that without leaving the planet.
- The same crew's first trip off the planet is to its moon, for Tungsten ore, and its Chemistry Lab is built from it. Which planets have moons, and the terran planet's terran first moon, are [18-moons.md](18-moons.md).
- A crew on a tundra home climbs by a different order (Steel before Power) and both reach R3 with the same blocks welded.
- Every greyed block in the picker names its prerequisite or its shortfall at every rung.
- A base left for 24 hours of away time with a Generator burns the Carbon plan 48 says and the log reports the hour it went dark.
