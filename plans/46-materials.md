# Materials

Amended 2026-11-10 ([64-evaluation-fixes.md](64-evaluation-fixes.md), owner decision): a lab (Alembic, Fabricator) makes nothing until a recipe is set on that machine, chosen by tapping the welded lab in build mode; the selection rule below then applies among the recipes that are set. A docked ship's Kit may draw on the base's stock (issue 177, kept). Methane and Culture are marked not in the game yet (`notYet` in the catalog): nothing takes them.

Amended 2026-11-08, after that day's playtest thread (thruster names): Propellant is a new composite (🝈, Resin + Carbon, in the Alembic or Fabricator, 20 s) that Launch thrusters and Launch thrusters Mk2 burn; the Flight engines keep Carbon. Gases are new (Gases, below): a stage 4 Condenser at a planet draws its planet's gas, 1 per 60 s while lit: Argon (🝣) on terran and tundra, Methane (🝬) on arid, Hydrogen (🜂) on exotic worlds, none on a moon. Quintessence (🜉) is a Fabricator-only composite of Hydrogen + Argon, 20 s, and the Warp core's fuel, 1 a jump. Gold is no longer needed before stage 5: the Orbital thruster is gone and the Fabricator takes Lead ingot 10 in its place; the Warp core costs Gold 10 and Lattice 2. Isotope is back on the Foundry.

Amended 2026-11-08 (issue 190): the Graphite raw is renamed Coal and keeps the alchemical sign for ashes; the Generator burns Coal as mined, Carbon only when the grid holds no Coal (Coal, below). The Alembic moves to stage 2 with the Gold it makes, which the Orbital thruster now asks for instead of the Computer Mk.3. Old worlds rename Graphite to Coal on load (state v22).

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) moves Aluminum ore off the landing face, lays Copper ore and Iron ore on it, renames Compound to Stone and merges Rock into it, adds Lead ore on the home planet's other faces and Silver ore on the home moon, renames the Chemistry Lab the Alembic (Vitriol, Gold) and adds the Fabricator, the only machine that refines Titanium ore and drops Aluminum ore from Rock's yield. The tables here change with the code.

The catalog of everything a crew mines, refines and combines: raw ores, materials, composites, and the machines that turn one into the next, with yields and rates. Blocks are [47-blocks.md](47-blocks.md); power is [48-power.md](48-power.md); the shape these fill is [35-tech-progression.md](35-tech-progression.md). Every table here is mirrored in `game/sim/catalog.ts`; change both together.

Names are modern. Each item has one alchemical symbol (plan 37), shown beside its name in a square tile of its family's colour. An ore and its ingot, a raw and its material, share the symbol and the colour.

## Settled

- Metals are named plainly: the raw is "<metal> ore" (Aluminum ore, Zinc ore, Copper ore, Tungsten ore, Iron ore, Titanium ore, Lithium ore) and the refined metal "<metal> ingot". The mineral names (Laterite, Sphalerite, Malachite, Wolframite, Hematite, Titanite) are dropped; old worlds are renamed on load (state v6). Non-metals keep their names (Clay to Ceramic, Quartz to Glass, Coal to Carbon).

- The ores are Astroneer's, by planet type as plan 16 lays them out (`TYPE_ORES` and `UNIVERSAL_ORES` in `game/sim/surface.ts`). Regolith is the loose ore in space and Scrap the leftovers of grinding from before blocks had costs.
- Refining yields are integer batches, so the inventories stay whole numbers.
- Machines work their grid's inventory without orders (plan 35).
- The pause switch (formerly Open 1, built with the PR "A pause switch on machines"): each machine piece (the Kit, a Furnace, a Refinery, an Alembic) carries a paused flag, set and cleared by a `pause` message that the sim validates: the grid is one the ship may edit (its own, or a base in reach), and the piece is a welded machine (`NOT A MACHINE`, `NOT WELDED YET`, `NOT NEAR THAT STRUCTURE`). A paused machine starts no batch and finishes none (a batch in hand waits) and draws no Power, so it never goes dark; it is drawn dimmed as a dark one is, and its telemetry row reads `PAUSED`. The control is the simplest that works on touch: while editing, the overflow (More) lists a `Pause <machine>` or `Resume <machine>` row for each machine on the edited grid, numbered when a kind repeats (`Pause Furnace 2`). Tapping a machine in the editor, as first proposed, would have needed a new tool or a long press on a grid where a tap already places a piece.
- v1 as built: the raw Lithium ingot is named `Lithium ore` in `TYPE_ORES` too, so it never shares a name with the material. An inventory already over capacity may still refine, since refining never grows it; it only refuses a batch whose output would raise it past its capacity.

