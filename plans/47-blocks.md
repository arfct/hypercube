# Blocks

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) restates every cost in five stages (Compound and Resin for stage 1) and adds four thruster blocks. The catalog here changes with the code.

The catalog of blocks a crew welds on ships and bases: what each costs, which grid takes it, what it does, the Power it makes or draws, and the block that unlocks it. Materials are [46-materials.md](46-materials.md), Power [48-power.md](48-power.md), the rungs [36-tech-tree.md](36-tech-tree.md). Every table here is mirrored in `game/sim/catalog.ts`; change both together.

## Settled

- Each functional block is drawn as a simple model of a few boxes in its cell (`game/client/render/blockmodels.js`): the Cockpit a cab with a canopy, the Computer a sphere between two plates with a screen on top, Cargo two crates, Storage four bins, the Solar panel a panel on a post, the Furnace a body and chimney, a Battery a cell with terminals, the Generator a base and drum, the Chemistry Lab a bench with two flasks, the Drill a housing and bit, the Refinery a tank and two columns, the Reactor a stepped core, the Extractor a rig on a pad. Armor, the Thruster and the Pad keep their shapes. The picker shows the same models as thumbnails; there are no block symbols.

- A piece has a shape and a block. The shape is plan 21's (cube, slope, corner, inner, with a profile and an orientation) and decides how it is drawn; the block decides what it costs and what it does. Armor takes any shape; a functional block has one shape, listed below. One cell each, on either grid's scale, as plan 21 has it.
- Placing lays a frame for free; welding spends the block's cost from the base's pool, then the ship's cargo, so a ship keeps its cargo (plan 14); grinding a welded block returns its whole cost to the same place, cargo first. A shortfall refuses the weld naming the first missing material: `NEED 2 CERAMIC, HAVE 0`.
- A block is locked until its prerequisite has been welded once in the world (plan 35). The picker lists every block with its symbol; a locked one is greyed with `WELD A FURNACE FIRST`, an unaffordable one with its shortfall.
- A ship has exactly one Cockpit. It cannot be ground while it is the ship's only one.
- A ship with no Thruster cannot leave a pad or a surface: Go, Launch, Warp, Haul, Return, Scoop in space (the orders that fly it), the surface's fly mode and the stick in space are refused with `NO THRUSTER`. On a surface a ship with Wheels or a thruster drives, scoops a field and sends the figure; with neither the stick is refused `NO WHEELS`.
- A block's grid is checked at placement: `NOT ON A SHIP` for a base block on a ship, `ONLY ON A SHIP` for a ship block on a base, `NO EXTRACTOR HERE` for one off a planet. A flat block (Pad, Solar panel, Extractor, Wheels) sits on the foundation layer.
- v1 as built: an Extractor laid from the picker is a frame welded for its cost like any block; Build extractor in the action bar spends the same cost and welds at once. A refund that finds the cargo full and no pool stays in the cargo, over capacity, rather than being lost. A ship whose cargo the base cannot take in full on setting down keeps the rest.

## The catalog

Grid: S a ship, B a base, both. Power in U/s, plus for made, minus for drawn while working (plan 48).

