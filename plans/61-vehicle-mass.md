# Vehicle mass, speed and encumbrance

Written 2026-11-10, from a request after the plan 60 playtest. Amends plan 47 (Thrust and mass; Wheels and thrusters) and the surface speeds of plan 16.

## Settled

1. **The vehicle is half again as fast.** The base surface speeds are 150% of what they were: driving on the flats, the road and flying on a surface. Space speeds do not change.
2. **A vehicle has a mass in kilograms**, from the blocks welded on it and the cargo it carries, with values taken from each block's volume, materials and density.
3. **A small block of the vehicle is a 1 m cube.** On a surface one piece is drawn a third of a surface cell (`SURFACE_SHIP_STEP`), so a surface cell is 3 m and 256 sim units are 3 m.
4. **Mass slows the vehicle, mildly.** More Wheels reduce the penalty.
5. **Thrusters and flight take mass differently from Wheels.**
6. **The top readout shows the speed.**

## Proposed

### 1. Block masses

Each block is a 1 m cube (1 m³) built mostly as a shell or a frame round air; the mass is the material's volume times its density, rounded. Frames (unwelded pieces) still weigh nothing. Only blocks a ship can carry (grid S or both) are listed; base-only blocks never ride a vehicle.

| Block | Construction | Material, density | Mass |
|---|---|---|---|
| Light armor | 4 mm plate on six 1 m² faces (0.024 m³) and stiffeners | steel, 7,850 kg/m³ | 200 kg |
| Heavy armor | 12 mm plate shell (0.072 m³) and stiffeners: three times Light | steel, 7,850 kg/m³ | 600 kg |
| Titanium armor | 8 mm plate shell (0.048 m³) | titanium, 4,510 kg/m³ | 230 kg |
| Cockpit | 3 mm frame on three faces (70 kg), 8 mm canopy on three (60 kg, glass 2,500), seat and controls (40), the Crucible (50), the 10 U battery (30), the pilot (80) | mostly air | 330 kg |
| Cockpit Mk.2 | as the Cockpit | mostly air | 330 kg |
| Cockpit Mk.3 | as the Cockpit | mostly air | 330 kg |
| Cockpit Mk.4 | as the Cockpit | mostly air | 330 kg |
| Cockpit Mk.5 | as the Cockpit | mostly air | 330 kg |
| Cargo (empty) | 6 mm shell (0.036 m³) at 1,800 kg/m³ (65 kg) and a frame (35) | resin fibre composite | 100 kg |
| Wheels | tyre (25), rim (15), hub motor (50), suspension arm (30) | rubber, aluminium, copper, steel | 120 kg |
| Antigravity field | chamber and nozzle (60), tank and lines (50), mount (50) | copper, ceramic, resin | 160 kg |
| Flight engine | the same in iron | iron, 7,870 kg/m³ | 200 kg |
| Launch thrusters | a larger chamber, Propellant tank | aluminium, iron, ceramic | 300 kg |
| Launch thrusters Mk2 | the same in titanium and carbide | titanium, carbide | 260 kg |
| Ion thruster | grid, coils, Power conditioning | aluminium, copper, glass | 150 kg |
| Material sensor | mast, stone housing, pick-up | stone | 80 kg |
| Solar panel | one 1 m² panel: 3.2 mm glass (8 kg), cells and an aluminium frame (17) | glass, aluminium | 25 kg |
| Battery | 0.2 m³ of cells at 2,200 kg/m³ (440 kg) and a case | zinc, copper, aluminium | 450 kg |
| Drill | drill head, gearbox, motor | carbide, aluminium | 350 kg |
| Heat Shield | 20 mm tile shell (0.12 m³) at 1,900 kg/m³ (228 kg) and a frame | ceramic | 250 kg |
| Folding Core | a dense coil and its housing | titanium, alloy, copper, iron, gold | 2,000 kg |

Armour comes in every shape, so its mass scales with the shell's area against the cube's: cube 1, inner corner 0.9, slope 0.75 (two faces, the 1.41 m² diagonal and two half faces: 4.4 of 6 m²), corner 0.4, flat 0.2. Other blocks have one shape and one mass.

