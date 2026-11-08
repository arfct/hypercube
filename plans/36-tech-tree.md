# The tech tree

Rewritten 2026-11-07 as five stages, each a Core tier and a widening of reach: the landing face, the home planet, its orbit, the home system, the galaxy. It replaces the six rungs R0 to R5 of 2026-10-28, which were opened by scarcities spread across planet types; git keeps that draft. The four layers, unlock by welding and the machines are plan 35's and stay. Every cost and ore placement below is a proposal until the catalogs (plans 46, 47) and `game/sim/catalog.ts` change with the code, and until a playthrough.

This plan does not cover mining rates (plan 31), trade tables (plan 33), quest design (plan 34) or the surface layout (plans 16 and 54).

## Summary

The climb starts on one face of the home planet and widens one place at a time. Each stage is the band of blocks one Computer tier allows, and each stage's next Computer needs a material that only the place the stage reaches holds. A crew founds a base and hovers on the landing face; flies over the ranges to the planet's other faces, turns their Lead into Gold by alchemy and launches to orbit; flies the planet's space as far as its moon, whose Titanium only the second alchemic fabricator refines; leaves the gravity well for the rest of the system; and climbs to the Warp drive on what other planets and traders hold.

## Settled

1. **Compound and Resin are the basic construction materials**, and the only ones. Hull, Pads, Cargo, Storage, the Computer and Wheels are made from them, used raw as plan 35 has it.
2. **Stage 1 is the landing face.** Its ores are enough for a base and T1 thrusters: Copper, Quartz, Iron, and Clay for smelting. T1 thrusters do not leave the face. Iron ore lies on the landing face, so a crew reaches flight without leaving it.
3. **Stage 2 is the home planet.** Air flight needs Iron, and flight crosses the mountain ranges (plan 54) to the planet's other faces. Those faces hold Aluminum ore, Zinc ore and Lead ore: Aluminum for Solar panels and T2 thrusters, which launch to orbit; Zinc for the Battery; Lead for Gold.
4. **Stage 3 is the home planet's space.** Thrusters upgraded for space flight move in orbit and nowhere else: the gravity well holds the ship, and the rest of the system is not shown.
5. **Stage 4 is the home system.** The home planet's moon holds Titanium ore and the materials for the second alchemic fabricator. Titanium ingot is made only in that fabricator, and T3 thrusters need it; T3 thrusters leave the well for the system's other bodies.
6. **Alchemy makes the gating materials.** The Chemistry Lab becomes the Alchemic fabricator, in two tiers (Alchemy, below). The first is the first machine that needs Glass: Glass goes into Vitriol, and Vitriol turns Lead into Gold for the Computers. The second refines Titanium.
7. **Stage 5 is the galaxy.** Other planets and NPC bases (traders, plan 49) hold what the Warp drive needs.
8. **The picker lists what the grid's Computer allows.** A block whose stage needs a higher Computer than the grid has built is left out of the picker's drawer. A ship's blocks use the Computer of the base it is docked at, else Mk.1. The built tier counts, not the powered one, so a dark Core greys its blocks (`NEEDS A CORE MK.3`) and does not hide them. Built in the PR "Leave blocks above the grid's Core tier out of the picker drawer".
9. Unlock by welding (plan 35) stays inside a stage: a block shown in the drawer can still be greyed for its prerequisite or its cost.

## The stages

| Stage | Core | Reach | New ores, and where | What opens the next stage |
|---|---|---|---|---|
| 1 Landfall | Computer (Mk.1) | the landing face, driving and hover | Compound, Resin, Clay, Graphite, Quartz, Copper ore, Iron ore, all on the landing face | Computer Mk.2, from Iron ingot |
| 2 The planet | Computer Mk.2 | every face of the home planet by flight; orbit by launch | Aluminum ore, Zinc ore and Lead ore, on every face but the landing face | Computer Mk.3, from Gold, Aluminum ingot and Zinc ingot |
| 3 Orbit | Computer Mk.3 | the home planet's space: orbit, orbital bases, its moon | Tungsten ore and Titanium ore, on the home moon; Regolith loose in orbit | Computer Mk.4, from Titanium ingot (Alchemic fabricator Mk.2) and Carbide |
| 4 The system | Computer Mk.4 | every body in the home sector and its NPC bases | the other planets' type ores (plan 16): Lithium ore and the rest | Computer Mk.5, from Lithium ingot and an Isotope (trade) |
| 5 The galaxy | Computer Mk.5 | neighbouring sectors by warp | exotics from NPC bases (plan 49) | the end of the climb |

