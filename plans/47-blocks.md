# Blocks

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
| Cockpit | S | cube | Stone 4, Glass 2 | the Kit (plan 46); holds 10; a 10 U battery | 0 | S1 |
| Computer | B | cube | Stone 2, Glass 1 | the base core (plan 50) | 0 | S1 |
| Cargo | S | cube | Resin 2 | holds 10 | 0 | S1 |
| Wheels | S | flat | Resin 1 | drives on a surface; no flight | 0 | S1 |
| Storage | B | cube | Stone 2, Resin 2 | holds 50 | 0 | S1 |
| Thruster | S | slope | Resin 2, Copper ingot 1, Ceramic 1 | thrust 1; flies its face, not over a range | 150 | S1 |
| Furnace | B | cube | Stone 3, Ceramic 2 | refines every raw, 2 to 1; draws 1 U/s | 0 | S1 |
| Generator | B | cube | Stone 2, Glass 2, Ceramic 1 | burns 1 Coal per 60 s, or 1 Carbon per 120 s, at full draw; makes 4 U/s | 0 | S1 |
| Computer Mk.2 | B | cube | Stone 6, Copper ingot 20, Iron ingot 20, Glass 4 | the base core at Mk.2: runs stage 2 machines; draws 2 U/s | 400 | S1 |
| Sensor | both | cube | Glass 2, Copper ingot 2, Iron ingot 1 | the crew sees past the surface: the orbit, system and galaxy views | 200 | S2 |
| Alembic | B | cube | Stone 4, Glass 6, Copper ingot 4 | Vitriol, Gold and the composites (Alchemy); draws 2 U/s | 300 | S2 |
| Solar panel | both | flat | Aluminum ingot 1, Glass 2 | Power from the star; makes 1 U/s | 300 | S2 |
| Battery | both | cube | Aluminum ingot 1, Zinc ingot 1, Copper ingot 1 | stores 50 U; rate 5 U/s | 300 | S2 |
| Flight thruster | S | slope | Iron ingot 2, Copper ingot 1, Ceramic 1 | thrust 1; flies over ranges and across a face's edge | 300 | S2 |
| Launch thruster | S | slope | Aluminum ingot 2, Iron ingot 1, Ceramic 1 | thrust 1.5; lifts off to the planet's space and descends to any face | 600 | S2 |
| Computer Mk.3 | B | cube | Lead ingot 10, Aluminum ingot 6, Zinc ingot 40, Iron ingot 40 | the base core at Mk.3: runs stage 3 machines; draws 5 U/s | 1000 | S2 |
| Orbital thruster | S | slope | Aluminum ingot 2, Zinc ingot 2, Iron ingot 1, Gold 2 | thrust 1.5; flies the planet's space: its moons and orbital bases | 600 | S3 |
| Ion thruster | S | slope | Aluminum ingot 2, Copper ingot 1, Glass 1 | thrust 0.5 on Power, inside the planet's space; draws 2 U/s | 600 | S3 |
| Fabricator | B | cube | Tungsten ingot 30, Silver ingot 10, Gold 10, Glass 6 | every Alembic recipe, and Titanium ingot; draws 4 U/s | 1200 | S3 |
| Extractor | B, at a planet | flat | Stone 4, Ceramic 2 | spills its planet's primary ore; Copper ore on the home planet | 500 | S3 |
| Drill | S | cube | Aluminum ingot 1, Carbide 1 | hand mining half again as fast per Drill, two at most; draws 1 U/s | 500 | S3 |
| Computer Mk.4 | B | cube | Titanium ingot 16, Silver ingot 12, Carbide 12, Zinc ingot 40 | the base core at Mk.4: runs stage 4 machines; draws 8 U/s | 2000 | S3 |
| Thruster Mk3 | S | slope | Titanium ingot 2, Carbide 1, Ceramic 1 | thrust 2; leaves the well for the system | 1200 | S4 |
| Heavy armor | both | any | Steel 1 | hull, three times the mass | 600 | S4 |
| Refinery | B | cube | Steel 12, Copper ingot 40, Tungsten ingot 40, Glass 6 | refines every raw, 3 to 2; draws 4 U/s | 1500 | S4 |
| Heat Shield | S | cube | Ceramic 2, Aluminum ingot 1 | the ship ignores heat (plan 40) | 800 | S4 |
| Titanium armor | both | any | Titanium ingot 1 | hull, 20 hit points; ignores burn | 1000 | S4 |
| Computer Mk.5 | B | cube | Steel 20, Lithium ingot 40, Isotope 1 | the base core at Mk.5: runs stage 5 machines; draws 10 U/s | 4000 | S4 |
| Reactor | B | cube | Titanium ingot 30, Carbide 12, Lithium ingot 20 | burns 1 Lithium ingot per 600 s at full draw; makes 20 U/s | 2500 | S5 |
| Large battery | B | cube | Alloy 2, Plastic 1, Lithium ingot 2 | stores 500 U; rate 25 U/s | 1500 | S5 |
| Foundry | B | cube | Steel 20, Ceramic 12, Tungsten ingot 40 | refines every raw, 1 to 1; draws 8 U/s | 2000 | S5 |
| Warp drive | S | cube | Titanium ingot 40, Alloy 16, Copper ingot 120, Iron ingot 100, Isotope 1 | a jump to a neighbouring sector along a lane (plan 41) | 5000 | S5 |

