# Bases and membership

## Settled

- Bases are shared; anyone online can add to one. No vote, no queue (page section 03).
- Two kinds: the station, large-grid blocks free-floating or in orbit, joined by one deck of passageways; planet bases on a planet's top face, Landing Pad first (section 03).
- The Bay: one per player, the only module with an owner. A ship parks there; cargo sits there until moved to the pile (section 03 and 05).
- The pile is one stockpile per base, the sum of its Storage. One discovered-sector map per base (section 03).
- Membership is many-to-many with one home base: your crew, your away log (section 03).
- Power: Solar Wings a little, Reactors a lot; over demand the newest module goes dark (section 05).
- Threat is drawn to a growing base (section 05); Turrets are Tier 2.
- Flying over a base. In space a ship flies at level 4 (plan 12): one cell above a base's three layers, so it passes over a base, or the hub, as it passes in front of a planet, and nothing pushes it out. Near a base it is drawn at that height and away from one it settles to the plane. Setting down on a pad it moves to hover over the pad, then descends onto it; lifting off it rises first.
- Landing pads. A structure (and the hub) can carry Landing Pad pieces (plan 21). When a ship enters a structure's space or arrives at a base, it prefers a free pad over holding beside the structure: it sets down on one, and while on a pad its cargo and the structure's pool are one pool (plan 32), so unloading happens by being there. Pads are not owned: the choice leans each player toward the pad they last used at that base and away from the pad another player last used there, else any free one; the base records per player name the last pad they used (`lastPad` in the world state). A ship lifting off, launching or descending leaves its pad. The hub starts with two pads, either side of its block.

## Open

1. What the first base is. The page's v0.5 is "station grid with Tier 1 modules, one bay per player, Refiner and Workshop" (section 08) and says nothing about who lays the first block or where.
2. What a base's boundary is for the pile, Power and membership: the connected grid, a radius, a named thing.
3. Whether a planet base and the station are one base (one pile) or two.
4. How someone joins a base, and whether leaving is a thing.
5. Whether the station moves (it is "free-floating or in orbit").
6. What "the newest module goes dark" means when two modules finish in the same second.

## Proposed

1. The world starts with a bare hub at the home sector: one large-grid cube with a flag, two landing pads and nothing else. The first session is welding Bays onto it. The flag marks home.
2. A base is a connected large grid. Pile, Power and membership are properties of the grid. Cutting a grid in two makes two bases, each with the Storage and Bays on its side. How resources move within and between grids is plan 32.
3. Two bases, two piles. Hauling between them is an order (haul). That is what the Landing Pad and the haul order are for.
4. You join a base by welding onto it; the first weld adds you to its crew and log. Leaving is deleting your Bay. Home is a setting with a default of the first base you welded.
5. The station does not move in v0.5. Orbit is a v1 question with its own cost (every module's position changes every tick).
6. Darkness goes by weld-complete time; ties by placement order. The log names the module.

## Depends on

- Plan 50 for the base Computer: one core per grid, which holds access and the grid's settings.

- Plan 47 for the block catalog (costs, capacity, Power, unlocks); plans 46 and 48 for materials and Power.

- Plan 44 for the action bar, the meaning of a tap, docking at a pad and the one kind of extractor.

- Plan 21 for the large grid and welding.
- Plan 31 for Power rates; plan 32 for the pile.
- Plan 15 for the away log per base.
- Spike S7 for who a crew member is.

## Exit test

- Three people on the S2 world: a hub, three Bays, Storage, a Solar Wing, the Power budget shown and one module going dark when a fourth is welded.
- A planet base with a Landing Pad and an Extractor, its own pile, and a haul order moving ore to the station.
- A base cut in two by grinding a passageway, and two piles appearing.