The starter rover (Cockpit, Cargo, four Wheels) is **910 kg**; with one Flight engine, the first rover that flies, **1,070 kg**. Plan 47's FIG. 03 hull (29 armour cubes, 6 armour slopes, the Cockpit, a Cargo and two Flight engines) is 7,450 kg.

### 2. Cargo masses

Plan 47 counts cargo in units, every item alike, 10 to a Cockpit or a Cargo block. A unit is taken as a **20 litre tote** (0.02 m³): ten of them, 0.2 m³, sit in a 1 m block with its frame, access and the rest of its volume. A unit's mass is 0.02 m³ times the item's bulk density: loose ore piles at about 0.5 to 0.6 of the solid mineral; ingots stack at 0.8 of the metal; liquids fill a jug to 0.9.

| Item | Taken as | Bulk density | kg per unit |
|---|---|---|---|
| Stone | crushed rock | 1,600 kg/m³ | 32 |
| Clay | moist clay | 1,800 | 36 |
| Quartz | crushed quartz (2,650 solid) | 1,600 | 32 |
| Coal | lump coal | 800 | 16 |
| Resin | resin lumps (1,080 solid) | 650 | 13 |
| Aluminum ore | bauxite | 1,300 | 26 |
| Copper ore | chalcopyrite (4,200 solid) | 2,200 | 44 |
| Iron ore | hematite (5,200 solid) | 2,600 | 52 |
| Lead ore | galena (7,500 solid) | 3,800 | 76 |
| Zinc ore | sphalerite (4,000 solid) | 2,100 | 42 |
| Silver ore | silver-bearing rock | 2,000 | 40 |
| Tungsten ore | wolframite (7,300 solid) | 3,600 | 72 |
| Titanium ore | ilmenite (4,700 solid) | 2,400 | 48 |
| Lithium ore | spodumene (3,150 solid) | 1,600 | 32 |
| Regolith | loose regolith | 1,500 | 30 |
| Scrap | shredded mixed metal | 1,200 | 24 |
| Argon | a 20 L composite cylinder (12 kg) at 200 bar (330 kg/m³) | | 19 |
| Methane | the cylinder at 200 bar (150 kg/m³) | | 15 |
| Hydrogen | the cylinder at 200 bar (15 kg/m³) | | 12 |
| Aluminum ingot | 2,700 x 0.8 | 2,160 | 43 |
| Ceramic | tiles, 2,400 x 0.7 | 1,680 | 34 |
| Glass | sheet, 2,500 x 0.8 | 2,000 | 40 |
| Carbon | coke briquettes | 500 | 10 |
| Zinc ingot | 7,140 x 0.8 | 5,710 | 114 |
| Copper ingot | 8,960 x 0.8 | 7,170 | 143 |
| Tungsten ingot | 19,300 x 0.8 | 15,440 | 309 |
| Iron ingot | 7,870 x 0.8 | 6,300 | 126 |
| Titanium ingot | 4,510 x 0.8 | 3,610 | 72 |
| Lithium ingot | 534 x 0.8 | 430 | 9 |
| Lead ingot | 11,340 x 0.8 | 9,070 | 181 |
| Silver ingot | 10,490 x 0.8 | 8,390 | 168 |
| Vitriol | acid, 1,840 x 0.9 in a jug | 1,660 | 34 |
| Gold | 19,300 x 0.8 | 15,440 | 309 |
| Steel | 7,850 x 0.8 | 6,280 | 126 |
| Alloy | aluminium bronze, 2,800 x 0.8 | 2,240 | 45 |
| Carbide | tungsten carbide, 15,600 x 0.8 | 12,480 | 250 |
| Plastic | pellets | 600 | 12 |
| Propellant | a fuel at 1,000 x 0.9 in a 2 kg can | | 20 |
| Quintessence | the fifth element has no weight (the classical aether is neither heavy nor light); its 1 kg vial | | 1 |
| Isotope | a lead-shielded flask | | 60 |
| Lattice | a folded frame | | 15 |
| Culture | a 20 L vat, mostly water | | 20 |
| Record | a slate | | 1 |

An item not in the table weighs 30 kg a unit. The starter rover full of Stone carries 640 kg (1,550 kg in all); of Iron ore, 1,040 kg (1,950 kg); of Copper ingot, 2,860 kg (3,770 kg).

