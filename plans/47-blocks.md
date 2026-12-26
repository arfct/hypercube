# Blocks

Amended 2026-12-26: a Material sensor scans for any raw material, found before or not. The rule that the crew had to have found it first blocked the second goal, Mine ore, which asks for Quartz or Clay before either is held. In the Guide window's Materials tab every raw with an ore field carries Scan, and while a sensor is on a face, each ore of that face the crew has never heard of is listed as its riddle with Scan. A scan does not count as finding the material.

Amended 2026-11-15: the Sensor is the first step of the first session ([52-first-session.md](52-first-session.md)), so it costs Stone 3 and is in the starter set at stage 1 (was Glass 2, Copper ingot 2, Iron ingot 1, stage 2, 200 Data). It is a Material sensor: it shows nothing by itself. Welded on a ship or a base, it lets its crew scan the one face it is on for a material the crew has researched (found), from the Scan button on that material's row in the build window's Materials tab; the scan shows every field of that material's ore on that face, through the fog, to the crew from then on (`state.surfaces[key].scans`, by crew), and nothing else. It no longer gates the orbit, system and galaxy views; every view is open (plan 51). A region scanner built in a base that uncovers a whole face is later work.

Amended 2026-11-10: mass, the load on Wheels and thrust over mass move to [61-vehicle-mass.md](61-vehicle-mass.md).

Amended 2026-11-08, after that day's playtest thread (thruster names): the six fuel thrusters fold to five rungs with plain names. The Thruster is the Flight engine (S1, flies its face, burns Carbon); the Flight thruster is the Flight engine Mk2 (S2, over ranges and across a face's edge, burns Carbon); the Launch thruster is Launch thrusters (S2) and takes over the Orbital thruster's reach: it lifts off to the planet's space and flies it to its moons and orbital bases. The Orbital thruster is gone; a saved world's Orbital thruster pieces become Launch thrusters (state v23). Thruster Mk3 is Launch thrusters Mk2 (S4, leaves the well); the Warp drive is the Warp core (S5). Block ids stay (`thruster`, `flightThruster`, `launchThruster`, `thrusterMk3`, `warpDrive`). Launch thrusters and Launch thrusters Mk2 burn Propellant (plan 46), 1 per 60 s and 1 per 40 s; the Flight engines keep Carbon; a ship holding both feeds each thruster its own, and keeps a reserve of each. The Warp core costs Gold 10 and Lattice 2 with its metals (was Isotope 1) and burns 1 Quintessence a jump (`NO QUINTESSENCE` without one aboard). The Fabricator costs Lead ingot 10 in place of Gold 10, so no block before stage 5 needs Gold. The Foundry takes Isotope 1 again, so the Depot's Isotope keeps a use before the Warp core. The Condenser is new at stage 4 (800 Data; Titanium ingot 4, Glass 4, Copper ingot 4; at a planet; draws 1 U/s): it draws its planet's gas into the base, one unit per 60 s while lit (plan 46, Gases).

Amended 2026-11-08, after that day's playtest (issue 190): the Generator burns Coal, 1 per 60 s at full draw, or Carbon, 1 per 120 s, when the grid holds no Coal (was 1 Carbon per 30 s). The Extractor moves to stage 3 at 500 Data (was stage 1, 150); the Alembic to stage 2 at 300 (was stage 1, 250); the Sensor is new at stage 2, 200 Data, Glass 2, Copper ingot 2, Iron ingot 1, and opens the orbit, system and galaxy views. Gold moves from the Computer Mk.3 (now Lead ingot 10 in its place) to the Orbital thruster (Gold 2 added). The Foundry costs Tungsten ingot 40 (was 160) and no Isotope (was 1); the Warp drive takes Isotope 1 (was 2) and costs 5,000 Data (was 4,000). The Core's tier no longer gates welding ([50-base-computer.md](50-base-computer.md)): the Computers' Does column says what they run.

Amended 2026-11-08: the "what unlocks it" column (`needs`) is replaced by a Data price per block, learned per crew ([56-research.md](56-research.md)); the Price column is Data; 0 is the starter set.

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) moves to five stages (S1–S5), replaces Compound with Stone, merges Rock into Stone, adds new thrusters (flightThruster, launchThruster, orbitalThruster, thrusterMk3), renames the Chemistry Lab to Alembic and adds a Fabricator, changes block costs to use Stone/Resin instead of Aluminum ingot for early blocks. The tables here change with the code.

