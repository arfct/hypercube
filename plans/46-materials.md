# Materials

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) moves Aluminum ore off the landing face, lays Copper ore and Iron ore on it, renames Compound to Stone and merges Rock into it, adds Lead ore on the home planet's other faces and Silver ore on the home moon, renames the Chemistry Lab the Alembic (Vitriol, Gold) and adds the Fabricator, the only machine that refines Titanium ore and drops Aluminum ore from Rock's yield. The tables here change with the code.

The catalog of everything a crew mines, refines and combines: raw ores, materials, composites, and the machines that turn one into the next, with yields and rates. Blocks are [47-blocks.md](47-blocks.md); power is [48-power.md](48-power.md); the shape these fill is [35-tech-progression.md](35-tech-progression.md). Every table here is mirrored in `game/sim/catalog.ts`; change both together.

Names are modern. Each item has one alchemical symbol (plan 37), shown beside its name. A raw ore shows its material's symbol in the lavender line colour; the material shows it in the text colour.

## Settled

- Metals are named plainly: the raw is "<metal> ore" (Aluminum ore, Zinc ore, Copper ore, Tungsten ore, Iron ore, Titanium ore, Lithium ore) and the refined metal "<metal> ingot". The mineral names (Laterite, Sphalerite, Malachite, Wolframite, Hematite, Titanite) are dropped; old worlds are renamed on load (state v6). Non-metals keep their names (Clay to Ceramic, Quartz to Glass, Graphite to Carbon).

- The ores are Astroneer's, by planet type as plan 16 lays them out (`TYPE_ORES` and `UNIVERSAL_ORES` in `game/sim/surface.ts`). Regolith is the loose ore in space and Scrap the leftovers of grinding from before blocks had costs.
- Refining yields are integer batches, so the inventories stay whole numbers.
- Machines work their grid's inventory without orders (plan 35).
- The pause switch (formerly Open 1, built with the PR "A pause switch on machines"): each machine piece (the Kit, a Furnace, a Refinery, a Chemistry Lab) carries a paused flag, set and cleared by a `pause` message that the sim validates: the grid is one the ship may edit (its own, or a base in reach), and the piece is a welded machine (`NOT A MACHINE`, `NOT WELDED YET`, `NOT NEAR THAT STRUCTURE`). A paused machine starts no batch and finishes none (a batch in hand waits) and draws no Power, so it never goes dark; it is drawn dimmed as a dark one is, and its telemetry row reads `PAUSED`. The control is the simplest that works on touch: while editing, the overflow (More) lists a `Pause <machine>` or `Resume <machine>` row for each machine on the edited grid, numbered when a kind repeats (`Pause Furnace 2`). Tapping a machine in the editor, as first proposed, would have needed a new tool or a long press on a grid where a tap already places a piece.
- v1 as built: the raw Lithium ingot is named `Lithium ore` in `TYPE_ORES` too, so it never shares a name with the material. An inventory already over capacity may still refine, since refining never grows it; it only refuses a batch whose output would raise it past its capacity.

## Raw

| Raw | Symbol | Where | Becomes |
|---|---|---|---|
| Aluminum ore | 🝅 | every surface | Aluminum ingot |
| Clay | 🝙 | every surface | Ceramic |
| Quartz | 🝂 | every surface | Glass |
| Graphite | 🝗 | every surface | Carbon |
| Compound | 🜘 | every surface | used raw |
| Resin | 🝉 | every surface but moons | used raw |
| Zinc ore | 🝍 | terran, terran moon | Zinc ingot |
| Copper ore | ♀ | terran, arid | Copper ingot |
| Tungsten ore | 🝑 | arid, terran moon | Tungsten ingot |
| Iron ore | ♂ | tundra, exotic moon | Iron ingot |
| Titanium ore | 🝏 | tundra, exotic | Titanium ingot |
| Lithium ore | 🜶 | exotic, exotic moon | Lithium ingot |
| Regolith | 🜃 | loose in space, spilled by Extractors | Aluminum ingot, at a fixed poor yield |
| Scrap | 🝎 | old worlds' grinding | Aluminum ingot, one for one |
| Rock | 🝌 | cleared from a surface by the builder (plan 54) | a universal ore, ten for one, in the Kit only |

## Materials

| Material | Symbol | From | First uses (plan 47) |
|---|---|---|---|
| Aluminum ingot | 🝅 | Aluminum ore, Regolith, Scrap | Light armor, Cockpit, Cargo, Storage, Thruster, Furnace |
| Ceramic | 🝙 | Clay | Furnace, Storage, Thruster nozzles, Chemistry Lab |
| Glass | 🝂 | Quartz | Solar panel, Cockpit, Chemistry Lab, Refinery |
| Carbon | 🝗 | Graphite | Generator fuel, Steel, Carbide, Plastic |
| Zinc ingot | 🝍 | Zinc ore | Battery |
| Copper ingot | ♀ | Copper ore | Battery, Generator, Refinery, Alloy |
| Tungsten ingot | 🝑 | Tungsten ore | Chemistry Lab, Carbide |
| Iron ingot | ♂ | Iron ore | Steel |
| Titanium ingot | 🝏 | Titanium ore | Reactor |
| Lithium ingot | 🜶 | Lithium ore | Reactor fuel, Large battery |

## Exotics