### 3. One mass

`shipMass(ship)` in `sim/mass.ts` is the welded pieces' mass plus the cargo's, in kilograms. Driving, flying on a surface and acceleration in space all read it. Plan 47's count (each piece 1, Heavy armor 3, cargo not counted) goes.

### 4. Driving on Wheels

- **Speeds.** `CAP_FLATS` 12 to 18 units a tick, `CAP_ROAD` 16 to 24, `CAP_FLIGHT` 16 to 24. At 3 m a cell, 18 units a tick is 10.5 m/s, **38 km/h**; Shift (`FAST_CAP`, 150%) 57 km/h; flight 51 km/h, 76 km/h fast. The acceleration (`DRIVE_ACCEL`, 0.25 units a tick a tick, 7.3 m/s²) and the brake keep their values, so the unladen rover reaches its top speed in 1.4 s (was 1 s).
- **Load.** Each welded Wheel carries 350 kg (`WHEEL_LOAD_KG`). The encumbrance `e` is the ship's mass over what its Wheels carry. At or under 1 nothing changes; the unladen starter rover is at 0.65.
- **What it hits.** Over 1, both terms, mildly, each with a floor:
  - acceleration times `1 / e`, never below **50%**: pushing a heavier vehicle with the same motors is F = ma, and a slow start is the cheapest penalty to play with;
  - top speed times `1 / sqrt(e)`, never below **80%** of unladen: the motors' power over the rolling resistance would scale it by `1 / e`; the square root and the floor keep a full hold from feeling like a punishment.
- **More Wheels.** Each Wheel adds 350 kg of carry and weighs 120 kg, so every Wheel lowers `e`. Plan 47's Wheel drag (2% off past four) goes: Wheels only help.
- **Thrusters on a wheeled vehicle** are dead weight while driving: their mass counts, they do not carry.

| Starter rover, 4 Wheels | Mass | e | Top speed | Acceleration |
|---|---|---|---|---|
| empty | 910 kg | 0.65 | 100% (38 km/h) | 100% |
| 20 Stone | 1,550 kg | 1.11 | 95% (36 km/h) | 90% |
| 20 Iron ore | 1,950 kg | 1.39 | 85% (32 km/h) | 72% |
| 20 Copper ingot | 3,770 kg | 2.69 | 80% floor (30 km/h) | 50% floor |
| 20 Iron ore, 6 Wheels | 2,190 kg | 1.04 | 98% | 96% |
| 20 Iron ore, 8 Wheels | 2,430 kg | 0.87 | 100% | 100% |

### 5. Thrusters and flight

A thruster lifts; it does not roll. Mass therefore costs a flying vehicle acceleration only, never top speed, and how much depends on thrust, not on Wheels.

- **Flying on a surface** (mode Fly): acceleration is `DRIVE_ACCEL` times the thrust over mass against the first rover that flies (thrust 1 over 1,070 kg), clamped to 50% to 100%, times plan 47's thruster boost (5% a thruster past the first). The top speed is the flight cap, unpenalised.
- **Driving with no Wheels** (thrusters only) is allowed at a heavy penalty: the drive cap times `NO_WHEELS_SPEED` (0.25) and the flying acceleration times `NO_WHEELS_ACCEL` (0.25), with the `grind` loop while it moves and `NO WHEELS` in the speed readout. With neither Wheels nor a thruster the vehicle does not move. Thrust here is the welded thrusters' (`thrust` in the catalog), so a fuel tank running low mid-flight changes nothing.
- **In space** plan 47's rule stands with the one mass: `MAIN_ENGINE_ACCEL` times usable thrust over mass against the FIG. 03 hull's (2 over 7,450 kg), clamped to 0.5 to 1.5, times the boost. The rover-sized ships of the first stages stay at the top of the clamp (the first flying rover is at 3.5 times the reference; 1.8 even with 20 Iron ore), so the climb's space legs do not change; cargo now counts against big hulls.

| First flying rover (1,070 kg, thrust 1) | Mass | Surface flight acceleration |
|---|---|---|
| empty | 1,070 kg | 100% |
| 20 Carbon | 1,270 kg | 84% |
| 20 Stone | 1,710 kg | 63% |
| 20 Iron ore | 2,110 kg | 51% |

