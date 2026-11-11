# NPC bases

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

What an NPC base is, where the seed puts one, how it is drawn and defended, what its catalog entry and trade table hold, and the exotics it stocks. Trading at one is [33-trading.md](33-trading.md); its jobs and blueprint chains are [34-quests.md](34-quests.md); the rungs that need its goods are [36-tech-tree.md](36-tech-tree.md).

## Summary

An NPC base is a grid, not a marker: a small welded station the seed places in the space of one planet in about one sector in three, drawn by the same renderer as a crew's base. It has two Pads and two Turrets, cannot be damaged or edited, and does not join a docked ship's pool; docking opens its trade table and its jobs instead. Its rates are fixed by the seed and never move, so a route stays good; standing, earned by jobs, opens the table's better rows. Exotics are stocked by region: the Isotope on the rim, the Lattice in the middle, and the Culture only as a quest reward. One base within a lane of home always exists, so R4 never waits on luck.

## Settled

- Built in v1 (`game/sim/npc.ts`, `game/sim/trade.ts`; exit test `game/scripts/trade-path.mjs`), with these departures from the proposal below, each a proposal until a playtest:
  - The home sector always holds one, so trade is met in the first hour; every other sector rolls one chance in three, and the nearest neighbour of home gets one when none rolled. This replaces "each sector except home".
  - It holds in the space of the sector's outermost planet (the one nearest the hub and the lane edges), at the hold radius in a seeded direction. Planets carry no Habitability yet.
  - One layout in two orientations rather than four: a welded 4 by 4 block two layers high, a Computer and a Storage on the roof, slopes round the roof's edge, two Pads either side. No Turrets: threats are not in the sim (plan 40).
  - Five rows, one of each shape, sized to the starter's hold of 20: Staple 5 to 2, Swap 4 to 3, Composite 6 to 2 at standing 1, Exotic 4 to 1 at standing 3, Buy-back 1 to 3. The Composite row gives the composite the Exotic row takes (a Depot's Steel, a Works' Alloy, an Archive's Carbide), so the exotic is reachable from the universal materials alone.
  - The home base adds Supply rows after its five, so no row's index moves: each takes 4 of the home sector's commonest metal (the one most of its bodies hold as their primary ore) and gives 3, at standing 0. Carbon and Aluminum ingot always; Titanium ingot and Iron ingot when no body in the home sector holds their ore. The scripted climb of plan 36 found home sectors that run out of Graphite or Aluminum ore before the Warp drive and one with no Titanium ore, which stranded a crew below R3; these rows are the floor under every home. Other bases keep five rows.
  - Amended 2026-11-08 (thruster names): after its Supply rows the home base adds two Import rows, each taking 4 of the composite its Exotic row takes and giving 1, at standing 3: Lattice and Hydrogen. The Warp core costs Lattice 2, which a middle Works sells, a lane or more from a rim home that a crew crosses only by warping; its fuel, Quintessence, needs Hydrogen, which only a Condenser on an exotic world draws, and a home sector may have none. Import rows are not capped by the day as the Exotic row is.
  - What each kind sells and wants: the Depot sells the Isotope and wants the Lattice; the Works sells the Lattice and wants the Isotope; the Archive sells the Culture and wants the Lattice. The Archive's Culture stands in for the jobs of plan 34 until they exist.
  - Standing rises by one with every trade at the base, and lowers what a row takes by 5% a point (plan 33, as amended).
  - Drawn: at the galaxy a pink mark once its sector is known; in the system and at the base the station itself with its name label, as a crew base is (no lavender ring yet). Docked, the large button TRADE AT <NAME> opens the trade sheet, the catalog entry above the table; the JOB line waits for plan 34.
  - Old worlds get the bases of every stored sector on load (state v13); nothing that exists moves. A sector gets its base when it is first generated.
- No cash; trade is goods for goods at the seller's rate; NPC stock and rates are fixed, as in Escape Velocity (plan 33).

- No cash; trade is goods for goods at the seller's rate; NPC stock and rates are fixed, as in Escape Velocity (plan 33).
- Exotics have no source but NPC stock and quest rewards (plans 30 and 33).
- Standing is per crew per NPC base and gates rows and strings (plans 33 and 34).
- One NPC base per three sectors, from the seed (plan 34, proposal 4).
- NPC bases show at the galaxy as pink marks once known (plan 41).
- Every named thing is a catalog entry in Landroid's format; an NPC base's name and what it wants is a faction (plan 11).
- Bases are large grids; docking at a Pad is how two grids meet (plans 23 and 32).

## What one is

