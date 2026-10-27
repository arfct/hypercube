# Tech progression

## Summary

Progression is a tree of made things: metals of rising quality for building, parts that go into ships, drones and Miners to change what they do, and blueprints that unlock the next rung. The page's three tiers are the first three rungs. Rungs are climbed by fabricating, which needs mined inputs of a given kind and quality, and sometimes an exotic (plan 33) or a blueprint from a quest (plan 34). The specifics of the tree are deliberately left for later; this plan fixes the shape and what it inherits from other games, so the specifics have somewhere to go.

This plan does not cover mining rates (plan 31) or block shapes (plan 21).

## Settled

- Three tiers on the page (section 05): Tier 1 from ore, built by a ship anywhere; Tier 2 from refined Metal; Tier 3 on Reactor power. They stay as rungs 1 to 3.
- Six ship blocks (section 05); Hull takes any shape, the functional six keep theirs.
- Workshops build and refit ships (section 05).
- Power is the gate on Tier 3 (section 05).

## The shape

1. **Three axes.** Materials (what a block is made of), parts (what a block does), and blueprints (what can be made at all).
2. **Materials have quality.** A metal has a kind and a quality, a small integer. Quality sets a block's hit points and mass. A ship of quality 3 hull is lighter and harder than one of quality 1, and looks the same. Quality comes from the ore's quality (plan 31, per body) and the Refiner's rung.
3. **Parts change behaviour.** A part is a fabricated thing fitted to a block: a better beam on an Extractor beam block, a bigger core in a drone, a faster Thruster. A block has one part slot. Thruster tiers T1 to T6 (plan 12) are the rungs of the Thruster part, and T5 and T6 are where the tree's later rungs show on the map. Parts are the four fabricated kinds in v1 (plan 30) and multiply as the tree is drawn.
4. **Blueprints unlock rungs.** A blueprint is a flag on the crew (plan 34's control bits). With it, the Workshop will fabricate the thing; without it, the recipe is not shown. The first rungs need no blueprint; later ones come from quests, exotics, or a Lab if the group reopens that cut.
5. **Fabrication is a machine with a recipe.** The Workshop is the Tier 2 fabricator; higher rungs add machines that take Power and exotics. A recipe is inputs with kind and minimum quality, time on the day clock, output. A player at the machine does not make it faster; the rung does.
6. **Inherited from other games**, named so the specifics can borrow without re-arguing:
   - Space Engineers: components as the intermediate between ore and blocks; the assembler with recipes.
   - Factorio: quality as a small integer that multiplies stats rather than new item kinds.
   - Minecraft: tool tiers gated by the material of the tier below.
   - Escape Velocity: outfits as discrete upgrades fitted to a ship, bought where the tech level allows.
   - Subnautica: blueprints found in the world, not researched at a bench.

## Open

1. The tree itself: how many rungs, what each needs, what each gives.
2. Whether quality applies to parts as well as materials.
3. Whether a Lab (cut on the page) comes back as the blueprint source, or blueprints come only from the world.
4. Whether parts are per block or per grid (one engine upgrade for the whole ship).
5. How refitting works: swap a part at a Workshop, or grind and rebuild.

## Proposed

1. Drawn in [36-tech-tree.md](36-tech-tree.md): six rungs, the machines, the thruster spine and the staging, with the numbers as proposals until the first playthrough. This plan is the shape, that one the tree.
2. Yes, same integer, set by the inputs' lowest quality.
3. Only from the world (quests, exotics, wrecks). The Lab stays cut unless the world runs out of things to find.
4. Per block. A ship with two Thrusters needs two parts. Placement stays meaningful.
5. Swap at a Workshop, old part back to the pool.

## Depends on

- Plans 31, 33, 34 for inputs.
- Plan 21 for what a block is.
- Plan 22 for the six ship blocks.

## Exit test

- A written tree (plan 36) with every rung's inputs, machine, time and output, and the three axes visible in it.
- In the S2 world: ore of quality 2 refined to metal of quality 2, a hull block built from it with the hit points the table says; a part fabricated at the Workshop and fitted to a Thruster, the ship's acceleration changed by the stated factor; a blueprint from a quest unlocking a recipe that was hidden.