A block's stage sets the Core it needs, as plan 50's rung did. Each Computer is a block of the stage below it, so it is in the drawer before its tier is.

## The blocks by stage

Proposed costs. Everything in a stage is welded on a grid whose Computer is that stage's tier or higher.

| Stage | Block | Cost | Does |
|---|---|---|---|
| 1 | Light armor | 1 Compound | hull |
| 1 | Pad | 2 Compound | a ship sets down on it |
| 1 | Cockpit | 4 Compound, 2 Glass | the Kit; holds 10; a 10 U battery |
| 1 | Computer | 2 Compound, 1 Glass | the base core |
| 1 | Cargo | 2 Resin | holds 10 |
| 1 | Wheels | 1 Resin | drives on a surface |
| 1 | Storage | 2 Compound, 2 Resin | holds 50 |
| 1 | Furnace | 3 Compound, 2 Ceramic | refines every raw, 2 to 1 |
| 1 | Generator | 2 Compound, 1 Copper ingot, 1 Glass | +4 U/s, burns 1 Carbon per 30 s |
| 1 | Extractor | 4 Compound, 2 Ceramic | spills the face's primary ore |
| 1 | Thruster (T1) | 2 Resin, 1 Copper ingot, 1 Ceramic | hover (level 1) on its face |
| 1 | Alchemic fabricator | 4 Compound, 6 Glass, 4 Copper ingot | −2 U/s; Vitriol, Gold and the composites (Alchemy) |
| 1 | Computer Mk.2 | 6 Compound, 20 Copper ingot, 20 Iron ingot, 4 Glass | stage 2 blocks |
| 2 | Flight thruster | 2 Iron ingot, 1 Copper ingot, 1 Ceramic | flight (level 4); crosses a range to the next face |
| 2 | Solar panel | 1 Aluminum ingot, 2 Glass | Power from the star |
| 2 | Battery | 1 Aluminum ingot, 1 Zinc ingot, 1 Copper ingot | stores 50 U |
| 2 | Launch thruster (T2) | 2 Aluminum ingot, 1 Iron ingot, 1 Ceramic | launch to orbit and descend; holds in orbit |
| 2 | Computer Mk.3 | 10 Gold, 6 Aluminum ingot, 40 Zinc ingot, 40 Iron ingot | stage 3 blocks |
| 3 | Orbital thruster | 2 Aluminum ingot, 2 Zinc ingot, 1 Iron ingot | space flight inside the planet's space; burns Carbon |
| 3 | Ion thruster | 2 Aluminum ingot, 1 Copper ingot, 1 Glass | thrust 0.5 on Power, inside the planet's space |
| 3 | Alchemic fabricator Mk.2 | 30 Tungsten ingot, 10 Gold, 6 Glass, 6 Ceramic | −4 U/s; everything the first makes, and Titanium ingot |
| 3 | Drill | 1 Aluminum ingot, 1 Carbide | hand mining half again as fast |
| 3 | Computer Mk.4 | 16 Titanium ingot, 12 Carbide, 40 Zinc ingot | stage 4 blocks |
| 4 | Thruster Mk3 (T3) | 2 Titanium ingot, 1 Carbide, 1 Ceramic | leaves the well: the system |
| 4 | Heavy armor | 1 Steel | hull, three times the mass |
| 4 | Refinery | 12 Steel, 40 Copper ingot, 40 Tungsten ingot, 6 Glass | refines every raw, 3 to 2 |
| 4 | Heat Shield | 2 Ceramic, 1 Aluminum ingot | ignores heat (plan 40) |
| 4 | Titanium armor | 1 Titanium ingot | ignores burn (plan 40) |
| 4 | Computer Mk.5 | 20 Steel, 40 Lithium ingot, 1 Isotope | stage 5 blocks |
| 5 | Reactor | 30 Titanium ingot, 12 Carbide, 20 Lithium ingot | +20 U/s, burns Lithium ingot |
| 5 | Large battery | 2 Alloy, 1 Plastic, 2 Lithium ingot | stores 500 U |
| 5 | Foundry | 20 Steel, 12 Ceramic, 160 Tungsten ingot, 1 Isotope | refines every raw, 1 to 1 |
| 5 | Warp drive | 40 Titanium ingot, 16 Alloy, 120 Copper ingot, 100 Iron ingot, 2 Isotope | a jump to a neighbouring sector |