| Block | Symbol | Grid | Shape | Cost | Power | Does | Needs | Rung |
|---|---|---|---|---|---|---|---|---|
| Light armor | | both | any | 1 Aluminum ingot | | hull | | R0 |
| Pad | | B | flat | 2 Aluminum ingot | | a ship sets down on it (plan 44) | | R0 |
| Cockpit | 🝦 | S | cube | 4 Aluminum ingot, 2 Glass | | the Kit (plan 46); holds 10; a 10 U battery | | R0 |
| Computer | | B | cube | 2 Aluminum ingot, 1 Glass | | the base core (plan 50) | | R0 |
| Cargo | 🝝 | S | cube | 2 Aluminum ingot | | holds 10 | | R0 |
| Wheels | | S | flat | 1 Aluminum ingot | | drives on a surface; no flight | | R0 |
| Storage | 🝜 | B | cube | 2 Aluminum ingot, 2 Ceramic | | holds 50 | | R0 |
| Thruster | 🝞 | S | slope | 2 Aluminum ingot, 1 Ceramic | | thrust 1; burns 1 Carbon per 60 s of full thrust | | R0 |
| Solar panel | 🜚 | both | flat | 1 Aluminum ingot, 2 Glass | +1 × light | Power from the star | | R0 |
| Furnace | 🝥 | both | cube | 3 Aluminum ingot, 2 Ceramic | −1 | refines every raw, 2 to 1 | | R0 |
| Battery | 🝓 | both | cube | 1 Aluminum ingot, 1 Zinc ingot, 1 Copper ingot | ±5 | stores 50 U | Furnace | R1 |
| Generator | 🜂 | both | cube | 2 Aluminum ingot, 1 Copper ingot, 1 Ceramic | +4 | burns 1 Carbon per 30 s at full draw | Furnace | R1 |
| Extractor | 🝤 | B, at a planet | flat | 4 Aluminum ingot, 2 Ceramic | | spills the planet's primary ore (plan 31) | Furnace | R1 |
| Chemistry Lab | 🝭 | B | cube | 6 Ceramic, 30 Tungsten ingot, 6 Glass, 30 Zinc ingot | −2 | makes composites | Furnace | R1 |
| Computer Mk.2 | | B | cube | 6 Aluminum ingot, 40 Copper ingot, 40 Zinc ingot | −2 | the base core at Mk.2: R2 blocks (plan 50) | Chemistry Lab | R1 |
| Heavy armor | | both | any | 1 Steel | | hull, three times the mass | Chemistry Lab | R2 |
| Drill | 🝋 | S | cube | 1 Aluminum ingot, 1 Carbide | −1 | hand mining half again as fast per Drill, two at most | Chemistry Lab | R2 |
| Refinery | 🝣 | B | cube | 12 Steel, 40 Copper ingot, 40 Tungsten ingot, 6 Glass | −4 | refines every raw, 3 to 2 | Chemistry Lab | R2 |
| Ion thruster | 🜁 | S | slope | 2 Aluminum ingot, 1 Copper ingot, 1 Glass | −2 | thrust 0.5 on Power, no fuel | Battery | R2 |
| Computer Mk.3 | | B | cube | 16 Steel, 30 Titanium ingot, 12 Carbide, 80 Iron ingot, 120 Copper ingot | −5 | the base core at Mk.3: R3 blocks (plan 50) | Refinery | R2 |
| Reactor | 🜏 | B | cube | 30 Titanium ingot, 12 Carbide, 20 Lithium ingot, 160 Zinc ingot | +20 | burns 1 Lithium ingot per 600 s at full draw | Refinery | R3 |
| Large battery | 🝓 | B | cube | 2 Alloy, 1 Plastic, 2 Lithium ingot | ±25 | stores 500 U | Refinery | R3 |
| Thruster Mk2 | 🝞 | S | slope | 2 Titanium ingot, 1 Carbide, 1 Ceramic | | thrust 2; burns 1 Carbon per 40 s of full thrust | Refinery | R3 |
| Computer Mk.4 | | B | cube | 20 Steel, 160 Zinc ingot, 160 Copper ingot, 1 Isotope | −10 | the base core at Mk.4: R4 and R5 blocks (plan 50) | Computer Mk.3 | R3 |
| Foundry | 🝧 | B | cube | 20 Steel, 12 Ceramic, 160 Tungsten ingot, 1 Isotope | −8 | refines every raw, 1 to 1 | Reactor | R4 |
| Warp drive | | S | cube | 40 Titanium ingot, 16 Alloy, 120 Copper ingot, 100 Iron ingot, 2 Isotope | | a jump to a neighbouring sector along a lane (plan 41) | Foundry | R4 |
| Heat Shield | 🜄 | S | cube | 2 Ceramic, 1 Aluminum ingot | | the ship ignores heat (plan 40) | Furnace | R1 |
| Titanium armor | | both | any | 1 Titanium ingot | | hull, 20 hit points; ignores burn | Furnace | R1 |

A block's rung sets the Core tier its grid needs before it is welded (plan 50): R0 and R1 a Computer of any tier, R2 a Computer Mk.2, R3 a Computer Mk.3, R4 and R5 a Computer Mk.4. A ship's own blocks take the tier of the base it is docked at, since v1 has no Cockpit tiers. The Computer Mk.4's Isotope is plan 49's exotic, bought from an NPC Depot's Exotic row (plan 33), so R4 is reached by trade.

The Chemistry Lab's cost is Astroneer's own recipe for it (Ceramic, Tungsten ingot, Glass), doubled where the block grid needs more. Every R0 block is made from the four universal ores, so a crew can climb to its first Furnace on any home planet with the Kit alone.

## Thrust and mass

Settled (formerly Open 1 and 3, built with the PR "Thrust against mass; fuel and ion thrusters; Thruster Mk2"):