The catalog of every buildable piece: hull, core, capacity, Power, thrusters and machines. Every table here is mirrored in `game/sim/catalog.ts`; change both together.

Blocks carry no symbol (the alchemical set is for items only). A block's name is what the player sees; its id is the code key.

## Settled

- Blocks are grouped by stage (plan 36): S1 (Landfall), S2 (The planet), S3 (Orbit), S4 (The system), S5 (The galaxy).
- Early blocks cost Stone and Resin instead of Aluminum ingot, so the landing face alone pays for them.
- Thrusters have thrust values and fuel burn rates (plan 36, Reach).
- Computer tiers run higher-stage machines: Mk.1 (S1), Mk.2 (S2), Mk.3 (S3), Mk.4 (S4), Mk.5 (S5). They do not gate welding: a crew welds any block it has learned with Data (plan 56), on any grid (plan 50, amended 2026-11-08).

## The catalog

| Block | Grid | Shape | Cost | Does | Price | Stage |
|---|---|---|---|---|---|---|
| Light armor | both | any | Stone 1 | hull | 0 | S1 |
| Pad | B | flat | Stone 2 | a ship sets down on it (plan 44) | 0 | S1 |
| Cockpit | S | cube | Stone 4, Glass 2 | the Crucible (plan 46); holds 10; a 10 U battery; ship up to 3x4x2 | 0 | S1 |
| Cockpit Mk.2 | S | cube | Stone 6, Copper ingot 20, Iron ingot 20, Glass 4 | the Crucible; holds 10; a 10 U battery; ship up to 5x5x2 | 400 | S1 |
| Cockpit Mk.3 | S | cube | Lead ingot 10, Aluminum ingot 6, Zinc ingot 40, Iron ingot 40 | the Crucible; holds 10; a 10 U battery; ship up to 5x6x3 | 1000 | S2 |
| Cockpit Mk.4 | S | cube | Titanium ingot 16, Silver ingot 12, Carbide 12, Zinc ingot 40 | the Crucible; holds 10; a 10 U battery; ship up to 7x9x3 | 2000 | S3 |
| Cockpit Mk.5 | S | cube | Steel 20, Lithium ingot 40, Isotope 1 | the Crucible; holds 10; a 10 U battery; ship up to 9x12x3 | 4000 | S4 |
| Computer | B | cube | Stone 2, Glass 1 | the base core (plan 50) | 0 | S1 |
| Cargo | S | cube | Resin 2 | holds 10 | 0 | S1 |
| Wheels | S | flat | Resin 1 | drives on a surface; no flight | 0 | S1 |
| Storage | B | cube | Stone 2, Resin 2 | holds 50 | 0 | S1 |
| Antigravity field | S | slope | Resin 2, Copper ingot 1, Ceramic 1 | thrust 1; burns Carbon; flies its face, not over a range | 150 | S1 |
| Furnace | B | cube | Stone 3, Ceramic 2 | refines every raw, 2 to 1; draws 1 U/s | 0 | S1 |
| Generator | B | cube | Stone 2, Glass 2, Ceramic 1 | burns 1 Coal per 60 s, or 1 Carbon per 120 s, at full draw; makes 4 U/s | 0 | S1 |
| Computer Mk.2 | B | cube | Stone 6, Copper ingot 20, Iron ingot 20, Glass 4 | the base core at Mk.2: runs stage 2 machines; draws 2 U/s | 400 | S1 |
| Material sensor | both | cube | Stone 3 | scans its face for a raw material | 0 | S1 |
| Alembic | B | cube | Stone 4, Glass 6, Copper ingot 4 | Vitriol, Gold, Propellant and the composites (Alchemy); draws 2 U/s | 300 | S2 |
| Solar panel | both | flat | Aluminum ingot 1, Glass 2 | Power from the star; makes 1 U/s | 300 | S2 |
| Battery | both | cube | Aluminum ingot 1, Zinc ingot 1, Copper ingot 1 | stores 50 U; rate 5 U/s | 300 | S2 |
| Flight engine | S | slope | Iron ingot 2, Copper ingot 1, Ceramic 1 | thrust 1; burns Carbon; flies over ranges and across a face's edge | 300 | S2 |
| Launch thrusters | S | slope | Aluminum ingot 2, Iron ingot 1, Ceramic 1 | thrust 1.5; burns Propellant; lifts off to the planet's space and flies it to its moons | 600 | S2 |
| Computer Mk.3 | B | cube | Lead ingot 10, Aluminum ingot 6, Zinc ingot 40, Iron ingot 40 | the base core at Mk.3: runs stage 3 machines; draws 5 U/s | 1000 | S2 |
| Ion thruster | S | slope | Aluminum ingot 2, Copper ingot 1, Glass 1 | thrust 0.5 on Power, inside the planet's space; draws 2 U/s | 600 | S3 |
| Fabricator | B | cube | Tungsten ingot 30, Silver ingot 10, Lead ingot 10, Glass 6 | every Alembic recipe, Titanium ingot and Quintessence; draws 4 U/s | 1200 | S3 |
| Extractor | B, at a planet | flat | Stone 4, Ceramic 2 | spills its planet's primary ore; Copper ore on the home planet | 500 | S3 |
| Drill | S | cube | Aluminum ingot 1, Carbide 1 | hand mining half again as fast per Drill, two at most; draws 1 U/s | 500 | S3 |
| Computer Mk.4 | B | cube | Titanium ingot 16, Silver ingot 12, Carbide 12, Zinc ingot 40 | the base core at Mk.4: runs stage 4 machines; draws 8 U/s | 2000 | S3 |
| Launch thrusters Mk2 | S | slope | Titanium ingot 2, Carbide 1, Ceramic 1 | thrust 2; burns Propellant; leaves the well for the system | 1200 | S4 |
| Heavy armor | both | any | Steel 1 | hull, three times the mass | 600 | S4 |
| Refinery | B | cube | Steel 12, Copper ingot 40, Tungsten ingot 40, Glass 6 | refines every raw, 3 to 2; draws 4 U/s | 1500 | S4 |
| Heat Shield | S | cube | Ceramic 2, Aluminum ingot 1 | the ship ignores heat (plan 40) | 800 | S4 |
| Titanium armor | both | any | Titanium ingot 1 | hull, 20 hit points; ignores burn | 1000 | S4 |
| Condenser | B, at a planet | flat | Titanium ingot 4, Glass 4, Copper ingot 4 | draws its planet's gas into the base, 1 per 60 s: Argon on terran and tundra, Methane on arid, Hydrogen on exotic; none on a moon; draws 1 U/s | 800 | S4 |
| Computer Mk.5 | B | cube | Steel 20, Lithium ingot 40, Isotope 1 | the base core at Mk.5: runs stage 5 machines; draws 10 U/s | 4000 | S4 |
| Reactor | B | cube | Titanium ingot 30, Carbide 12, Lithium ingot 20 | burns 1 Lithium ingot per 600 s at full draw; makes 20 U/s | 2500 | S5 |
| Large battery | B | cube | Alloy 2, Plastic 1, Lithium ingot 2 | stores 500 U; rate 25 U/s | 1500 | S5 |
| Foundry | B | cube | Steel 20, Ceramic 12, Tungsten ingot 40, Isotope 1 | refines every raw, 1 to 1; draws 8 U/s | 2000 | S5 |
| Folding Core | S | cube | Titanium ingot 40, Alloy 16, Copper ingot 120, Iron ingot 100, Gold 10, Lattice 2 | a fold to a neighbouring sector along a lane (plan 41); burns 1 Quintessence a fold | 5000 | S5 |

