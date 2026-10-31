# Blocks

The catalog of blocks a crew welds on ships and bases: what each costs, which grid takes it, what it does, the Power it makes or draws, and the block that unlocks it. Materials are [46-materials.md](46-materials.md), Power [48-power.md](48-power.md), the rungs [36-tech-tree.md](36-tech-tree.md). Every table here is mirrored in `game/sim/catalog.ts`; change both together.

## Settled

- Each functional block is drawn as a simple model of a few boxes in its cell (`game/client/render/blockmodels.js`): the Cockpit a cab with a canopy, Cargo two crates, Storage four bins, the Solar panel a panel on a post, the Furnace a body and chimney, a Battery a cell with terminals, the Generator a base and drum, the Chemistry Lab a bench with two flasks, the Drill a housing and bit, the Refinery a tank and two columns, the Reactor a stepped core, the Extractor a rig on a pad. Armor, the Thruster and the Pad keep their shapes. The picker shows the same models as thumbnails; there are no block symbols.

- A piece has a shape and a block. The shape is plan 21's (cube, slope, corner, inner, with a profile and an orientation) and decides how it is drawn; the block decides what it costs and what it does. Armor takes any shape; a functional block has one shape, listed below. One cell each, on either grid's scale, as plan 21 has it.
- Placing lays a frame for free; welding spends the block's cost from the base's pool, then the ship's cargo, so a ship keeps its cargo (plan 14); grinding a welded block returns its whole cost to the same place, cargo first. A shortfall refuses the weld naming the first missing material: `NEED 2 CERAMIC, HAVE 0`.
- A block is locked until its prerequisite has been welded once in the world (plan 35). The picker lists every block with its symbol; a locked one is greyed with `WELD A FURNACE FIRST`, an unaffordable one with its shortfall.
- A ship has exactly one Cockpit. It cannot be ground while it is the ship's only one.
- A ship with no Thruster cannot leave a pad, the hub or a surface: Go, Launch, Warp, Scoop, Haul (the orders that fly it) and the stick are refused with `NO THRUSTER`.
- A block's grid is checked at placement: `NOT ON A SHIP` for a base block on a ship, `ONLY ON A SHIP` for a ship block on a base, `NO EXTRACTOR AT THE HUB`. A flat block (Pad, Solar panel, Extractor) sits on the foundation layer.
- v1 as built: an Extractor laid from the picker is a frame welded for its cost like any block; Build extractor in the action bar spends the same cost and welds at once. A refund that finds the cargo full and no pool stays in the cargo, over capacity, rather than being lost. A ship whose cargo the base cannot take in full on setting down keeps the rest.

## The catalog

Grid: S a ship, B a base, both. Power in U/s, plus for made, minus for drawn while working (plan 48).

| Block | Symbol | Grid | Shape | Cost | Power | Does | Needs | Rung |
|---|---|---|---|---|---|---|---|---|
| Light armor | | both | any | 1 Aluminum ingot | | hull | | R0 |
| Pad | | B | flat | 2 Aluminum ingot | | a ship sets down on it (plan 44) | | R0 |
| Cockpit | 🝦 | S | cube | 4 Aluminum ingot, 2 Glass | | the Kit (plan 46); holds 10; a 10 U battery | | R0 |
| Cargo | 🝝 | S | cube | 2 Aluminum ingot | | holds 10 | | R0 |
| Storage | 🝜 | B | cube | 4 Aluminum ingot, 1 Ceramic | | holds 50 | | R0 |
| Thruster | 🝞 | S | slope | 2 Aluminum ingot, 1 Ceramic | | lets the ship fly | | R0 |
| Solar panel | 🜚 | both | flat | 1 Aluminum ingot, 2 Glass | +1 × light | Power from the star | | R0 |
| Furnace | 🝥 | both | cube | 3 Aluminum ingot, 2 Ceramic | −1 | refines every raw, 2 to 1 | | R0 |
| Battery | 🝓 | both | cube | 1 Aluminum ingot, 1 Zinc ingot, 1 Copper ingot | ±5 | stores 50 U | Furnace | R1 |
| Generator | 🜂 | both | cube | 2 Aluminum ingot, 1 Copper ingot, 1 Ceramic | +4 | burns 1 Carbon per 30 s at full draw | Furnace | R1 |
| Extractor | 🝤 | B, at a planet | flat | 4 Aluminum ingot, 2 Ceramic | | spills the planet's primary ore (plan 31) | Furnace | R1 |
| Chemistry Lab | 🝭 | B | cube | 2 Ceramic, 1 Tungsten ingot, 2 Glass | −2 | makes composites | Furnace | R1 |
| Heavy armor | | both | any | 1 Steel | | hull, three times the mass | Chemistry Lab | R2 |
| Drill | 🝋 | S | cube | 1 Aluminum ingot, 1 Carbide | −1 | hand mining half again as fast per Drill, two at most | Chemistry Lab | R2 |
| Refinery | 🝣 | B | cube | 4 Steel, 2 Glass, 1 Copper ingot | −4 | refines every raw, 3 to 2 | Chemistry Lab | R2 |
| Reactor | 🜏 | B | cube | 4 Titanium ingot, 2 Carbide, 2 Lithium ingot | +20 | burns 1 Lithium ingot per 600 s at full draw | Refinery | R3 |
| Large battery | 🝓 | B | cube | 2 Alloy, 1 Plastic, 2 Lithium ingot | ±25 | stores 500 U | Refinery | R3 |