## Grid and shape

- **Grid**: `both` a ship or base, `S` ship only, `B` base only, `B, at a planet` a base that must sit on a planet's surface.
- **Shape**: `any` fits anywhere (armor), `flat` lies on the foundation, `cube` stands upright, `slope` angles for thrusters.

## Thrusters and thrust (plan 36, Reach)

A ship's reach class is its best welded thruster that has fuel or Power:
- `none` < `thruster` (T1, thrust 1) < `flightThruster` (thrust 1) < `launchThruster` (thrust 1.5) < `orbitalThruster`/`ion` (thrust 0.5–1.5) < `thrusterMk3` (thrust 2).

Fuel thrusters burn Carbon at different rates:
- `thruster`, `flightThruster`, `launchThruster`, `orbitalThruster`: 1 Carbon per 60 s at full thrust.
- `thrusterMk3`: 1 Carbon per 40 s at full thrust (more efficient).
- `ion thruster`: Power only, no fuel.

## Capacity and Power

- **Cargo**: Cockpit holds 10 U, each Cargo block holds 10 U.
- **Storage**: Base starts with 20 U, each Storage block adds 50 U.
- **Power**: Solar panels make Power from the star; Generators burn Carbon; Batteries store 50 U; Large batteries store 500 U; Reactors burn Lithium ingot.

## The scripted climb (plan 36)

The progression path builds in this order:
1. **S1 Landfall**: Kit (Cockpit), Generator, Furnace, Thruster, Alembic, Computer Mk.2
2. **S2 The planet**: Flight thruster (cross faces for Aluminum/Zinc/Lead), Launch thruster, Computer Mk.3
3. **S3 Orbit**: Orbital thruster (moon for Tungsten/Titanium/Silver), Fabricator, Computer Mk.4
4. **S4 The system**: Thruster Mk3 (leaves the well), Computer Mk.5
5. **S5 The galaxy**: Reactor, Foundry, Warp drive

The climb must reach the first warp between 2 and 3 hours of sim time on all six seeds (plan 36).

## Wheels and thrusters (amended 2026-11-08)

Proposed numbers, in `sim/world.ts` (`driveFactor`, `thrusterBoost`):

- **Load on Wheels.** A ship's load is its welded mass plus its cargo units / 10. Each Wheel carries 3. Every unit over what the Wheels carry takes 5% off the surface top speed, down to 50%. The starter rover (6 pieces, 20 units) carries 8 of its 12.
- **Wheel drag.** Each Wheel past four takes 2% off the surface top speed, down to 80%.
- **Thrusters.** Each thruster past the first adds 5% to acceleration, in space and flying on a surface.
- A ship flying on its thrusters ignores both Wheel rules. Fast driving (Shift) is 150% of the top speed (`FAST_CAP`, was 125%).
- The Furnace and the Generator are base-only for now (grid B, was both).
- The starter rover is four Wheels with the Cockpit between the front two and a Cargo between the back two, nose along +x, the Cockpit in the centre cell of the 5×5 ship grid (`SHIP_CELLS` 5, was 6).