## Grid and shape

- **Grid**: `both` a ship or base, `S` ship only, `B` base only, `B, at a planet` a base that must sit on a planet's surface.
- **Shape**: `any` fits anywhere (armor), `flat` lies on the foundation, `cube` stands upright, `slope` angles for thrusters.

## Thrusters and thrust (plan 36, Reach)

A ship's reach class is its best welded thruster that has fuel or Power:
- `none` < Flight engine (`thruster`, thrust 1) < Flight engine Mk2 (`flightThruster`, thrust 1) < Launch thrusters (`launchThruster`, thrust 1.5) or the Ion thruster (thrust 0.5) < Launch thrusters Mk2 (`thrusterMk3`, thrust 2).

Each fuel thruster burns its own fuel, so a ship holding both feeds each thruster its own; a dry one names its fuel (`NO PROPELLANT`):
- Flight engine, Flight engine Mk2: 1 Carbon per 60 s at full thrust.
- Launch thrusters: 1 Propellant per 60 s at full thrust.
- Launch thrusters Mk2: 1 Propellant per 40 s at full thrust (more efficient).
- The Warp core: 1 Quintessence per jump.
- `ion thruster`: Power only, no fuel.

## Capacity and Power

- **Cargo**: Cockpit holds 10 U, each Cargo block holds 10 U.
- **Storage**: Base starts with 20 U, each Storage block adds 50 U.
- **Power**: Solar panels make Power from the star; Generators burn Carbon; Batteries store 50 U; Large batteries store 500 U; Reactors burn Lithium ingot.

