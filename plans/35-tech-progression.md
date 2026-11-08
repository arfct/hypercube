# Tech progression

Amended 2026-11-08: [56-research.md](56-research.md) replaces unlock by welding with blocks learned per crew for Data; "nothing in this game is researched" below is history, and Open 2 and 3 are answered there (per crew; the whole catalog shown with prices).

Rewritten 2026-10-28 on Astroneer's and Space Engineers' models. The earlier shape (materials with quality, parts in block slots, blueprints as flags) is kept as later layers. What changed is the base of the climb: four layers of material, blocks printed from them, refining machines in three yield tiers, and blocks unlocked by welding the block before them. The catalogs this plan points at are [46-materials.md](46-materials.md), [47-blocks.md](47-blocks.md) and [48-power.md](48-power.md); the rungs are [36-tech-tree.md](36-tech-tree.md); the symbols are [37-alchemy.md](37-alchemy.md).

## Summary

A crew mines raw ores, refines them into materials, combines materials into composites, and welds blocks from materials and composites. Machines that refine and combine are blocks too, and need Power. Each block is locked until the block it depends on has been welded once, so the climb is a chain of builds, each needing a material the rung below could not get. The ores a planet holds depend on its type, so the home planet decides which rungs come easily and which take a trip.

This plan fixes the shape and what it takes from each game. The numbers live in the catalogs, which are the one place to change them, and in `game/sim/catalog.ts`, which the game reads.

## Prior art

| Game | What it does | What this game takes | What it leaves |
|---|---|---|---|
| Astroneer | Natural resources (Aluminum ore, Copper ore, Clay and the rest, some on every planet, some by planet) refined one to one in a Smelting Furnace; composites in a Chemistry Lab from two or three inputs; everything printed straight from resources on printers of four sizes; power in units (U) and U/s from solar, wind, generators and batteries | The ore names and their planet table (already in plan 16), the furnace and the lab, composites as the second refined layer, printing blocks straight from materials with no component layer, U and U/s | Gases (no atmosphere mining in v1), research by bytes, printer sizes as tiers |
| Space Engineers | Ore to ingots in a refinery (the Basic Refinery yields about 30% less than the Refinery; a Survival Kit refines stone and basic ore at the start), ingots to components in an assembler, components welded into blocks; refineries pull ore from every connected container on their own; power drawn from solar and wind first, then batteries, then reactors; Progression unlocks a block when its prerequisite has been hand-welded | Yield tiers by machine, a starter kit that refines poorly, machines that work the grid's inventory with no orders, the power dispatch order, unlock by welding, grinding that returns what the block cost | The component layer (Steel Plate, Motor, Computer and the rest), conveyors, mass in kilograms, per-player unlocks |

The component layer is the one deliberate omission. In Space Engineers it is where most of the inventory screen goes; Astroneer shows the loop works with materials printed straight into blocks. Plan 32 already rules out conveyors for the same reason. Components are listed under Open as the layer to add if blocks need a third differentiator besides material and power.

The Chemistry Lab is a machine that combines materials. It is not the research Lab the page cut (plan 30); nothing in this game is researched.

## The four layers

| Layer | What | Made by | Example |
|---|---|---|---|
| Raw | Mined ore, as it comes out of the ground or space | Mining (plan 31) | Aluminum ore, Copper ore, Regolith |
| Material | One raw refined into one thing | The Kit, a Furnace or a Refinery, at that machine's yield | Aluminum ingot, Copper ingot, Glass, Carbon |
| Composite | Two materials combined | A Chemistry Lab | Steel, Alloy, Carbide, Plastic |
| Block | A piece welded on a ship or base from materials and composites | Welding (plans 14 and 21) | Light armor, Furnace, Battery, Reactor |

Compound and Resin are raw resources used as they are, as in Astroneer: they skip refining and go into composites directly.

## Settled

- Four layers: raw, material, composite, block. No component layer in v1.
- Refining is automatic, as in Space Engineers: a powered machine on a grid works whatever its grid holds, by the selection rule in plan 46, with no recipe queue to set. A crew decides what gets made by what it mines and which machines it welds.
- Yield is a property of the machine: the Kit refines poorly and slowly, the Furnace better, the Refinery best (plan 46).
- A block is locked until its prerequisite block has been welded once in the world (Space Engineers' Progression, per world rather than per player). A locked block shows in the picker greyed, with the prerequisite named.
- Every block cost is in materials and composites, never raw ore. Grinding a welded block returns its full cost.
- Machines draw Power; Power is produced, stored in batteries and drawn on each grid (plan 48).
- The catalogs are the source of truth: a number changes in the plan's table and in `game/sim/catalog.ts` in the same change, and `scripts/check-catalog.mjs` fails when they differ.

## Later layers, kept from the earlier shape

1. **Quality.** A material carries a small integer quality from the ore's richness and the machine (a Foundry rung, plan 36). Not in v1.
2. **Parts.** A block with a slot takes a part that changes what it does (a thruster tier, a drill head). In v1 a better block is a different block (Thruster, then Thruster Mk2), which is the same thing with less state.
3. **Blueprints.** Flags earned from quests that unlock what welding alone cannot (plan 34). The rungs past R3 use them. Blueprints come only from the world.

Other games named in the earlier shape stay as references for these layers: Factorio for quality as a multiplier, Minecraft for tiers gated by the material of the tier below, Escape Velocity for discrete outfits, Subnautica for blueprints found in the world.

## Open

1. Components: whether a component layer comes back, and for which blocks.
2. Unlocks per world or per crew, once crews exist (plan 23).
3. Whether a crew can see the whole catalog from the start (Space Engineers shows the Progression tree) or only the next rung.
4. Quality: which rung brings it, and whether it changes cost as well as stats.

## Proposed

1. Not until a playthrough shows blocks that differ only in cost. If it comes, components are flat: one component per functional block family, made at an Assembler from composites.
2. Per world until plan 23's crews exist, then per crew.
3. The whole catalog, locked rows greyed with their prerequisite named. The picker is the tree, as plan 36 says; no separate tree screen.
4. R4, with the Foundry, as plan 36 has it.

## Depends on

- Plan 46 for materials and refining, plan 47 for blocks, plan 48 for power, plan 36 for the rungs, plan 37 for the symbols.
- Plan 16 for ores by planet type; plan 31 for mining; plan 32 for inventories.
- Plan 21 for pieces and welding.

## Exit test

- `scripts/check-catalog.mjs` passes: every row of plans 46, 47 and 48's tables matches `game/sim/catalog.ts`.
- In a fresh world, a player mines Aluminum ore and Clay on the home surface, the Kit refines them, and the first Furnace is welded from what came out, with nothing from the hub's pool.
- A Battery is greyed in the picker until a Furnace has been welded, then shows its cost.
- Grinding a welded Furnace returns 3 Aluminum ingot and 2 Ceramic.
