# The tech tree

Amended 2026-11-08, after that day's playtest thread (thruster names). The six fuel thrusters fold to five rungs with plain names, ids unchanged: the Thruster is the **Flight engine** (S1, its face), the Flight thruster the **Flight engine Mk2** (S2, over ranges and across a face's edge), the Launch thruster **Launch thrusters** (S2), which now also fly the planet's space to its moons and orbital bases, the Orbital thruster's reach; the Thruster Mk3 is **Launch thrusters Mk2** (S4, out of the well); the Warp drive is the **Warp core** (S5). The Orbital thruster is gone, so `REACH` has five steps (`none`, `face`, `flight`, `launch`, `system`), and a saved world's Orbital thruster pieces and the crews that knew it become Launch thrusters (state v23, run twice without change). Fuel is per thruster: the Flight engines burn Carbon, Launch thrusters and Launch thrusters Mk2 burn **Propellant** (Resin + Carbon in the Alembic or Fabricator, 20 s, stage 2), and a dry thruster's refusal names its fuel (`NO PROPELLANT`, `NO CARBON`). Gold leaves every block before stage 5: the Fabricator takes 10 Lead ingot in its place, and the **Warp core** costs **10 Gold and 2 Lattice** with its metals and no Isotope; the Lattice is the middle Works' exotic, and the home base imports it (plan 49). The Warp core burns **1 Quintessence a jump** (`NO QUINTESSENCE`); Quintessence is a Fabricator composite of **Hydrogen + Argon**, 20 s. Gases are new (plan 46, Gases): a stage 4 **Condenser** (800 Data, at a planet, 1 U/s) draws its planet's gas, 1 per 60 s while lit: Argon on terran and tundra, Methane on arid, Hydrogen on exotic worlds, none on a moon. The home base imports Hydrogen too, since a home sector may hold no exotic world. The Foundry takes 1 Isotope again, so the Depot's Isotope keeps a use before the Warp core. Where the tables below and this note differ, this note is the rule; the tables are updated with it.

Amended 2026-11-08, after that day's playtest (issue 190): the Graphite raw is Coal, which the Generator burns as mined; Carbon is its refined form and the chain above it is unchanged ([46-materials.md](46-materials.md)). Gold is first needed by the Orbital thruster (stage 3, 2 each), not the Computer Mk.3, which takes 10 Lead ingot instead; the Orbital thruster fits because stage 3 is where Gold's Alembic and the Lead it refines are both in reach, and the Warp drive would leave Gold idle for two stages. The Alembic moves to stage 2 with it. The Extractor moves to stage 3, so the first two stages stay on hand mining. A Sensor (stage 2) opens the orbit, system and galaxy views. The Core's tier no longer gates welding ([50-base-computer.md](50-base-computer.md)); it sets what a base runs. The Foundry costs 40 Tungsten ingot and no Isotope (was 160 and 1), and the Warp drive 1 Isotope (was 2): an NPC base sells a crew few exotics a day, so the climb trades for two Isotope, not four. Aluminum between the first and second stage stays the intended gate.

Amended 2026-11-08: inside each stage, blocks past the starter set are learned with Data before welding ([56-research.md](56-research.md)); Settled 9's "unlock by welding" is replaced by that record, and Settled 8's stage gate stays above it.

Rewritten 2026-11-07 as five stages, each a Core tier and a widening of reach: the landing face, the home planet, its orbit, the home system, the galaxy. It replaces the six rungs R0 to R5 of 2026-10-28, which were opened by scarcities spread across planet types; git keeps that draft. The four layers, unlock by welding and the machines are plan 35's and stay. Every cost and ore placement below is a proposal until the catalogs (plans 46, 47) and `game/sim/catalog.ts` change with the code, and until a playthrough.

This plan does not cover mining rates (plan 31), trade tables (plan 33), quest design (plan 34) or the surface layout (plans 16 and 54).

## Summary