## Raw

| Raw | Symbol | Where | Becomes |
|---|---|---|---|
| Aluminum ore | 🜲 | every surface | Aluminum ingot |
| Clay | 🜃 | every surface | Ceramic |
| Quartz | 🝘 | every surface | Glass |
| Coal | 🝗 | every surface | Carbon |
| Resin | 🝉 | every surface but moons | used raw |
| Stone | 🝌 | clearing rock, landing face | used raw |
| Lead ore | ♄ | home planet other faces | Lead ingot |
| Silver ore | 🜛 | home moon | Silver ingot |
| Zinc ore | 🝍 | terran, terran moon | Zinc ingot |
| Copper ore | ♀ | terran, arid | Copper ingot |
| Tungsten ore | 🝑 | arid, terran moon | Tungsten ingot |
| Iron ore | ♂ | tundra, exotic moon | Iron ingot |
| Titanium ore | 🝏 | tundra, exotic | Titanium ingot |
| Lithium ore | 🜶 | exotic, exotic moon | Lithium ingot |
| Regolith | 🝋 | loose in space, spilled by Extractors | Aluminum ingot, at a fixed poor yield |
| Scrap | 🝎 | old worlds' grinding | Aluminum ingot, one for one |

## Coal

Coal is the fuel a crew finds first and burns as it comes out of the ground: the Generator takes Coal before Carbon, so the first Power needs no refining. Refined in the Kit or any refiner, Coal becomes Carbon, which is what the fuel thrusters burn and what Vitriol, Steel, Carbide and Plastic take. The carbon chain above Coal is unchanged: Carbon is the refined (graphite) form and keeps every use it had, and Diamond is reserved as its next form, not made in v1. The smallest change that keeps it is a rename of the raw, not a new refining step, so a unit of fuel still costs one Furnace pass.

| Raw | Symbol | Code point | Unicode name | Burns in | Refines to |
|---|---|---|---|---|---|
| Coal | 🝗 | 1F757 | Alchemical symbol for ashes | Generator | Carbon |

## Materials

| Material | Symbol | From | First uses (plan 47) |
|---|---|---|---|
| Aluminum ingot | 🜲 | Aluminum ore, Regolith, Scrap | Light armor, Cockpit, Cargo, Storage, Thruster, Furnace |
| Ceramic | 🜃 | Clay | Furnace, Storage, Thruster nozzles, Alembic |
| Glass | 🝘 | Quartz | Solar panel, Cockpit, Alembic, Refinery |
| Carbon | 🝗 | Coal | Flight engine fuel, Generator fuel when there is no Coal, Vitriol, Steel, Carbide, Plastic, Propellant |
| Zinc ingot | 🝍 | Zinc ore | Battery |
| Copper ingot | ♀ | Copper ore | Battery, Generator, Refinery, Alloy |
| Tungsten ingot | 🝑 | Tungsten ore | Carbide |
| Iron ingot | ♂ | Iron ore | Steel |
| Titanium ingot | 🝏 | Titanium ore | Fabricator, Reactor |
| Lithium ingot | 🜶 | Lithium ore | Reactor fuel, Large battery |
| Lead ingot | ♄ | Lead ore | Computer Mk.3, Fabricator, Gold (Alchemy) |
| Silver ingot | 🜛 | Silver ore | Fabricator |
| Vitriol | 🜖 | Glass + Carbon (Alchemy) | Gold, Titanium ingot |
| Gold | 🜚 | Lead ingot + Vitriol (Alchemy) | Folding Core |

## Exotics

No ore, no refining, no quality: only NPC stock has them (plan 49), and later jobs (plan 34). Symbols from plan 37.

| Exotic | Symbol | Sold by | First uses |
|---|---|---|---|
| Isotope | 🜀 | rim Depots | Foundry (plan 36) |
| Lattice | 🜎 | middle Works; the home base imports it | Folding Core |
| Culture | 🝇 | core Archives | Drone core (plan 17) |
| Record | 🝮 | wrecks, core Archives | Read by a base's Computer for Data (plan 56) |

## Gases

