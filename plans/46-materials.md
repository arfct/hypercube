# Materials

The catalog of everything a crew mines, refines and combines: raw ores, materials, composites, and the machines that turn one into the next, with yields and rates. Blocks are [47-blocks.md](47-blocks.md); power is [48-power.md](48-power.md); the shape these fill is [35-tech-progression.md](35-tech-progression.md). Every table here is mirrored in `game/sim/catalog.ts`; change both together.

Names are modern. Each item has one alchemical symbol (plan 37), shown beside its name. A raw ore shows its material's symbol in the lavender line colour; the material shows it in the text colour.

## Settled

- The ores are Astroneer's, by planet type as plan 16 lays them out (`TYPE_ORES` and `UNIVERSAL_ORES` in `game/sim/surface.ts`). Regolith is the loose ore in space and Scrap the leftovers of grinding from before blocks had costs.
- Refining yields are integer batches, so the inventories stay whole numbers.
- Machines work their grid's inventory without orders (plan 35).
- v1 as built: the raw Lithium is named `Lithium ore` in `TYPE_ORES` too, so it never shares a name with the material. An inventory already over capacity may still refine, since refining never grows it; it only refuses a batch whose output would raise it past its capacity.

## Raw

| Raw | Symbol | Where | Becomes |
|---|---|---|---|
| Laterite | 🝅 | every surface | Aluminum |
| Clay | 🝙 | every surface | Ceramic |
| Quartz | 🝂 | every surface | Glass |
| Graphite | 🝗 | every surface | Carbon |
| Compound | 🜘 | every surface | used raw |
| Resin | 🝉 | every surface but moons | used raw |
| Sphalerite | 🝍 | terran, terran moon | Zinc |
| Malachite | ♀ | terran, arid | Copper |
| Wolframite | 🝑 | arid, terran moon | Tungsten |
| Hematite | ♂ | tundra, exotic moon | Iron |
| Titanite | 🝏 | tundra, exotic | Titanium |
| Lithium ore | 🜶 | exotic, exotic moon | Lithium |
| Regolith | 🜃 | loose in space, spilled by Extractors | Aluminum, at a fixed poor yield |
| Scrap | 🝎 | old worlds' grinding | Aluminum, one for one |

## Materials

| Material | Symbol | From | First uses (plan 47) |
|---|---|---|---|
| Aluminum | 🝅 | Laterite, Regolith, Scrap | Light armor, Cockpit, Cargo, Storage, Thruster, Furnace |
| Ceramic | 🝙 | Clay | Furnace, Storage, Thruster nozzles, Chemistry Lab |
| Glass | 🝂 | Quartz | Solar panel, Cockpit, Chemistry Lab, Refinery |
| Carbon | 🝗 | Graphite | Generator fuel, Steel, Carbide, Plastic |
| Zinc | 🝍 | Sphalerite | Battery |
| Copper | ♀ | Malachite | Battery, Generator, Refinery, Alloy |
| Tungsten | 🝑 | Wolframite | Chemistry Lab, Carbide |
| Iron | ♂ | Hematite | Steel |
| Titanium | 🝏 | Titanite | Reactor |
| Lithium | 🜶 | Lithium ore | Reactor fuel, Large battery |

## Composites

Made in a Chemistry Lab (Astroneer's), one of each input to one output, 10 s a batch.

| Composite | Symbol | Inputs | First uses |
|---|---|---|---|
| Steel | 🜟 | Iron, Carbon | Heavy armor, Refinery |
| Alloy | 🝛 | Aluminum, Copper | Large battery |
| Carbide | 🝒 | Tungsten, Carbon | Drill, Reactor |
| Plastic | 🝊 | Compound, Carbon | Large battery |

Astroneer's Steel also takes Argon, and its other composites take gases; with no atmosphere mining in v1 those inputs are dropped. Rubber (Resin and Compound) is reserved for wheels (plan 12's T1) and is not made in v1.

## Refining machines

| Machine | Symbol | Grid | Takes | Batch | Time | Power | Rung |
|---|---|---|---|---|---|---|---|
| Kit (in every Cockpit) | 🝦 | ship | Laterite, Clay, Quartz, Graphite, Regolith, Scrap | 3 raw to 1 | 10 s | none | R0 |
| Furnace | 🝥 | ship or base | every raw that refines | 2 raw to 1 | 5 s | 1 U/s | R0 |
| Refinery | 🝣 | base | every raw that refines | 3 raw to 2 | 3 s | 4 U/s | R2 |
| Chemistry Lab | 🝭 | base | two materials or Compound | 1 + 1 to 1 | 10 s | 2 U/s | R1 |

Regolith refines at 4 to 1 and Scrap at 1 to 1 in every machine that takes them, whatever its yield.

The Kit is Space Engineers' Survival Kit: poor and slow, but on every ship from the start, so the first Furnace can be built from the home surface alone. The Furnace is the Basic Refinery and Astroneer's Smelting Furnace; the Refinery yields a third more (2 for 3 against 1 for 2), as Space Engineers' Refinery does over its Basic Refinery.

## The selection rule

Each tick a machine with Power and no batch in progress starts one:

1. A refiner picks the raw in reach whose material has the lowest count in its inventory, ties broken by the order of the Raw table, and starts a batch if the inventory has room for the output.
2. A Chemistry Lab picks the composite with the lowest count below its reserve of 10 whose inputs are in reach, ties by the order of the Composites table.
3. Inputs are taken when the batch starts and the output is added when it ends. A machine that loses Power mid-batch pauses and resumes; nothing is lost.

In reach means the grid's inventory: a base's pool, or a ship's cargo plus the pool of the base it is docked at, cargo first (plan 32). Output goes to the cargo when there is room, else the docked pool.

## Open

1. Whether the crew can steer a machine (pause it, or set a material it should not touch), for when Carbon is wanted as fuel and the Lab keeps turning it into Steel.
2. Gases and the Air class: Astroneer's Atmospheric Condenser and its composites (Silicone, Steel with Argon, Titanium Alloy).
3. Quality (plan 35's later layer).
4. Whether Regolith should refine to more than Aluminum (Space Engineers' Stone gives traces of iron, nickel and silicon).

## Proposed

1. A per-machine hold toggle in v1.1: tapping a machine in the editor turns it off, shown dark; nothing finer until play asks for it. Carbon is protected meanwhile by the Lab's reserve of 10 being per composite, so the Lab stops once it has 10 of each.
2. With plan 10's atmospheres, as a later rung.
3. As plan 35 says, at R4.
4. No; Regolith stays the poor universal ore that keeps a crew in Aluminum.

## Depends on

- Plan 16 for ores by planet type; plan 31 for mining; plan 32 for inventories; plan 48 for Power; plan 37 for the symbols.

## Exit test

- `scripts/check-catalog.mjs` matches every table here against `game/sim/catalog.ts`.
- A sim run: a Furnace with Power and 20 Laterite in its base's pool turns them into 10 Aluminum in 50 s; a Refinery with 21 Laterite makes 14 Aluminum in 21 s; the Kit makes 1 Aluminum from 3 Laterite in 10 s with no Power.
- A Chemistry Lab with 12 Iron and 12 Carbon and no Steel stops at 10 Steel.
- A Furnace's grid losing Power mid-batch finishes the batch after Power returns, with no input lost.
