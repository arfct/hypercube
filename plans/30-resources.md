# Resources

Rewritten 2026-10-25: the page's two-resource rule (ore and Metal, plus Power) is replaced by four classes of resource, each with its own plan. The first version of this plan, which covered the ore chain and the Attractor, is now the first half of [31-mining.md](31-mining.md). This rewrite reopens three items on the page's cut list (section 09): "More than one ore", "Cash or trade", and "Lab and artifacts". That reopening is a group decision; the plans are written as if it is made.

## Summary

Resources come in four classes, by how a crew gets them: **mined** (minerals and metals, from bodies), **fabricated** (made from mined inputs in a machine), **earned** (rewards for quests), and **traded** (exotics bought from others for what a crew has). Each class has one plan. Power stays a grid resource with no stockpile (plan 32). The cut list's rule still holds: each class added pays by simplifying something else, and this plan says what.

This plan does not cover how resources move (plan 32) or what they build (plan 21, plan 35).

![Fig. R1. Four resource classes, with Power and fuel beside them](img/resources.svg)

## The four classes

| Class | What | Source | Plan |
|---|---|---|---|
| Mined | Minerals and metals: ore in several kinds, refined into metals | Bodies, asteroids, wrecks; by hand, by Miner, by drone | [31-mining.md](31-mining.md) |
| Fabricated | Devices, electronics, composites; name open (question 1) | Workshop and later machines, from mined inputs | [35-tech-progression.md](35-tech-progression.md) |
| Earned | Rewards: a part, a blueprint, an exotic, standing | Quests from NPC bases and the sector | [34-quests.md](34-quests.md) |
| Traded | Exotics a crew cannot mine or make | NPC bases and other crews, for mined, fabricated or earned goods | [33-trading.md](33-trading.md) |

## What the classes pay for

- Mined replaces "one ore". The page's chain (Extractor spills, ship scoops, Refiner makes Metal) stays as the Tier 1 case of mining; the ore kinds are few and named by the sector (plan 31).
- Fabricated replaces the flat "Metal unlocks Tier 2 and 3" with a tech tree whose rungs are made things (plan 35). The three tiers on the page become the first three rungs.
- Earned and traded replace "Cash or trade" with no cash: every exchange is goods for goods or goods for a job done. There is no credit balance anywhere in the game. That is the simplification that pays for two new classes.
- Lab and artifacts stay cut. An exotic is a resource with a use, not a curio.
- Fuel comes back from the cut list as a mined-then-refined resource (plan 13, proposal 5), so range at the system layer and warp have a cost.

## Settled

- Power: produced and consumed on a grid each tick (page section 05; plan 32), and stored in batteries since plan 48, which revises the page's "never stored".
- Tier 1 is built from mined resources alone, by a ship, anywhere (section 05).
- Complexity good, complication bad (section 05).

## Open

1. The name of the fabricated class. Candidates: parts, goods, components, wares. "Components" collides with the Block Builder's components (saved block assemblies, plan 21). "Parts" is used in plans 33 to 35 as the placeholder.
2. How many mined kinds, how many fabricated kinds, how many exotics, in v1. The page's rule says few.
3. Whether a resource has quality (plan 35 proposes it for mined and fabricated) or only kind.
4. Whether the away log reports resource totals per class or stays with ore and Metal lines.

## Proposed

1. Parts, until the group names it.
2. v1: three ore kinds, three metals, four parts, two exotics. Written as a table in plan 35 once the tree is drawn. Superseded by the catalogs (plans 46 and 47) and by three exotics in [49-npc-bases.md](49-npc-bases.md).
3. Quality on mined and fabricated, as a small integer; exotics have none.
4. The log reports what changed, by name, not totals per class.

## Depends on

- Plans 35 and 46 for the four layers of material (raw, material, composite, block), which sit inside the mined and fabricated classes; plan 37 for the symbols.

- Plans 31, 33, 34 and 35 for each class.
- Plan 32 for pooling and capacity.

## Exit test

- The page's section 05 rewritten: four classes in one card each, no cash, the cut list updated, word count no higher than before.
- Plans 31, 33, 34 and 35 each with an exit test passed or a decision recorded.
