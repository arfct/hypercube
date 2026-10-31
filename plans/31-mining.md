# Mining

Absorbed the first version of plan 30 (the ore chain and the Attractor) on 2026-10-25; its open questions and proposals are kept below under "The Tier 1 chain".

## Summary

Minerals and metals are mined from bodies, asteroids and wrecks, in three ways that run on two clocks: by hand, where a player's ship or figure mines and hauls at session speed; by Miners, fixed machines on a body that produce slowly over days; and by drones, built grids with no pilot that mine and haul slowly on the same day-scale clock. A player mines faster than any machine, and upgrades machines and drones through the tech tree (plan 35). Drones also haul and trade under the same clock and restrictions.

This plan does not cover what the mined resources become (plan 35) or how they pool once on a grid (plan 32).

![Fig. R2. Session speed against the day clock](img/clocks.svg)

## The Tier 1 chain

What the page settles (section 05): an Extractor spills ore at the body's Richness per hour; a ship scoops it with Cargo; a Refiner makes Metal; the first Refiner is built from ore scooped by hand. The Extractor beam breaks ore off asteroids. Power is not stockpiled. In this plan the Extractor is the Tier 1 Miner and the chain is unchanged; what is added is kinds of ore, slow machines, and drones.

Carried forward from plan 30, still open:

- Page question 02, whether loose ore drifts. Proposed: it drifts outward slowly and is lost past a radius, so uncollected ore is a real loss and "nobody has scooped it yet" is a warning.
- The Attractor. The page's card is unreviewed and the demo at [demos/resources.html](../demos/resources.html) does something else ([demos/README.md](../demos/README.md)). Proposed: a field that pulls loose ore in its radius along the surface into the nearest Storage on its grid, drawn as sliding, never thrown.
- Storage's tier. Proposed: Tier 1.
- Rates, as starting constants in one file: 1 ore an hour per Richness point, a Refiner at 10 ore to 8 Metal an hour, a Solar Wing at 1 Power, a Reactor at 4 Power for 1 ore an hour, every Tier 2 and 3 module at 1 Power.

## The model

1. **Kinds.** A body's Richness becomes a short list of what it holds and how much of each: a sector's seed names which of the ore kinds it has, in Landroid's catalog style. Three kinds in v1 (plan 30, proposal 2), each refining to one metal. Asteroid belts hold one kind; wrecks hold refined metal and parts.
2. **By hand.** A piloted or ordered ship with an Extractor beam mines an asteroid at session speed; the figure fetches from a wreck one load a trip (plan 14). Hand mining is the fastest rate in the game and the one that needs a person present.
3. **Miners.** The Extractor is the Tier 1 Miner. Higher rungs on the tree add Miners that take a Power feed and produce more, or produce a kind the Extractor cannot. A Miner runs on the day clock: its output is rate × elapsed time, computed on wake (plan 03), so a Miner left for three days has three days of ore beside it or in its grid's Storage.
4. **Drones.** A drone is a small grid with a drone core instead of a cockpit, built in the Workshop like a ship. It runs orders (mine here, haul there, trade this for that) on the day clock, at a rate set by the parts in it (plan 35): its core sets what orders it can take, its cargo its load, its beam its mining rate. A drone needs no one online; its trips are fast-forwarded on wake like a Miner's output. A drone cannot be piloted and cannot fight.
5. **Two clocks, one rule.** Anything with a person at it runs at session speed; anything without runs at the day clock. The day clock is slow enough that a crew that mines by hand for an hour out-produces a drone's day, and fast enough that a crew offline for a week comes back to something. The ratio is a constant to be tuned (proposed: hand mining 20× a Tier 1 drone).
6. **Upgrades.** Miners and drones get faster by the parts put into them (plan 35), not by levels. A player gets faster by a better beam on the ship, the same way.

Drones, their standing orders, their rung (R4, replacing proposal 2's Tier 2) and their loss are specified in [17-drones-and-standing-orders.md](17-drones-and-standing-orders.md).

## Open

1. How a drone is drawn and controlled at the map: as a ship with its own orders, or as a line on the Miner it serves.
2. Whether drones are a Tier 2 or Tier 3 thing on the tree.
3. Whether a drone can be lost to threat (plan 40), and whether that is the main reason to keep Turrets.
4. The hand-to-drone rate ratio.
5. Whether the three ore kinds are fixed across worlds or named per world seed.

## Proposed

1. A ship-shaped order at the map, with a drone glyph and no stick when zoomed in.
2. Tier 2: needs a Workshop and Metal, no Reactor.
3. Yes, and yes. A drone lost on a haul leaves a wreck with its cargo, logged.
4. 20×, to be tuned in the S2 world.
5. Fixed names, per-world amounts. Names are what players talk about across worlds.
6. An Extractor costs 6 ore, paid at placement from the ship's cargo plus the docked base's pool (the pool rule pieces use, plan 21), whether it is laid from the drawer on a structure's cell at the planet or built by the Build extractor order; a shortfall refuses it naming the gap. One per planet; grinding the piece takes it down. The game has it; the number waits on play.

## Depends on

- Plan 47 for the block catalog (costs, capacity, Power, unlocks); plans 46 and 48 for materials and Power.

- Plan 35 for the parts that set Miner and drone rates.
- Plan 03 for fast-forward of day-clock machines.
- Plan 14 for hand fetching; plan 32 for where mined ore goes.

## Exit test

- In the S2 world: a Miner on a planet left for a simulated three days, its output on wake equal to rate × 72 h; a drone hauling that output to the station on the same clock; a player mining the same asteroid by hand in ten minutes and out-producing the drone's day.
- A drone built in the Workshop from a component, given a mine-and-haul order, lost to threat on the way, its wreck in the log.
- The rate constants table in this file replaced by tuned values.