## The scripted climb (plan 36)

The progression path builds in this order:
1. **S1 Landfall**: Kit (Cockpit), Generator, Furnace, Flight engine, Alembic, Computer Mk.2
2. **S2 The planet**: Flight engine Mk2 (cross faces for Aluminum/Zinc/Lead), Launch thrusters (orbit and the moon, on Propellant), Computer Mk.3
3. **S3 Orbit**: the moon's Tungsten/Titanium/Silver, Fabricator, Computer Mk.4
4. **S4 The system**: Launch thrusters Mk2 (leaves the well), Condenser, Computer Mk.5
5. **S5 The galaxy**: Reactor, Foundry, Warp core

The climb must reach the first warp between 2 and 3 hours of sim time on all six seeds (plan 36).

## Wheels and thrusters (amended 2026-11-08)

Superseded by [61-vehicle-mass.md](61-vehicle-mass.md) (2026-11-10): mass is in kilograms per block and cargo item, the Wheels carry 350 kg each, the penalty hits acceleration and top speed with floors, the Wheel drag goes, and thrust over mass uses the one mass.

Proposed numbers, in `sim/world.ts` (`driveFactor`, `thrusterBoost`):

- **Load on Wheels.** A ship's load is its welded mass plus its cargo units / 10. Each Wheel carries 3. Every unit over what the Wheels carry takes 5% off the surface top speed, down to 50%. The starter rover (6 pieces, 20 units) carries 8 of its 12.
- **Wheel drag.** Each Wheel past four takes 2% off the surface top speed, down to 80%.
- **Thrusters.** Each thruster past the first adds 5% to acceleration, in space and flying on a surface.
- A ship flying on its thrusters ignores both Wheel rules. Fast driving (Shift) is 150% of the top speed (`FAST_CAP`, was 125%).
- The Furnace and the Generator are base-only for now (grid B, was both).
- A ship's size is set by its Cockpit's tier: width × length × height in cells, length along the nose (+x). Mk.1 3×4×2, Mk.2 5×5×2, Mk.3 5×6×3, Mk.4 7×9×3, Mk.5 9×12×3 (`COCKPIT_SIZES`). A placement that would grow the ship's bounds past it on any axis is refused (`COCKPIT MK.2: 5x5x2 MAX`); a ship already larger on an axis keeps that size. Each Cockpit Mk.N costs what the Computer Mk.N does and keeps Mk.1's hold and battery; a Cockpit of another tier swaps in like a Computer (plan 50).
- The ship grid is 13 cells a side and 3 layers (`SHIP_CELLS`, 2026-11-15), room for a Cockpit Mk.5's 9×12×3: the Cockpit's tier, not the grid, sets how big a ship grows. The size rule refuses only a placement; deleting is never refused, and a ship already larger than its Cockpit allows keeps its size. A stored world (state v25) moves every ship's and wreck's pieces 4 cells in x and y on load so each stays centred and looks as it did (`migrateShipGrids`, v26). The close view in space still frames 5 cells.
- The starter rover is four Wheels with the Cockpit between the front two and a Cargo between the back two, nose along +x, the Cockpit in the centre cell of the 5×5 ship grid (`SHIP_CELLS` 5, was 6).

Renamed 2026-11-22 (plan 71, the Introduction addendum): The block table's rows carry the names the game now shows, Antigravity field (was Flight engine), Flight engine (was Flight engine Mk2) and Crucible (was Kit), because `npm run check` reads them. The text above keeps the names as written.

Renamed 2026-11-22 (plan 71, the Introduction addendum): the rows naming the Warp core carry the name the game now shows, Folding Core, and "a fold" where they said "a jump", because `npm run check` reads them. The text above keeps the names as written.