The Chemistry Lab's cost is Astroneer's own recipe for it (Ceramic, Tungsten ingot, Glass), doubled where the block grid needs more. Every R0 block is made from the four universal ores, so a crew can climb to its first Furnace on any home planet with the Kit alone.

## Capacity

| Grid | Holds |
|---|---|
| Ship | 10 per Cockpit, plus 10 per Cargo |
| Base | 20, plus 50 per Storage |
| The hub | 500, whatever it is built of |

Capacity counts every item alike, raw, material and composite (plan 32, proposal 1). Past capacity, intake stops: mining refuses with `CARGO FULL`, an Extractor's spill stays loose, a machine whose output has no room waits. An inventory already over capacity, as an old world's can be, keeps what it holds.

## The starter ship and the hub

- Every new ship is plan 22's FIG. 03 hull with its cyan cube as the Cockpit, its peach slopes as Thrusters, one Cargo and Light armor for the rest, so it holds 20, as ships do now.
- The hub is a welded block with two Pads and capacity 500. It has no machines; a ship docked there refines the hub's Regolith with its Kit (plan 46's reach rule).

## Moving old worlds

`upgradeState` gives every piece a block: armor for every existing piece, except on ships, where the first cyan cube becomes the Cockpit (one is added at the grid's centre if none exists) and peach slopes become Thrusters (one is added if none exists). Hub and base pools become `{ Regolith: n }`; a cargo's `Ore` becomes Regolith and its named ores keep their names; `Scrap` stays Scrap. Old Extractors stay and keep working. Nothing is taken away, including inventories over the new capacity. A cargo's `Lithium ingot` (mined before the raw was renamed) becomes Lithium ore. Old pads and extractors keep their cells as flat blocks. `unlocked` starts with the blocks players have already welded (pieces off the hub with a builder), so nothing old is locked; the hub's own blocks do not count. The state version is 5.

## Open

1. Mass and thrust: whether a ship's acceleration follows its Thrusters against its mass, as in Space Engineers.
2. The ship blocks plan 22 names that this catalog does not have yet: Gun, Scanner, the Extractor beam (the Drill stands in for it).
3. Thruster tiers: plan 12's T1 to T6 as blocks (Wheels, Hover, Thruster, Thruster Mk2 and on).
4. Whether a functional block can take any shape, as armor does.
5. Hit points, for plan 40.

## Proposed

1. Yes, once flight is retuned: acceleration times Thrusters over mass, clamped to half and one and a half times the starter's, mass counting a cell 1 and Heavy armor 3. Not in v1, so a refit cannot strand a ship in flight that the autopilot's braking assumes.
2. In plan 22's own follow-up, after plan 40 settles damage.
3. As plan 36's thruster spine, one block per tier with the materials that table names; v1 has the one Thruster and every level open, as now.
4. No. A block's shape is how it is recognised at a glance.
5. 10 per block, Heavy armor 40, as [40-threat.md](40-threat.md) now settles, with Titanium armor, the Heat Shield, the Gun and the Turret as planned blocks.

## Depends on

- Plan 21 for shapes, frames and welding; plan 22 for the ship; plan 23 for bases; plan 44 for Pads and the Extractor.
- Plans 46 and 48 for costs and Power; plan 32 for where costs are drawn from.

## Exit test

- `scripts/check-catalog.mjs` matches this catalog against `game/sim/catalog.ts`.
- On a base: a Storage raises capacity by 50; a Furnace with a Solar panel and a Battery refines Aluminum ore from the pool; grinding the Furnace returns its cost.
- On a ship: a Cockpit and a Cargo hold 20; a ship whose Thrusters are all ground is refused Go with `NO THRUSTER`.
- An old world loads with its ships flying, their cargo intact, the hub's pool as Regolith, and its Extractors spilling.