- A ship's acceleration is its usable thrust over its mass, against the starter ship's: `MAIN_ENGINE_ACCEL × clamp((thrust / mass) / (starter thrust / starter mass), 0.5, 1.5)`. Mass counts each welded piece 1 and Heavy armor 3; frames weigh nothing. The starter (plan 22's FIG. 03 hull) is 39 pieces with two Thrusters, so thrust 2 over mass 39 is the reference and the starter flies as before.
- Two families. A fuel thruster (Thruster, Thruster Mk2) burns Carbon from the ship's cargo for each second of thrust in space, in proportion to the thrust asked; no Power. An Ion thruster draws 2 U/s from the ship's grid while it thrusts (a consumer like a machine, dark newest weld first when the grid is short, plan 48) and burns nothing; it gives less thrust, and it works only while the ship's solar panels, batteries or burners supply it. The Cockpit's own 10 U store charges and discharges at 1 U/s, too slow for one Ion thruster.
- Usable thrust is the fuel thrusters' while the ship holds fuel, plus the lit Ion thrusters'. A ship with none cannot fly: Go, Launch, Warp, Scoop, Haul and the stick are refused with the reason, `NO THRUSTER`, `NO FUEL`, `NO POWER` or `NO FUEL OR POWER`, and an autopilot order in flight ends with that reason in the log.
- The autopilot brakes at 55 percent of the same computed acceleration (plan 13, proposal 6), and the ETA uses it, so a heavy or ion-driven ship still arrives, later.
- Fuel is Carbon, which the Kit refines from Graphite on every surface. Surface and orbit moves burn none (plan 13): only thrust in space does. A ship keeps a reserve of 6 Carbon when it unloads (Haul, docking at the hub or a pad) and tops it up from the pool there. A new ship carries the 6; an old world's ships are given them on load (state v8).
- Thruster tiers (formerly Open 3) start here: the R0 Thruster, the R2 Ion thruster and the R3 Thruster Mk2 are blocks with thrust 1, 0.5 and 2. Tiers as reach (plan 12's T1 to T6) are still not gates; every level stays open.

## Capacity

| Grid | Holds |
|---|---|
| Ship | 10 per Cockpit, plus 10 per Cargo |
| Base | 20, plus 50 per Storage |

Capacity counts every item alike, raw, material and composite (plan 32, proposal 1). Past capacity, intake stops: mining refuses with `CARGO FULL`, an Extractor's spill stays loose, a machine whose output has no room waits. An inventory already over capacity, as an old world's can be, keeps what it holds.

## The starter ship

Amended 2026-11-03 (plan 22, The ground start): the starter is a rover, a Cockpit, one Cargo and two Wheels, so it holds 20 and cannot fly; the FIG. 03 hull below stays the reference ship for thrust over mass. There is no hub; the lines about it are history. Wheels (1 Aluminum ingot, flat, ship only) drive; a ship with Wheels or any thruster drives on a surface, and only usable thrust flies.


- Every new ship is plan 22's FIG. 03 hull with its cyan cube as the Cockpit, its peach slopes as Thrusters, one Cargo and Light armor for the rest, so it holds 20, as ships do now.
- The hub is a welded block with two Pads and capacity 500. It has no machines; a ship docked there refines the hub's Regolith with its Kit (plan 46's reach rule).

## Moving old worlds

`upgradeState` gives every piece a block: armor for every existing piece, except on ships, where the first cyan cube becomes the Cockpit (one is added at the grid's centre if none exists) and peach slopes become Thrusters (one is added if none exists). Hub and base pools become `{ Regolith: n }`; a cargo's `Ore` becomes Regolith and its named ores keep their names; `Scrap` stays Scrap. Old Extractors stay and keep working. Nothing is taken away, including inventories over the new capacity. A cargo's `Lithium ingot` (mined before the raw was renamed) becomes Lithium ore. Old pads and extractors keep their cells as flat blocks. `unlocked` starts with the blocks players have already welded (pieces off the hub with a builder), so nothing old is locked; the hub's own blocks do not count. The state version is 5.

## Open

1. The ship blocks plan 22 names that this catalog does not have yet: Gun, Scanner, the Extractor beam (the Drill stands in for it).
2. Whether a functional block can take any shape, as armor does.
3. Hit points, for plan 40.

## Proposed

1. In plan 22's own follow-up, after plan 40 settles damage.
2. No. A block's shape is how it is recognised at a glance.
3. 10 per block, Heavy armor 40, as [40-threat.md](40-threat.md) now settles, with Titanium armor, the Heat Shield, the Gun and the Turret as planned blocks.

## Depends on

- Plan 50 for the base Computer: one core per grid, which holds access and the grid's settings.

- Plan 21 for shapes, frames and welding; plan 22 for the ship; plan 23 for bases; plan 44 for Pads and the Extractor.
- Plans 46 and 48 for costs and Power; plan 32 for where costs are drawn from.

## Exit test

- `scripts/check-catalog.mjs` matches this catalog against `game/sim/catalog.ts`.
- On a base: a Storage raises capacity by 50; a Furnace with a Solar panel and a Battery refines Aluminum ore from the pool; grinding the Furnace returns its cost.
- On a ship: a Cockpit and a Cargo hold 20; a ship whose Thrusters are all ground is refused Go with `NO THRUSTER`.
- Thrust and mass (`scripts/thrust-path.mjs`): Heavy armor lowers the acceleration and more Thrusters raise it, within half and one and a half times the starter's; an Ion-only ship stops thrusting when its battery runs dry (`NO POWER`); a fuel ship stops when its Carbon runs out (`NO FUEL`); the starter, a heavy ship and an Ion ship with solar each reach a planet by autopilot.
- An old world loads with its ships flying, their cargo intact, the hub's pool as Regolith, and its Extractors spilling.