The climb starts on one face of the home planet and widens one place at a time. Each stage is the band of blocks one Computer tier allows, and each stage's next Computer needs a material that only the place the stage reaches holds. A crew founds a base and hovers on the landing face; flies over the ranges to the planet's other faces, makes Propellant by alchemy and launches to orbit; flies the planet's space as far as its moon, whose Titanium only the Fabricator refines; leaves the gravity well for the rest of the system; and climbs to the Warp core on what other planets and traders hold, with Quintessence from the gases to jump.

## Settled

1. **Stone and Resin are the basic construction materials**, and the only ones. Hull, Pads, Cargo, Storage, the Computer and Wheels are made from them, used raw as plan 35 has it. Stone replaces Compound (Stone, below).
2. **Stage 1 is the landing face.** Its ores are enough for a base and T1 thrusters: Copper, Quartz, Iron, and Clay for smelting. T1 thrusters do not leave the face. Iron ore lies on the landing face, so a crew reaches flight without leaving it.
3. **Stage 2 is the home planet.** Air flight needs Iron, and flight crosses the mountain ranges (plan 54) to the planet's other faces. Those faces hold Aluminum ore, Zinc ore and Lead ore: Aluminum for Solar panels and T2 thrusters, which launch to orbit; Zinc for the Battery; Lead for Gold.
4. **Stage 3 is the home planet's space.** Thrusters upgraded for space flight move in orbit and nowhere else: the gravity well holds the ship, and the rest of the system is not shown.
5. **Stage 4 is the home system.** The home planet's moon holds Titanium ore, Silver ore and the materials for the Fabricator. Titanium ingot is made only in that fabricator, and T3 thrusters need it; T3 thrusters leave the well for the system's other bodies.
6. **Alchemy makes the gating materials.** The Chemistry Lab becomes two machines (Alchemy, below): the Alembic at stage 2, the first machine that needs Glass, and the Fabricator, its second tier, at stage 3. Glass goes into Vitriol, and Vitriol turns Lead into Gold for the Warp core. The Fabricator also refines Titanium.
7. **Stage 5 is the galaxy.** Other planets and NPC bases (traders, plan 49) hold what the Warp core needs.
8. **The picker lists what the grid's Computer allows.** A block whose stage needs a higher Computer than the grid has built is left out of the picker's drawer. A ship's blocks use the Computer of the base it is docked at, else Mk.1. The built tier counts, not the powered one, so a dark Core greys its blocks (`NEEDS A CORE MK.3`) and does not hide them. Built in the PR "Leave blocks above the grid's Core tier out of the picker drawer".
9. Unlock by welding (plan 35) stays inside a stage: a block shown in the drawer can still be greyed for its prerequisite or its cost.

## The stages

| Stage | Core | Reach | New ores, and where | What opens the next stage |
|---|---|---|---|---|
| 1 Landfall | Computer (Mk.1) | the landing face, driving and hover | Stone, Resin, Clay, Coal, Quartz, Copper ore, Iron ore, all on the landing face | Computer Mk.2, from Iron ingot |
| 2 The planet | Computer Mk.2 | every face of the home planet by flight; orbit by launch | Aluminum ore, Zinc ore and Lead ore, on every face but the landing face | Computer Mk.3, from Lead ingot, Aluminum ingot and Zinc ingot |
| 3 Orbit | Computer Mk.3 | the home planet's space: orbit, orbital bases, its moon | Tungsten ore, Titanium ore and Silver ore, on the home moon; Regolith loose in orbit | Computer Mk.4, from Titanium ingot (Fabricator), Silver ingot and Carbide |
| 4 The system | Computer Mk.4 | every body in the home sector and its NPC bases | the other planets' type ores (plan 16): Lithium ore and the rest | Computer Mk.5, from Lithium ingot and an Isotope (trade) |
| 5 The galaxy | Computer Mk.5 | neighbouring sectors by warp | exotics from NPC bases (plan 49) | the end of the climb |

