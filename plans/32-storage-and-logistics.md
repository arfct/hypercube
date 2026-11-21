# Storage and logistics

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

Revised 2026-10-28 for plans 46 to 48: inventories hold items by kind, capacity comes from Cargo and Storage blocks with the numbers in plan 47, and Power is stored in batteries (plan 48), replacing point 6's "no Storage".

## Summary

Bases and ships are grids. A resource anywhere in a grid is available to every machine on that grid that can consume it, with no belts, pipes or hauling inside the grid. Moving resources between grids, or between a grid and the ground, is logistics: a ship hauling, the figure carrying loads, an Attractor pulling loose ore in, a docked ship joining the grid. Storage sets how much a grid can hold; it does not set where anything is.

This plan does not cover what resources exist (plan 30) or the figure's movement (plan 14).

![Fig. G1. One grid, one pool; docking joins pools](img/grids.svg)

## Settled

- The pile is one stockpile per base, the sum of its Storage (page section 03).
- A base is a connected large grid; cutting a grid in two makes two bases, each with the Storage and Bays on its side (plan 23, proposal 2).
- Ships are small grids; Cargo scoops ore by flying through it (section 05).
- An inventory holds items by kind (raw, material, composite: plan 46) in one count per kind. Storage and Cargo hold every kind; capacity is the sum over kinds (plan 47's capacity table). The Attractor pulls loose ore in its radius into the grid (section 05, as proposed in decisions.md).
- Machines work the inventory in their reach with no transport: a base's machines its pool; a ship's machines its cargo, then the pool of the base it is docked at (plan 46).
- A system works only while a passageway connects its room to the cockpit (decisions.md, proposed); Power over demand darkens the newest module (section 05).
- Hauling between bases is an order (plan 23, proposal 3).
- Moving items by hand, v1 as built (`sim/inventory.ts`): a ship moves items between its cargo and the pool of a base in reach (the one it is docked at, or any `nearStructure` reaches: the hub beside it, an orbit base in the planet's space it holds in, a surface base within its margin). `transfer` moves N of one item either way (a whole number, or `all`), clipped to what the source holds and the destination's room; `unloadall` moves everything but the fuel reserve into the pool; `loadfor` takes from the pool what the cargo lacks of N of one block's cost, all or nothing, so a ship carries a build's materials to a frame away from any pool. A move off the ship never takes the fuel reserve (plan 47). Access follows plan 23: giving to a pool (a transfer to the base, unload all) needs the right to dock there, taking from it (a transfer to the ship, load for a build) needs crew. Each refusal is a string the sheet greys its button with (`NO CERAMIC AT HUB`, `CARGO FULL`, `NEED 1 CERAMIC, HUB HAS 0`).
- Jettison, v1 as built: holding in a planet's space (not docked, not on a surface), `jettison` lets N of an item go as loose ore of that kind, just outside the scoop radius on the far side from the planet, drifting out like an Extractor's spill and scooped like it; the planet's 24-chunk cap applies. Deep space has no loose ore, so jettison is refused there. On a surface the cargo is dumped and lost (plan 22, The ground start), so a rover that cannot fly is never stuck with a full hold.
- The inventory sheet, v1 as built (`client/inventory.js`): opened from the bottom-left `inventory_2` button, the overflow's Inventory row or I (plan 38); the cargo and the pool of a base in reach side by side (stacked on a phone), each with a capacity meter, its items as symbol, name and count, and its machines' states. Amount chips 1, 10 and ALL; per row a move to the other side and, on the cargo, jettison; Unload all and Load for the picked block. Buttons are greyed with the validators below, never hidden.
- What a machine waits on, v1 as built: `machineStatus` names a machine's state from its reach (a base's pool; a ship's cargo, then the pool it is docked at): running with the batch and the seconds left, paused, no Computer, no Power, output full, waiting (a refiner on any raw it takes, with each raw's batch; a lab on the missing input of the composite nearest to starting), or stocked at the lab's reserve.

## The model

1. **A grid is the unit of logistics.** A grid is a set of connected cells: a base, a ship, a vehicle. Every resource on a grid is in one pool, and every consumer on the grid draws from that pool. A Refiner on a station refines ore in any Storage on that station. A Thruster on a ship burns Power from any Reactor on that ship. Nothing moves inside a grid; the pool is the grid's inventory.
2. **Capacity is the sum of Storage.** A grid holds up to the total of its Storage blocks (plus Cargo blocks on a ship). Past capacity, intake stops: an Extractor's ore piles up loose, a scoop does nothing, a haul waits. There is no overflow and no loss inside a grid.
3. **Connection is docking.** A ship docked at a Bay or landed on a Landing Pad is connected to that grid: its Cargo joins the pool while docked, and both grids' consumers see both pools. Undocking separates them again; what is in each grid's blocks at that moment stays with it. Docking is the only way two grids share a pool. Built as the pad rule (plan 23): a ship on a pad keeps its cargo, Unload all (the large button docked) or a Haul's end moves it into the pool, and welding from the ship draws on both.
4. **Between grids, something travels.** A ship hauls (an order: load at one grid, fly, unload at another). The figure carries one load a trip (plan 14), which is how a frame off any grid gets built. A projector's frames are part of the grid they are placed on, so welding them draws from that grid's pool with no trip.
5. **Loose resources are on no grid.** Ore spilled by an Extractor, a wreck's pieces, items on a planet's face. They enter a grid by scoop (ship), by fetch (figure), or by Attractor (into the grid the Attractor is on).
6. **Power is a grid resource, stored in batteries.** Produced, stored and drawn on the same grid each tick by plan 48's dispatch. Docking shares it: a ship at a Pad runs on the base's producers and batteries, which is why a Pad is worth having.
7. **Connectivity inside a grid is for systems, not resources.** The passageway rule decides whether a room's system works; it does not decide whether resources reach it. A cut passageway darkens a system; a cut grid makes two grids.

## Why no transport inside a grid

The page's rule is complexity good, complication bad. A belt or pipe layer is a second building game with its own blocks, and the group's reference for building is Space Engineers' grid, where a conveyor network is the part most players route around. One pool per grid keeps building about shape and placement and keeps logistics about where ships and figures go. The assumption it relies on: that placement still matters without routing. It does, through capacity (where Storage sits decides what survives a cut) and docking (where Bays and Pads sit decides which grids share).

## Open

1. Whether Storage is typed (ore Storage, Metal Storage) or holds both.
2. Whether a haul order can be standing ("keep the planet base's ore moving to the station") or is one trip per order.
3. What a vehicle on a planet's face is for, given a figure can fetch and a ship can land. Plan 22 cut vehicles until a planet base needs one.
4. Whether a docked ship's Cargo counts toward the base's capacity, or only toward the shared pool.
5. Whether consumers are prioritised when the pool runs short (a Refiner and a Workshop both wanting ore).

## Proposed

1. One Storage block, both resources, a shared capacity. Typing is complication.
2. Standing orders in v1, one trip in v0.5. A standing haul is what the Autopilot was for. The standing haul as data (source, destination, items, threshold, keep) is [17-drones-and-standing-orders.md](17-drones-and-standing-orders.md).
3. A vehicle is a grid that moves on a face without a gravity-well landing, carrying more than a ship (plan 12), for hauling on a face between a Miner and the Pad.
4. Only toward the shared pool. Capacity is the blocks that stay when the ship leaves.
5. First come, first served per tick, with the away log naming what starved. Priorities are a v1 question.

## Depends on

- Plan 30 for the resource classes; plan 31 for rates.
- Plan 23 for what a base is and the Power budget.
- Plan 14 for the figure's loads.
- Plan 21 for frames and projectors.

## Exit test

- In the S2 world: ore in a planet base's Storage refined by a Refiner on the far side of the same grid with no haul; the same Refiner stopping when a passageway between the two is ground away and two grids appear.
- A ship docking at a Bay, its Cargo refined by the station's Refiner, undocking with what its Cargo held.
- A haul order moving ore from the planet base to the station, and the station's intake stopping at capacity with the surplus left loose on the planet.
- `scripts/inventory-path.mjs`: every transfer, jettison, unload and load path through `act()` with its refusals, and the machine statuses.
- The grid rules written into the page's section 05 in one card, paid for by cutting words elsewhere.