Stage 1 is made from the landing face alone: Compound and Resin raw, Ceramic, Carbon and Glass from the Kit, Copper and Iron ingot from the Furnace. The Kit keeps taking only the universal ores, so the Furnace is the first build that matters, and Clay (Ceramic) is the ore for smelting.

## Alchemy

The Alchemic fabricator replaces the Chemistry Lab: the same machine role (two inputs to one output, 20 s a batch, plan 46's selection rule and reserve of 10), renamed and given the gating recipes. Plan 37's symbols:

| Item | Symbol | Code point | Unicode name | Made from | In | First uses |
|---|---|---|---|---|---|---|
| Lead ore, Lead ingot | ♄ | 2644 | Saturn | Lead ore, in any refiner | Furnace | Gold |
| Vitriol | 🜖 | 1F716 | Alchemical symbol for vitriol | 1 Glass, 1 Carbon | Alchemic fabricator | Gold, Titanium ingot |
| Gold | 🜚 | 1F71A | Alchemical symbol for gold | 1 Lead ingot, 1 Vitriol | Alchemic fabricator | Computer Mk.3, Alchemic fabricator Mk.2 |
| Titanium ingot | 🝏 | 1F74F | (unchanged) | 1 Titanium ore, 1 Vitriol | Alchemic fabricator Mk.2 only | Computer Mk.4, Thruster Mk3 |

The composites (Steel, Alloy, Carbide, Plastic) move to the Alchemic fabricator unchanged; Carbide still waits for the moon's Tungsten. Lead takes Saturn, which plan 37 reserved for it. Gold takes the alchemical sign for gold, which the Solar panel holds as a reserved block row; blocks show no symbol (plan 37), so the row gives it up. The Alchemic fabricator keeps the Lab's Retort 🝭 (1F76D) and the Mk.2 takes the Alembic 🝪 (1F76A). All six code points are in Noto Sans Symbols' cmap, checked against the font Google serves for them.

## Where the ores lie

| Place | Ores | Change from today |
|---|---|---|
| Landing face | Compound, Resin, Clay, Graphite, Quartz, Copper ore, Iron ore (smaller fields) | Aluminum ore leaves it; Copper ore and Iron ore are laid on it; Zinc ore, the terran primary, moves off it |
| The home planet's other faces | the universal ores less Aluminum, plus Aluminum ore, Zinc ore and Lead ore | today every face is laid the same; Lead ore is new |
| The home moon | Tungsten ore, Titanium ore, the moon universals | a terran moon's Zinc ore becomes Titanium ore on the home moon only |
| Orbit | Regolith (refines to Aluminum ingot at 4 to 1) | unchanged; reached at stage 3 |
| Other planets and moons | plan 16's type ores, unchanged | Aluminum ore stays universal there |

Rock (plan 54) stops yielding Aluminum ore, or clearing the landing face would open stage 2 without leaving it. The home planet always has a moon: the generator gives it one if its draws gave none (plan 18 amended).

## Reach: thrusters as gates

Plan 12's tiers become gates. A ship's reach is its best welded thruster that has fuel or Power:

| Best thruster | Reach | Refused beyond it |
|---|---|---|
| Wheels | drive on the face | `NO THRUSTER` for hover and flight |
| Thruster (T1) | hover, level 1, on the face | a range cell: `NEEDS FLIGHT` |
| Flight thruster | flight, level 4; crosses ranges to the next face | Launch: `NEEDS A LAUNCH THRUSTER` |
| Launch thruster (T2) | launch, hold in orbit, descend to any face | a move in orbit: `NEEDS AN ORBITAL THRUSTER` |
| Orbital thruster | the planet's space: orbital bases, its moons | anything outside it: `HELD BY THE WELL` |
| Thruster Mk3 (T3) | the home system | a warp: `NO WARP DRIVE` |
| Warp drive | neighbouring sectors | |

**Sight follows reach.** A ship held by the well has no system tier on its zoom path (plan 51): the path is galaxy, then the planet's orbit, then the surface. The system tier and the system's other bodies appear once a ship of the crew has welded a Thruster Mk3. The galaxy tier stays, showing only the home sector.

## Crossing a face

Stage 2 needs a crossing plan 54 left for later ("the face's edge is a wall until crossing exists"). Proposed shape, for its own plan (55): a ship flying at level 4 that reaches its face's edge passes to the face across that edge, at the matching point along the shared edge, and lands on the far side of that face's range. Driving and hover stop at the range. Fog, bases, fields and spawn are already filed per face (`<body>:<face>`), so crossing adds surfaces to a ship's reach and moves nothing.

## Open

1. Air flight as its own block (the Flight thruster) or the T1 Thruster rebuilt with Iron.
2. Computer tiers: five (one per stage) or plan 50's four.
3. Which Computer takes the first Gold. Lead lies off the landing face, so Gold can come no earlier than stage 2, which puts it in the Computer Mk.3 rather than the Mk.2.
4. The stage 3 thruster's materials.

## Proposed

1. Its own block, so a crew sees the step in the drawer.
2. Five. Plan 50's table gains a Mk.5; its Mk.4 Lithium upkeep moves to Mk.5.
3. The Computer Mk.3 and the Alchemic fabricator Mk.2.
4. No new ore: the Orbital thruster is Aluminum, Zinc and Iron, the stage 2 materials.
5. Iron ore on the landing face in smaller fields than Copper ore (one field per field set, 40 to 80); Lead ore on the other faces likewise.
6. The Generator keeps Glass in its cost; the Alchemic fabricator is the first machine that needs Glass. Titanium ore is refused by the Furnace, the Refinery and the first Alchemic fabricator.

## What changes in the code

1. `game/sim/catalog.ts`: costs and stages above; rungs become stages 1 to 5 (`S1` to `S5`); Computer Mk.5; the Flight, Launch and Orbital thrusters and Thruster Mk3 (the current Thruster Mk2 renamed); the Chemistry Lab renamed the Alchemic fabricator, with an Mk.2; Lead ore, Lead ingot, Vitriol and Gold as items, and their symbols in `client/index.html`'s Noto subset. Plans 37, 46, 47 and 48's tables in the same change, so `check-catalog.mjs` passes.
2. `game/sim/cores.ts`: five tiers; `tierOfRung` reads a stage.
3. `game/sim/surface.ts`: the landing face, other-face (with Lead ore) and home-moon ore lists; `ROCK_ORES` without Aluminum ore; `universe.ts` gives the home planet a moon.
4. The thruster gates and their refusals in the sim's validator (`act`), and the system tier hidden in `view-state.js`.
5. Face crossing (plan 55).
6. `RESET_EPOCH` raised, since every home surface is laid again.
7. `game/scripts/progression-path.mjs` replays the five stages; `npm test` keeps its 2 to 3 hour bound to the first warp.
8. The page, plan 12's tier table, plan 50's tiers, plan 18's home moon and plan 51's path, amended to point here.

## The scripted climb

`game/scripts/progression-path.mjs` plays a new world headless from the rover start to the first warp; `npm test` runs seeds ci and climb and fails outside 2 to 3 hours, and `npm run climb` runs all six. Its times per rung for the R0 to R5 tree are in this file's history at the commit before this rewrite. It is rewritten for the five stages with the code, and the new times go here.

## Depends on

- Plans 35, 46, 47 and 48 for the shape and catalogs; plan 50 for Core tiers.
- Plan 54 for faces and ranges, and plan 55 (to write) for crossing.
- Plan 12 for thruster tiers, plan 13 for fuel, plan 51 for the zoom path.
- Plan 18 for moons; plan 49 for NPC bases and exotics; plans 33 and 34 for trade and blueprints; plan 40 for hazards.

## Exit test

- A fresh world's landing face has no Aluminum ore field, and Rock never yields it. Every other face of the home planet has Aluminum ore, Zinc ore and Lead ore; the home moon has Titanium ore and Tungsten ore.
- A crew on the landing face welds a base, a Furnace, a Generator and a T1 Thruster from the landing face alone, and a hovering ship is refused a range cell with `NEEDS FLIGHT`.
- With a Flight thruster, a ship crosses a range to the next face; with a Launch thruster it reaches orbit and is refused a move with `NEEDS AN ORBITAL THRUSTER`.
- A ship with an Orbital thruster reaches the home moon and is refused a planet outside the home planet's space with `HELD BY THE WELL`; its zoom path has no system tier until a crew ship welds a Thruster Mk3.
- An Alchemic fabricator with Glass, Carbon and Lead ingot makes Vitriol, then Gold. Titanium ore in a Furnace's or the first fabricator's reach stays raw; in an Alchemic fabricator Mk.2's, with Vitriol, it becomes Titanium ingot.
- The drawer on a Computer Mk.1 base lists no stage 2 block, and lists the Computer Mk.2; on a ship docked there, the same.
- The scripted climb reaches the first warp between 2 and 3 hours of sim time on every one of its six seeds.