A block's stage sets the Core it needs, as plan 50's rung did. Each Computer is a block of the stage below it, so it is in the drawer before its tier is.

## The blocks by stage

Proposed costs. Everything in a stage is welded on a grid whose Computer is that stage's tier or higher.

| Stage | Block | Cost | Does |
|---|---|---|---|
| 1 | Light armor | 1 Stone | hull |
| 1 | Pad | 2 Stone | a ship sets down on it |
| 1 | Cockpit | 4 Stone, 2 Glass | the Kit; holds 10; a 10 U battery |
| 1 | Material sensor | 3 Stone | a Scan of its face for a material's fields, found before or not (amended 2026-12-26; 2026-11-15: the first goal, was stage 2 and the orbit, system and galaxy views) |
| 1 | Computer | 2 Stone, 1 Glass | the base core |
| 1 | Cargo | 2 Resin | holds 10 |
| 1 | Wheels | 1 Resin | drives on a surface |
| 1 | Storage | 2 Stone, 2 Resin | holds 50 |
| 1 | Furnace | 3 Stone, 2 Ceramic | refines every raw, 2 to 1 |
| 1 | Generator | 2 Stone, 2 Glass, 1 Ceramic | +4 U/s, burns 1 Carbon per 30 s |
| 1 | Flight engine | 2 Resin, 1 Copper ingot, 1 Ceramic | thrust 1; burns Carbon; flies its face, not over a range |
| 2 | Alembic | 4 Stone, 6 Glass, 4 Copper ingot | −2 U/s; Vitriol, Gold, Propellant and the composites (Alchemy) |
| 1 | Computer Mk.2 | 6 Stone, 20 Copper ingot, 20 Iron ingot, 4 Glass | −2 U/s; stage 2 blocks |
| 2 | Flight engine Mk2 | 2 Iron ingot, 1 Copper ingot, 1 Ceramic | thrust 1; burns Carbon; flies over ranges and across a face's edge |
| 2 | Solar panel | 1 Aluminum ingot, 2 Glass | Power from the star |
| 2 | Battery | 1 Aluminum ingot, 1 Zinc ingot, 1 Copper ingot | stores 50 U |
| 2 | Launch thrusters | 2 Aluminum ingot, 1 Iron ingot, 1 Ceramic | thrust 1.5; burns Propellant; lifts off to the planet's space and flies it to its moons and orbital bases |
| 2 | Computer Mk.3 | 10 Lead ingot, 6 Aluminum ingot, 40 Zinc ingot, 40 Iron ingot | −5 U/s; stage 3 blocks |
| 3 | Ion thruster | 2 Aluminum ingot, 1 Copper ingot, 1 Glass | thrust 0.5 on Power, inside the planet's space |
| 3 | Fabricator | 30 Tungsten ingot, 10 Silver ingot, 10 Lead ingot, 6 Glass | −4 U/s; every Alembic recipe, Titanium ingot and Quintessence |
| 3 | Extractor | 4 Stone, 2 Ceramic | spills its planet's primary ore; Copper ore on the home planet |
| 3 | Drill | 1 Aluminum ingot, 1 Carbide | hand mining half again as fast |
| 3 | Computer Mk.4 | 16 Titanium ingot, 12 Silver ingot, 12 Carbide, 40 Zinc ingot | −8 U/s; stage 4 blocks |
| 4 | Launch thrusters Mk2 | 2 Titanium ingot, 1 Carbide, 1 Ceramic | thrust 2; burns Propellant; leaves the well for the system |
| 4 | Heavy armor | 1 Steel | hull, three times the mass |
| 4 | Refinery | 12 Steel, 40 Copper ingot, 40 Tungsten ingot, 6 Glass | refines every raw, 3 to 2 |
| 4 | Heat Shield | 2 Ceramic, 1 Aluminum ingot | ignores heat (plan 40) |
| 4 | Titanium armor | 1 Titanium ingot | ignores burn (plan 40) |
| 4 | Condenser | 4 Titanium ingot, 4 Glass, 4 Copper ingot | −1 U/s; at a planet, draws its gas, 1 per 60 s |
| 4 | Computer Mk.5 | 20 Steel, 40 Lithium ingot, 1 Isotope | −10 U/s; stage 5 blocks |
| 5 | Reactor | 30 Titanium ingot, 12 Carbide, 20 Lithium ingot | +20 U/s, burns Lithium ingot |
| 5 | Large battery | 2 Alloy, 1 Plastic, 2 Lithium ingot | stores 500 U |
| 5 | Foundry | 20 Steel, 12 Ceramic, 40 Tungsten ingot, 1 Isotope | refines every raw, 1 to 1 |
| 5 | Warp core | 40 Titanium ingot, 16 Alloy, 120 Copper ingot, 100 Iron ingot, 10 Gold, 2 Lattice | a jump to a neighbouring sector; burns 1 Quintessence a jump |