No ore, no refining, no quality: only NPC stock has them (plan 49), and later jobs (plan 34). Symbols from plan 37.

| Exotic | Symbol | Sold by | First uses |
|---|---|---|---|
| Isotope | 🜀 | rim Depots | Foundry (plan 36) |
| Lattice | 🜎 | middle Works | Beacon (planned) |
| Culture | 🝇 | core Archives | Drone core (plan 17) |

## Composites

Made in a Chemistry Lab (Astroneer's), one of each input to one output, 20 s a batch.

| Composite | Symbol | Inputs | First uses |
|---|---|---|---|
| Steel | 🜟 | Iron ingot, Carbon | Heavy armor, Refinery |
| Alloy | 🝛 | Aluminum ingot, Copper ingot | Large battery |
| Carbide | 🝒 | Tungsten ingot, Carbon | Drill, Reactor |
| Plastic | 🝊 | Compound, Carbon | Large battery |

Astroneer's Steel also takes Argon, and its other composites take gases; with no atmosphere mining in v1 those inputs are dropped. Rubber (Resin and Compound) is reserved for wheels (plan 12's T1) and is not made in v1.

## Refining machines

| Machine | Symbol | Grid | Takes | Batch | Time | Power | Rung |
|---|---|---|---|---|---|---|---|
| Kit (in every Cockpit) | 🝦 | ship | Aluminum ore, Clay, Quartz, Graphite, Regolith, Scrap, Rock | 3 raw to 1 | 10 s | none | R0 |
| Furnace | 🝥 | ship or base | every raw that refines | 2 raw to 1 | 10 s | 1 U/s | R0 |
| Refinery | 🝣 | base | every raw that refines | 3 raw to 2 | 6 s | 4 U/s | R2 |
| Foundry | 🝧 | base | every raw that refines | 1 raw to 1 | 2 s | 8 U/s | R4 |
| Chemistry Lab | 🝭 | base | two materials or Compound | 1 + 1 to 1 | 20 s | 2 U/s | R1 |

Regolith refines at 4 to 1 and Scrap at 1 to 1 in every machine that takes them, whatever its yield. Rock refines at 10 to 1 in the Kit alone, into one universal ore (Compound, Resin, Clay, Quartz, Aluminum ore or Graphite) rolled from the Kit's piece and its count of Rock batches, so a replay rolls the same (plan 54).

The Kit is Space Engineers' Survival Kit: poor and slow, but on every ship from the start, so the first Furnace can be built from the home surface alone. Emergency fuel: while its ship holds under 2 Carbon and has a fuel-burning Thruster, the Kit makes Carbon first, from 3 Graphite, or with none from 3 of whatever raw the ship holds most of, so a ship that runs dry with ore aboard can still get home (machine times doubled and this rule added with the scripted climb, plan 36). The Furnace is the Basic Refinery and Astroneer's Smelting Furnace; the Refinery yields a third more (2 for 3 against 1 for 2), as Space Engineers' Refinery does over its Basic Refinery.

## The selection rule

Each tick a machine with Power and no batch in progress starts one:

1. A refiner picks the raw in reach whose material has the lowest count in its inventory, ties broken by the order of the Raw table, and starts a batch if the inventory has room for the output.
2. A Chemistry Lab picks the composite with the lowest count below its reserve of 10 whose inputs are in reach, ties by the order of the Composites table.
3. Inputs are taken when the batch starts and the output is added when it ends. A machine that loses Power mid-batch pauses and resumes; nothing is lost.

In reach means the grid's inventory: a base's pool, or a ship's cargo plus the pool of the base it is docked at, cargo first (plan 32). Output goes to the cargo when there is room, else the docked pool.

## Open

1. Whether the crew can set a material a machine should not touch (the pause switch is settled above), for when Carbon is wanted as fuel and the Lab keeps turning it into Steel.
2. Gases and the Air class: Astroneer's Atmospheric Condenser and its composites (Silicone, Steel with Argon, Titanium ingot Alloy).
3. Quality (plan 35's later layer).
4. Whether Regolith should refine to more than Aluminum ingot (Space Engineers' Stone gives traces of iron, nickel and silicon).

## Proposed

1. Nothing finer than the pause switch until play asks for it. Carbon is protected meanwhile by the Lab's reserve of 10 being per composite, so the Lab stops once it has 10 of each, and by a ship's fuel reserve of 6 (plan 47), which unloading leaves aboard.
2. With plan 10's atmospheres, as a later rung.
3. As plan 35 says, at R4.
4. No; Regolith stays the poor universal ore that keeps a crew in Aluminum ingot.

## Depends on

- Plan 16 for ores by planet type; plan 31 for mining; plan 32 for inventories; plan 48 for Power; plan 37 for the symbols.

## Exit test

- `scripts/check-catalog.mjs` matches every table here against `game/sim/catalog.ts`.
- A sim run: a Furnace with Power and 20 Aluminum ore in its base's pool turns them into 10 Aluminum ingot in 100 s; a Refinery with 21 Aluminum ore makes 14 Aluminum ingot in 42 s; the Kit makes 1 Aluminum ingot from 3 Aluminum ore in 10 s with no Power.
- A Chemistry Lab with 12 Iron ingot and 12 Carbon and no Steel stops at 10 Steel.
- A Furnace's grid losing Power mid-batch finishes the batch after Power returns, with no input lost.