| Attribute | Proposed |
|---|---|
| Kind | a large grid with no owner, 6 by 6 by 3, stamped from one of four layouts in `sim/npc.ts` by the sector's seed |
| Holds | two Pads, two Turrets, Storage, a flag; the layouts differ in shape, not in function |
| Hit points | none, as the hub; a shot at it strikes nothing |
| Defended by | its two Turrets (plan 40's), firing at threats within 8 large cells, so its space is a safe harbour; never at ships |
| Edited | never: the Edit tool reads `NOT YOUR BASE` there |
| Docking | at a free Pad, as at any base (plan 23); its pool does not join the ship's, the one exception to plan 32's docking rule; docking opens the table and the jobs |
| Power, machines | none that run; it is a shop, not a factory |

## Where the seed puts one

1. Each sector except home rolls one chance in three from its seed, in `sim/galaxy.ts`'s shared function, so client and server agree and nothing is stored until a crew docks.
2. If no neighbour of home rolled one, the nearest neighbour gets one. R4 needs an exotic (plan 36); the nearest one must be one lane away.
3. In its sector it holds in the space of the planet with the highest Habitability (ties by orbit order), as an orbit base, reached at the Planetary orbit level like a crew's.
4. Its kind follows the region (plan 41's annuli):

| Region | Kind | Sells | Wants | Jobs |
|---|---|---|---|---|
| Rim | Depot | metal ingots the sector lacks; the Isotope | the universal materials, Steel | carry and fetch |
| Middle | Works | composites; the Lattice | metal ingots, Isotope | carry, fetch; the blueprint chains (plan 34) |
| Core | Archive | reserved for a later rung | | |

With 50 sectors (plan 41) a world has about 16 NPC bases: roughly eight Depots, six Works and two Archives.

## How it is drawn

- **Galaxy:** a pink mark beside the sector once any crew has entered it (plan 41's table).
- **System and planet levels:** a station mark like a crew's base, with a lavender ring round it instead of chartreuse, and its name on tap.
- **Orbit base level and docked:** the grid itself, in the base palette and the renderer's three layers, its Turrets and Pads drawn as plan 47's models, a flag on the roof. Pink stays the threat's colour inside a sector (plan 40).
- **Telemetry:** the catalog entry below in the top left block when selected; the trade table and jobs when docked.

## The catalog entry

In Landroid's format, generated from the seed and the lore bags (plan 11):

```
BASE:     KESSLER DEPOT
KIND:     DEPOT
FACTION:  THE QUIET LEDGER
AT:       HD 4471 III, ORBIT
REGION:   RIM
SELLS:    🜀 ISOTOPE, TITANIUM INGOT, COPPER INGOT
WANTS:    STEEL, CERAMIC
STANDING: 2 / 10
JOB:      CARRY 20 CRATES TO OLM WORKS. 2 LANES.
```

STANDING and JOB show only to a crew that has docked there; the rest shows to anyone who has entered the sector.

## The trade table

Four to six rows, drawn by the seed from five shapes; every base has one Staple row and one Exotic row (Archives aside). A row is taken whole, any number of times, at the rate shown.

| Shape | Takes | Gives | Standing |
|---|---|---|---|
| Staple | 10 of a universal material (Aluminum ingot, Ceramic, Glass, Carbon) | 3 of a metal ingot no planet in the sector holds | 0 |
| Swap | 6 of one metal ingot | 4 of another | 0 |
| Composite | 8 of a material | 2 of a composite | 1 |
| Exotic | 6 of a composite | 1 of the region's exotic | 3 |
| Buy-back | 1 of the region's exotic | 4 of a composite | 0 |

The Exotic row gives at most 2 a crew per day of world time, the one cap; every other row is open, and distance, capacity and threat on the route (plan 40) keep a loop slow. Rates never move with trade or standing.

## Exotics

| Exotic | Symbol (plan 37) | Source | Gates |
|---|---|---|---|
| Isotope | 🜀 | Depots on the rim, Exotic row | Computer Mk.5, Foundry |
| Lattice | 🜎 | Works in the middle, Exotic row; the home base, Import row | Warp core; Beacon (R5) |
| Culture | 🝇 | quest rewards only: rush jobs at standing 5, the Beacon chain | the drone core (plan 17) |

Exotics have no quality and do not refine. The core's exotic is reserved for the rung that reaches it.

## Open

1. A grid or a marker.
2. Whether an NPC base can be damaged or raided.
3. Where in a sector it sits.
4. Whether NPC bases of one faction share standing.
5. Whether an NPC base's stock runs out.

## Proposed

1. A grid, so the renderer, Pads and docking need nothing new.
2. No. Turrets defend it from threats; nothing defends it from crews because nothing can hurt it. The game stays environmental (plan 40).
3. In the space of its most habitable planet, as above.
4. Not in v1: standing per base. A faction is a name in the catalog entry until a string needs more.
5. No, except the Exotic row's cap of 2 a day per crew.

## Depends on

- Plan 41 for regions and the galaxy function; plan 10 for sectors and Habitability.
- Plan 23 and 32 for Pads and docking; plan 40 for Turrets; plan 47 for the block models.
- Plan 11 for names and factions; plan 37 for the exotics' symbols.
- Plans 33 and 34 for what happens once docked.

## Exit test

- `scripts/trade-path.mjs` (the plan's `check-npc.mjs` was never written under that name; this script holds its checks) over 20 world seeds: about a third of non-home sectors hold an NPC base, none the home sector, at least one in a neighbour of home; every rim base has an Isotope row and every middle base a Lattice row; the client and the server derive the same bases and tables from the seed.
- In a running world: a ship warps to a neighbour, docks at the Depot's Pad, sees the catalog entry and the table, and its cargo stays its own.
- A grazer that comes within 8 cells of an NPC base is killed by its Turrets, with the log line plan 40 gives.