The Flight engines burn 1 Carbon per 60 s of full thrust; Launch thrusters 1 Propellant per 60 s and Launch thrusters Mk2 1 per 40 s; the Warp core 1 Quintessence a jump. Stage 1 is made from the landing face alone: Stone and Resin raw, Ceramic, Carbon and Glass from the Kit, Copper and Iron ingot from the Furnace. The Kit keeps taking only the universal ores, so the Furnace is the first build that matters, and Clay (Ceramic) is the ore for smelting.

## Alchemy

The Alembic replaces the Chemistry Lab: the same machine role (two inputs to one output, 20 s a batch, plan 46's selection rule and reserve of 10), renamed for the vessel it is and given the gating recipes. The Fabricator is its second tier: the same role, every Alembic recipe, and Titanium ingot, which only it makes. Plan 37's symbols:

| Item | Symbol | Code point | Unicode name | Made from | In | First uses |
|---|---|---|---|---|---|---|
| Lead ore, Lead ingot | ♄ | 2644 | Saturn | Lead ore, in any refiner | Furnace | Gold |
| Silver ore, Silver ingot | 🜛 | 1F71B | Alchemical symbol for silver | Silver ore, in any refiner | Furnace | Fabricator, Computer Mk.4 |
| Vitriol | 🜖 | 1F716 | Alchemical symbol for vitriol | 1 Glass, 1 Carbon | Alembic | Gold, Titanium ingot |
| Gold | 🜚 | 1F71A | Alchemical symbol for gold | 1 Lead ingot, 1 Vitriol | Alembic | Warp core |
| Titanium ingot | 🝏 | 1F74F | (unchanged) | 1 Titanium ore, 1 Vitriol | Fabricator only | Computer Mk.4, Launch thrusters Mk2 |
| Propellant | 🝈 | 1F748 | Alchemical symbol for tincture | 1 Resin, 1 Carbon | Alembic | Launch thrusters' fuel |
| Quintessence | 🜉 | 1F709 | Alchemical symbol for aqua vitae-2 | 1 Hydrogen, 1 Argon | Fabricator only | the Warp core's fuel |

The composites (Steel, Alloy, Carbide, Plastic) move to the Alembic unchanged; Carbide still waits for the moon's Tungsten. Lead takes Saturn, which plan 37 reserved for it, and Gold the alchemical sign for gold, freed when blocks lost their symbols (PR "Symbols on items only"). The fabricators, like every block, have none. Silver takes the alchemical sign for silver, which plan 37 reserved for it; the moon's sign suits the moon's ore. Lead, Vitriol and Gold are in Noto Sans Symbols' cmap, checked against the font Google serves for them; Silver is in the glyph sheet `scripts/alchemy-glyphs.py` extracts from the same font.

Plastic was Compound and Carbon; with Compound gone it is Resin and Carbon (Taken as proposed, 5).

## Where the ores lie

| Place | Ores | Change from today |
|---|---|---|
| Landing face | Stone, Resin, Clay, Coal, Quartz, Copper ore, Iron ore (smaller fields) | Aluminum ore leaves it; Copper ore and Iron ore are laid on it; Zinc ore, the terran primary, moves off it |
| The home planet's other faces | the universal ores less Aluminum, plus Aluminum ore, Zinc ore and Lead ore | today every face is laid the same; Lead ore is new |
| The home moon | Tungsten ore, Titanium ore, Silver ore, the moon universals | a terran moon's Zinc ore becomes Titanium ore on the home moon only; Silver ore is new |
| Orbit | Regolith (refines to Aluminum ingot at 4 to 1) | unchanged; reached at stage 3 |
| Other planets and moons | plan 16's type ores, unchanged | Aluminum ore stays universal there |

## Stone

Stone replaces Compound as the construction raw, and Rock (plan 54) becomes Stone: clearing a rock cell yields 1 Stone a level straight into cargo, and Stone fields lie where Compound fields lay. The Kit's 10-to-1 roll of Rock into a random universal ore goes, so clearing rock is how a crew gets building material and can never open stage 2 by yielding Aluminum ore. Stone takes Rock's Calx 🝌 (1F74C); Compound's Rock salt 🜘 is freed for Salt. Old worlds are not migrated, since the stages ship with a world reset. The home planet always has a moon: the generator gives it one if its draws gave none (plan 18 amended).

## Reach: thrusters as gates

Plan 12's tiers become gates. A ship's reach is its best welded thruster that has fuel or Power; thrust (and so acceleration) is still the sum of every thruster's, as plan 47 has it. The sim has one surface flight mode (`fly`), in which today every cell but the face's edge is open; the T1 Thruster's "hover" is that mode with range cells closed, so no new mode is added:

| Best thruster | Reach | Refused beyond it |
|---|---|---|
| Wheels | drive on the face | `NO FLIGHT ENGINE` for flight |
| Flight engine | fly the face, round its ranges | a range cell: `NEEDS A FLIGHT ENGINE MK2` |
| Flight engine Mk2 | fly over ranges and across a face's edge to the next face (plan 55) | Lift off: `NEEDS LAUNCH THRUSTERS` |
| Launch thrusters, or the Ion thruster | lift off, hold in the planet's space, descend to any face of the planet, its moons and orbital bases | a target outside it: `HELD BY THE WELL` |
| Launch thrusters Mk2 | the home system | a warp: `NO WARP CORE` |
| Warp core, with Quintessence aboard | neighbouring sectors | a warp with none: `NO QUINTESSENCE` |

A fuel thruster counts toward reach only while the ship holds its fuel; a ship whose thruster for a move is welded but dry is refused for the fuel (`NO PROPELLANT`) rather than the thruster.

**Sight follows reach.** A ship held by the well has no system tier on its zoom path (plan 51): the path is galaxy, then the planet's orbit, then the surface. The system tier and the system's other bodies appear once a ship of the crew has welded Launch thrusters Mk2. The galaxy tier stays, showing only the home sector.

## Crossing a face

Stage 2 needs the crossing plan 54 left for later ("the face's edge is a wall until crossing exists"). [Plan 55](55-face-crossing.md) sets it: a ship with a Flight thruster that flies into its face's edge comes out on the face across that edge, at the matching point, heading on. Driving and T1 flight stop at the range. Fog, bases, fields and spawn are already filed per face (`<body>:<face>`), so crossing adds surfaces to a ship's reach and moves nothing.

## Taken as proposed

The thread's "go implement" (2026-11-07) took every proposal below as the rule.

1. Air flight is its own block, the Flight thruster, so a crew sees the step in the drawer.
2. Five Computer tiers, one per stage. Plan 50's table gains a Mk.5; its Mk.4 Lithium upkeep moves to Mk.5.
3. The first Gold goes into the Orbital thruster and the Fabricator, both stage 3. Lead lies off the landing face, so Gold comes no earlier than stage 2, and nothing before stage 3 asks for it.
4. No new ore for stage 3's thruster: the Orbital thruster is Aluminum, Zinc and Iron.
5. Plastic is Resin and Carbon, made in the Alembic. Synthetic resins (phenolic, epoxy) are plastics in chemistry's own terms, and only the Large battery uses Plastic. Oil 🝆 stays a candidate raw if Plastic gains uses.
6. Iron ore lies on the landing face in smaller fields than Copper ore (one field per field set, 40 to 80); Lead ore on the other faces likewise.
7. Quartz is stage 1's Power: the Generator is built from Stone, Glass and Ceramic and burns Carbon. The Alembic is the first machine whose cost needs Copper and Glass together. Titanium ore is refused by the Kit, the Furnace, the Refinery, the Foundry and the Alembic.
8. The Fabricator is the second alchemy tier but a stage 3 block, since it costs the moon's Tungsten and Silver.

## Coherence pass

Run 2026-11-07 against the tables above with a static model: for each stage, the ores its reach holds, the machines welded by then and the recipes they run; every block of the stage must be payable, the stage's new ores must open only through a thruster payable from the stages before, and stage 1 must have a Power source payable before the Furnace runs. `scripts/check-stages.mjs` is the same check over `sim/catalog.ts`. What the pass found and changed:

| Found | Change |
|---|---|
| The rover starts with no Power but the Cockpit's 10 U, the Furnace draws 1 U/s, and the Generator cost a Copper ingot only the Furnace makes: one 10 s batch from a dead stop | The Generator is built from Kit materials (2 Stone, 2 Glass, 1 Ceramic); Quartz is stage 1's Power |
| The Extractor spilled the planet's primary ore, and the home planet's primary is Zinc ore, a stage 2 ore: an Extractor on the landing face would open stage 2 without leaving it | The home planet's Extractor spills Copper ore, the landing face's metal. The Extractor spills from orbit, not from a field, so "nearest field" has no meaning in the sim |
| The sim's surface flight has no levels: `fly` crosses every cell but the face's edge, so "hover" and "flight" did not exist to gate | T1 flight closes range cells; the Flight thruster opens them and the face's edge (Reach) |
| Lift-off took any thrust, and a ship in a planet's space could land on its moons with any thruster | Lift-off needs a Launch thruster, a moon or orbital base an Orbital or Ion thruster, a target outside the planet's space a Thruster Mk3 |
| Every stage's blocks | Payable at their stage, 33 of 33, once the two changes above are in |

Not settled by the pass: the climb's time per stage, which needs the rewritten scripted climb; and Lithium, which lies only on exotic bodies (plan 16) that a home sector may not have, so stage 4 may run through the NPC depot's swap rows (plan 49). The climb's six seeds show which.

## What changes in the code

1. `game/sim/catalog.ts`: costs and stages above; rungs become stages 1 to 5 (`S1` to `S5`); Computer Mk.5; the Flight, Launch and Orbital thrusters and Thruster Mk3 (the current Thruster Mk2 renamed); the Chemistry Lab renamed the Alembic, plus the Fabricator; Lead ore, Lead ingot, Vitriol and Gold as items, and their symbols in `client/index.html`'s Noto subset. Plans 37, 46, 47 and 48's tables in the same change, so `check-catalog.mjs` passes.
2. `game/sim/cores.ts`: five tiers; `tierOfRung` reads a stage.
3. `game/sim/surface.ts`: the landing face, other-face (with Lead ore) and home-moon ore lists; Compound renamed Stone, Rock merged into it and `rockYield` removed; `universe.ts` gives the home planet a moon.
4. The thruster gates and their refusals in the sim's validator (`act`), and the system tier hidden in `view-state.js`.
5. Face crossing ([plan 55](55-face-crossing.md)).
6. `RESET_EPOCH` raised, since every home surface is laid again.
7. `game/scripts/check-stages.mjs`, the coherence pass below as a check on the catalog, run by `npm run check`; `game/scripts/progression-path.mjs` replays the five stages; `npm test` keeps its 1.5 to 3 hour bound to the first warp (the floor was 2 hours until plan 61's faster surface speeds).
8. The page, plan 12's tier table, plan 50's tiers, plan 18's home moon and plan 51's path, amended to point here.

## The scripted climb

`game/scripts/progression-path.mjs` plays a new world headless from the rover start to the first warp; `npm test` runs seeds ci and climb and fails outside 1.5 to 3 hours, and `npm run climb` runs all six. Its times per rung for the R0 to R5 tree are in this file's history at the commit before this rewrite. It is rewritten for the five stages with the code, and the new times go here.

Measured 2026-11-10 (plan 64, workstream D), sim time from the rover start to the first warp. Three players is the bound `npm test` and `npm run climb` hold; one and two players are measurements only and no bound is set for them (plan 64, Decision 5). The bot now sets each lab's recipes itself, since a lab makes nothing until a recipe is set on it; it clears a full hold (home to unload, then jettisons what nothing ahead needs) where it used to stand idle; and a crew of one samples with its only ship.

| Seed | 3 players | 2 players | 1 player |
|---|---|---|---|
| ci | 1h58m03s | 2h14m05s | 4h09m35s |
| b | 1h45m54s | 2h16m42s | 3h46m12s |
| d | 2h19m07s | 2h28m23s | 7h01m53s |
| climb | 1h59m05s | not run | not run |
| a | 1h49m53s | not run | not run |
| c | 1h44m22s | not run | not run |

Before plan 64 the three-player times ran 1h44m11s to 2h05m07s. One player on seed d is the long one: the Computer Mk.3 lands at 3h33m57s, against 1h19m44s on seed ci. These are the bot's times, not a person's: it never stops to look, and it mines and trades by a fixed rule.

## Depends on

- Plans 35, 46, 47 and 48 for the shape and catalogs; plan 50 for Core tiers.
- Plan 54 for faces and ranges, and plan 55 for crossing.
- Plan 12 for thruster tiers, plan 13 for fuel, plan 51 for the zoom path.
- Plan 18 for moons; plan 49 for NPC bases and exotics; plans 33 and 34 for trade and blueprints; plan 40 for hazards.

## Exit test

- A fresh world's landing face has no Aluminum ore field, and clearing rock yields only Stone. Every other face of the home planet has Aluminum ore, Zinc ore and Lead ore; the home moon has Titanium ore, Tungsten ore and Silver ore.
- A crew on the landing face welds a base, a Generator, a Furnace and a Flight engine from the landing face alone, in that order, and a ship flying on Flight engines is refused a range cell with `NEEDS A FLIGHT ENGINE MK2`.
- With a Flight engine Mk2, a ship crosses a range and a face's edge to the next face; without Launch thrusters it is refused lift-off with `NEEDS LAUNCH THRUSTERS`; with them it lifts off, holds in the planet's space and reaches the home moon.
- A ship with Launch thrusters is refused a planet outside the home planet's space with `HELD BY THE WELL: WELD LAUNCH THRUSTERS MK2 TO LEAVE`; its zoom path has no system tier until a crew ship welds Launch thrusters Mk2.
- An Alembic with Glass, Carbon and Lead ingot makes Vitriol, then Gold, once those two recipes are set on it (plan 64: a lab makes nothing until a recipe is set). Titanium ore in a Furnace's or an Alembic's reach stays raw; in a Fabricator's, with Vitriol, it becomes Titanium ingot.
- The drawer on a Computer Mk.1 base lists no stage 2 block, and lists the Computer Mk.2; on a ship docked there, the same.
- `scripts/check-stages.mjs` passes on the catalog (Coherence pass, above).
- The scripted climb reaches the first warp between 1.5 and 3 hours of sim time on every one of its six seeds.
