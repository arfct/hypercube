# Blocks

Amended 2026-11-08: the "what unlocks it" column (`needs`) is replaced by a Data price per block, learned per crew ([56-research.md](56-research.md)); the catalog change lands with that plan's code.

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) moves to five stages (S1–S5), replaces Compound with Stone, merges Rock into Stone, adds new thrusters (flightThruster, launchThruster, orbitalThruster, thrusterMk3), renames the Chemistry Lab to Alembic and adds a Fabricator, changes block costs to use Stone/Resin instead of Aluminum ingot for early blocks. The tables here change with the code.

The catalog of every buildable piece: hull, core, capacity, Power, thrusters and machines. Every table here is mirrored in `game/sim/catalog.ts`; change both together.

Blocks carry no symbol (the alchemical set is for items only). A block's name is what the player sees; its id is the code key.

## Settled

- Blocks are grouped by stage (plan 36): S1 (Landfall), S2 (The planet), S3 (Orbit), S4 (The system), S5 (The galaxy).
- Early blocks cost Stone and Resin instead of Aluminum ingot, so the landing face alone pays for them.
- Thrusters have thrust values and fuel burn rates (plan 36, Reach).
- Computer tiers unlock higher-stage blocks: Mk.1 (S1), Mk.2 (S2), Mk.3 (S3), Mk.4 (S4), Mk.5 (S5).

## The catalog

| Block | Grid | Shape | Cost | Does | Needs | Stage |
|---|---|---|---|---|---|---|
| Light armor | both | any | Stone 1 | hull | — | S1 |
| Pad | B | flat | Stone 2 | a ship sets down on it (plan 44) | — | S1 |
| Cockpit | S | cube | Stone 4, Glass 2 | the Kit (plan 46); holds 10; a 10 U battery | — | S1 |
| Computer | B | cube | Stone 2, Glass 1 | the base core (plan 50) | — | S1 |
| Cargo | S | cube | Resin 2 | holds 10 | — | S1 |
| Wheels | S | flat | Resin 1 | drives on a surface; no flight | — | S1 |
| Storage | B | cube | Stone 2, Resin 2 | holds 50 | — | S1 |
| Thruster | S | slope | Resin 2, Copper ingot 1, Ceramic 1 | thrust 1; flies its face, not over a range | — | S1 |
| Furnace | B | cube | Stone 3, Ceramic 2 | refines every raw, 2 to 1; draws 1 U/s | — | S1 |
| Generator | B | cube | Stone 2, Glass 2, Ceramic 1 | burns 1 Carbon per 30 s at full draw; makes 4 U/s | — | S1 |
| Extractor | B, at a planet | flat | Stone 4, Ceramic 2 | spills its planet's primary ore; Copper ore on the home planet | furnace | S1 |
| Alembic | B | cube | Stone 4, Glass 6, Copper ingot 4 | Vitriol, Gold and the composites (Alchemy); draws 2 U/s | furnace | S1 |
| Computer Mk.2 | B | cube | Stone 6, Copper ingot 20, Iron ingot 20, Glass 4 | the base core at Mk.2: stage 2 blocks; draws 2 U/s | furnace | S1 |
| Solar panel | both | flat | Aluminum ingot 1, Glass 2 | Power from the star; makes 1 U/s | — | S2 |
| Battery | both | cube | Aluminum ingot 1, Zinc ingot 1, Copper ingot 1 | stores 50 U; rate 5 U/s | furnace | S2 |
| Flight thruster | S | slope | Iron ingot 2, Copper ingot 1, Ceramic 1 | thrust 1; flies over ranges and across a face's edge | thruster | S2 |
| Launch thruster | S | slope | Aluminum ingot 2, Iron ingot 1, Ceramic 1 | thrust 1.5; lifts off to the planet's space and descends to any face | flightThruster | S2 |
| Computer Mk.3 | B | cube | Gold 10, Aluminum ingot 6, Zinc ingot 40, Iron ingot 40 | the base core at Mk.3: stage 3 blocks; draws 5 U/s | alembic | S2 |
| Orbital thruster | S | slope | Aluminum ingot 2, Zinc ingot 2, Iron ingot 1 | thrust 1.5; flies the planet's space: its moons and orbital bases | launchThruster | S3 |
| Ion thruster | S | slope | Aluminum ingot 2, Copper ingot 1, Glass 1 | thrust 0.5 on Power, inside the planet's space; draws 2 U/s | battery | S3 |
| Fabricator | B | cube | Tungsten ingot 30, Silver ingot 10, Gold 10, Glass 6 | every Alembic recipe, and Titanium ingot; draws 4 U/s | alembic | S3 |
| Drill | S | cube | Aluminum ingot 1, Carbide 1 | hand mining half again as fast per Drill, two at most; draws 1 U/s | alembic | S3 |
| Computer Mk.4 | B | cube | Titanium ingot 16, Silver ingot 12, Carbide 12, Zinc ingot 40 | the base core at Mk.4: stage 4 blocks; draws 8 U/s | fabricator | S3 |
| Thruster Mk3 | S | slope | Titanium ingot 2, Carbide 1, Ceramic 1 | thrust 2; leaves the well for the system | orbitalThruster | S4 |
| Heavy armor | both | any | Steel 1 | hull, three times the mass | alembic | S4 |
| Refinery | B | cube | Steel 12, Copper ingot 40, Tungsten ingot 40, Glass 6 | refines every raw, 3 to 2; draws 4 U/s | fabricator | S4 |
| Heat Shield | S | cube | Ceramic 2, Aluminum ingot 1 | the ship ignores heat (plan 40) | furnace | S4 |
| Titanium armor | both | any | Titanium ingot 1 | hull, 20 hit points; ignores burn | fabricator | S4 |
| Computer Mk.5 | B | cube | Steel 20, Lithium ingot 40, Isotope 1 | the base core at Mk.5: stage 5 blocks; draws 10 U/s | computer4 | S4 |
| Reactor | B | cube | Titanium ingot 30, Carbide 12, Lithium ingot 20 | burns 1 Lithium ingot per 600 s at full draw; makes 20 U/s | computer4 | S5 |
| Large battery | B | cube | Alloy 2, Plastic 1, Lithium ingot 2 | stores 500 U; rate 25 U/s | computer4 | S5 |
| Foundry | B | cube | Steel 20, Ceramic 12, Tungsten ingot 160, Isotope 1 | refines every raw, 1 to 1; draws 8 U/s | reactor | S5 |
| Warp drive | S | cube | Titanium ingot 40, Alloy 16, Copper ingot 120, Iron ingot 100, Isotope 2 | a jump to a neighbouring sector along a lane (plan 41) | foundry | S5 |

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