### 6. The readout

The top right block (your ship) gains a line under where it is, on a surface only: `38 KM/H 1.6 T`, without a label so it fits a phone's column (390 px clips `SPEED: 38 KM/H 1.6 T` after the speed), the speed in km/h at 1 m a block (3 m a cell) and the mass in tonnes, so the cause of a slow vehicle is on screen. km/h because the vehicle is a car; the tonne beside it because mass is the new rule. In space the line is left out (space units have no metre scale yet). The block keeps its five-line cap; the speed line ranks after where and before the order lines.

### 7. Saved worlds

Mass is derived from the pieces and the cargo every tick, so nothing is stored and there is no state bump.

## Open

1. The masses are estimates; the playthrough decides whether 350 kg a Wheel and the 80% and 50% floors feel right. **Left for a playthrough by a person; nothing to build** (2026-11-10, plan 64).
2. Whether flying should also refuse past some mass (a ship too heavy to lift). Not proposed: the clamp keeps every ship flying. **Not in v1** (2026-11-10, plan 64).
3. Space speeds and the system scale have no metres yet; a metre scale there would let the readout show in space too. **Not in v1** (2026-11-10, plan 64).
4. **The climb gets shorter.** The scripted climb (`npm run climb`) reaches warp 6 to 22 minutes sooner: ci 2h00m (main 2h06m), b 1h44m (1h50m), d 2h02m (2h24m), climb 2h05m (2h11m), a 1h51m (2h05m), c 1h50m (2h02m). Seeds a, b and c fall under plan 36's two-hour floor (b was already under it on main); the two seeds CI runs (ci, climb) pass, ci by 15 s (CI did not run the climb when this was written; since plan 64 it does, as its own job, and plan 36 has the six seeds' current times, 1h44m to 2h20m). Keeping flight at 16 (driving alone faster) gives ci 2h03m and a 2h00m. Settled: the speeds stay and plan 36's floor drops to 1.5 hours (`--min=1.5`, bound 1.5 to 3 hours). Measured on main with plans 61 to 63: ci 2h00m15s, b 1h44m11s, d 2h01m52s, climb 2h05m07s, a 1h51m18s, c 1h50m16s; the nearest seed (b) is 14 minutes above the floor.

## Built

2026-11-10, branch `vehicle-mass`: Proposed 1 to 7 as written.

- `sim/mass.ts` holds the tables and the rules (`shipMass`, `encumbrance`, the factors, `FIRST_FLYER_KG`, `METRES_PER_CELL`); `sim/world.ts` reads them in `surfaceMotion` (the factors on the surface cap and on `DRIVE_ACCEL`, computed once per step) and `shipAccel`. `HEAVY_MASS` and plan 47's `WHEEL_CARRY`, `LOAD_SLOW` and Wheel drag are gone; `driveFactor` is the top-speed factor of `surfaceMotion`.
- The readout is `38 KM/H 0.9 T` under the ship's first line, on a surface; the speed is the predicted ship's `speed`.

## Depends on

- Plan 47 (the catalog, thrust and mass), plan 16 (Bolo's units), plan 59 (the vehicle's drawn size), plan 24 (the telemetry).

## Exit test

- `npm test` with `scripts/mass-path.mjs`: the starter rover's mass and its full-cargo masses; unladen against laden top speed and acceleration in the sim's own tick; more Wheels lowering the penalty; the 80% and 50% floors; a hovering and a flying vehicle keeping its top speed while a wheeled one loses it; space acceleration from the one mass; this plan's block table equal to `sim/mass.ts`.
- `progression-path` still reaches warp on every seed (`npm run climb`).
- Screenshots of the speed line while driving at 1280 x 800 and 390 x 844.

Renamed 2026-11-22 (plan 71, the Introduction addendum): The mass table's rows carry the names the game now shows, Antigravity field (was Flight engine), Flight engine (was Flight engine Mk2) and Crucible (was Kit), because `npm run check` reads them. The text above keeps the names as written.

Renamed 2026-11-22 (plan 71, the Introduction addendum): the rows naming the Warp core carry the name the game now shows, Folding Core, and "a fold" where they said "a jump", because `npm run check` reads them. The text above keeps the names as written.
