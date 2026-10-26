# Trading

## Summary

Trading is how a crew gets exotics, the resources it cannot mine or fabricate, and how it turns a surplus into what it lacks. There is no cash: every trade is goods for goods at a rate the other side sets. NPC bases trade from a fixed stock at fixed rates, in Escape Velocity's manner where a world's prices never move; other crews trade whatever they agree. Drones can run a trade the same way they run a haul, on the day clock.

This plan does not cover quests that pay in goods (plan 15) or what exotics are used for (plan 17).

## How Escape Velocity did it

From the same archive ([mechanics](https://escapevelocity.neocities.org/ev/mechanics)): 60 of 108 worlds run a commodity exchange in six goods (food, industrial goods, medical supplies, luxury goods, metal, equipment). Each world holds each good at one of three fixed levels, low, medium or high, and "prices do not move when you trade, so a good route stays good forever; the only limits are your cargo hold and how far you are willing to fly." Trade is a loop beside missions, and the two feed the same wallet.

What this buys EV: a map that is also a price list, routes a player can learn and tell others, and no economy to simulate. The assumption it relies on is a single-player wallet; here the wallet is gone and the crew's pool is what it holds.

## The model

1. **No cash.** A trade is an exchange of goods at a rate: N of this for M of that. The rate is the seller's.
2. **NPC bases.** Each has a stock of a few goods and a rate table, fixed by the sector's seed: what it wants (and at what rate it pays in what it has) and what it sells. Exotics are only ever in NPC stock. Stock does not move with trade, as in EV, so a route stays good; standing (plan 15) gates which rows of the table a crew can use.
3. **Crews.** Two crews trade by one leaving goods at the other's Landing Pad or Bay with a note, and the other leaving goods back, or by a drone carrying both legs. No escrow, no contract. A co-op server among friends does not need one.
4. **Exotics.** A short list (two in v1, plan 05) of resources with a use on the tech tree (plan 17) and no source but NPC stock and quest rewards. They are what makes a far sector worth the jump.
5. **Routes and drones.** A trade order is "carry X to base B, take back Y". A drone runs it on the day clock with the restrictions in plan 14; a ship runs it at session speed. The away log reports what came back.
6. **The map as price list.** A known NPC base shows its table at the map once a crew has docked there; a Telescope (Tier 3) reads it from afar. Nothing is hidden that a visit would show.

## Open

1. Whether NPC rates are per world seed or one table for all worlds.
2. Whether a crew's standing changes rates, or only unlocks rows.
3. Whether crews can post offers the way EV's mission computer posts jobs.
4. What stops a drone trade loop from being free surplus forever (EV answers this with cargo hold and distance only).

## Proposed

1. Per world seed, from a small table of rate shapes, so routes differ between worlds.
2. Unlocks rows only. Rates that move with standing are an economy; rows are a gate.
3. Not in v1. A note at a Pad is enough among friends.
4. Distance on the day clock, drone capacity, and threat on the route (plan 09). A drone loop is slow income, not free income.

## Depends on

- Plan 15 for standing and NPC bases.
- Plan 14 for drones.
- Plan 13 for Pads, Bays and pools.
- Plan 17 for what exotics do.

## Exit test

- In the S2 world: a ship docks at an NPC base, the rate table appears at the map, a trade of ore for an exotic lands in the station's pool.
- A drone running a two-leg trade route on the day clock while nobody is on, the return leg in the away log.
- Two crews on one world exchanging goods through a Landing Pad and notes.