No field and no refining: a Condenser (plan 47, stage 4) at a planet draws its planet's atmosphere into its base's pool, 1 unit per 60 s while lit, by the planet's kind. A moon has no atmosphere and gives none (`NO ATMOSPHERE HERE`). The home base imports Hydrogen (plan 49), since a home sector may have no exotic world. Symbols from the alchemical block, free elsewhere in this plan.

| Gas | Symbol | Where | First uses |
|---|---|---|---|
| Argon | 🝣 | terran, tundra | Quintessence |
| Methane | 🝬 | arid | none yet |
| Hydrogen | 🜂 | exotic | Quintessence |

## Composites

Made in an Alembic or Fabricator (Astroneer's), one of each input to one output, 20 s a batch.

| Composite | Symbol | Inputs | First uses |
|---|---|---|---|
| Steel | 🜟 | Iron ingot, Carbon | Heavy armor, Refinery |
| Alloy | 🝛 | Aluminum ingot, Copper ingot | Large battery |
| Carbide | 🝒 | Tungsten ingot, Carbon | Drill, Reactor |
| Plastic | 🝊 | Resin, Carbon | Large battery |
| Propellant | 🝈 | Resin, Carbon | Launch thrusters' fuel |
| Quintessence | 🜉 | Hydrogen, Argon | the Folding Core's fuel, 1 a fold; the Fabricator alone makes it |

Astroneer's Steel also takes Argon, and its other composites take gases; those inputs stay dropped, and only Quintessence takes gases. Rubber (Resin and Compound) is reserved for wheels (plan 12's T1) and is not made in v1.

## Refining machines

| Machine | Grid | Takes | Batch | Time | Power | Stage |
|---|---|---|---|---|---|---|
| Crucible (in every Cockpit) | ship | Aluminum ore, Clay, Quartz, Coal, Regolith, Scrap | 3 raw to 1 | 10 s | none | S1 |
| Furnace | base | every raw that refines (not Titanium ore) | 2 raw to 1 | 10 s | 1 U/s | S1 |
| Refinery | base | every raw that refines (not Titanium ore) | 3 raw to 2 | 6 s | 4 U/s | S4 |
| Foundry | base | every raw that refines (not Titanium ore) | 1 raw to 1 | 2 s | 8 U/s | S5 |
| Alembic | base | two materials or Compound | 1 + 1 to 1 | 20 s | 2 U/s | S2 |
| Fabricator | base | two materials or Compound, and Titanium ore | 1 + 1 to 1 (or 2 to 1 for Titanium) | 20 s | 4 U/s | S3 |

Regolith refines at 4 to 1 and Scrap at 1 to 1 in every machine that takes them, whatever its yield. The Fabricator alone refines Titanium ore at 2 to 1 with Vitriol into Titanium ingot; every other refiner refuses it.

The Kit is Space Engineers' Survival Kit: poor and slow, but on every ship from the start, so the first Furnace can be built from the home surface alone. Emergency fuel: while its ship holds under 2 Carbon and has a Flight engine (the thrusters that burn Carbon), the Kit makes Carbon first, from 3 Coal, or with none from 3 of whatever raw the ship holds most of, so a ship that runs dry with ore aboard can still get home (machine times doubled and this rule added with the scripted climb, plan 36). The Furnace is the Basic Refinery and Astroneer's Smelting Furnace; the Refinery yields a third more (2 for 3 against 1 for 2), as Space Engineers' Refinery does over its Basic Refinery.

## The selection rule

Each tick a machine with Power and no batch in progress starts one:

1. A refiner picks the raw in reach whose material has the lowest count in its inventory, ties broken by the order of the Raw table, and starts a batch if the inventory has room for the output.
2. An Alembic or Fabricator picks the composite with the lowest count below its reserve of 10 whose inputs are in reach, ties by the order of the Composites table.
3. Inputs are taken when the batch starts and the output is added when it ends. A machine that loses Power mid-batch pauses and resumes; nothing is lost.

In reach means the grid's inventory: a base's pool, or a ship's cargo plus the pool of the base it is docked at, cargo first (plan 32). Output goes to the cargo when there is room, else the docked pool.

Renamed 2026-11-22 (plan 71, the Introduction addendum): The machine table's first row carry the names the game now shows, Antigravity field (was Flight engine), Flight engine (was Flight engine Mk2) and Crucible (was Kit), because `npm run check` reads them. The text above keeps the names as written.

Renamed 2026-11-22 (plan 71, the Introduction addendum): the rows naming the Warp core carry the name the game now shows, Folding Core, and "a fold" where they said "a jump", because `npm run check` reads them. The text above keeps the names as written.
