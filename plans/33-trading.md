# Trading

Revised 2026-10-31: NPC bases, their tables and the exotics are [49-npc-bases.md](49-npc-bases.md); how a trade is made and the standing gate are settled below.

Amended with the first build (v1, `game/sim/trade.ts`): until jobs exist (plan 34), standing is earned by trading. Every trade at a base raises the trader's standing there by one, to 10, and standing both opens rows and lowers what a row takes by 5% a point, rounded up, never under 1. This reverses proposal 2 below (rows only): the group asked for standing that improves rates, and with no jobs, trading is the only way to earn it. Standing is per player (the ship's name) per base. Player-set prices at a base's Core Mk.3 (plan 50) are not built and need their own plan.

## Summary

Trading is how a crew gets exotics, the resources it cannot mine or fabricate, and how it turns a surplus into what it lacks. There is no cash: every trade is goods for goods at a rate the other side sets. NPC bases trade from a fixed stock at fixed rates, in Escape Velocity's manner where a world's prices never move; other crews trade whatever they agree. Drones can run a trade the same way they run a haul, on the day clock.

This plan does not cover quests that pay in goods (plan 34) or what exotics are used for (plan 35).

## How Escape Velocity did it

From the same archive ([mechanics](https://escapevelocity.neocities.org/ev/mechanics)): 60 of 108 worlds run a commodity exchange in six goods (food, industrial goods, medical supplies, luxury goods, metal, equipment). Each world holds each good at one of three fixed levels, low, medium or high, and "prices do not move when you trade, so a good route stays good forever; the only limits are your cargo hold and how far you are willing to fly." Trade is a loop beside missions, and the two feed the same wallet.

What this buys EV: a map that is also a price list, routes a player can learn and tell others, and no economy to simulate. The assumption it relies on is a single-player wallet; here the wallet is gone and the crew's pool is what it holds.

## The model

1. **No cash.** A trade is an exchange of goods at a rate: N of this for M of that. The rate is the seller's.
2. **NPC bases.** Each has a trade table of four to six rows fixed by the sector's seed from five shapes (Staple, Swap, Composite, Exotic, Buy-back), and the rates never move, as in EV, so a route stays good. What one is, where it sits and its table's shapes are [49-npc-bases.md](49-npc-bases.md).
3. **Standing opens rows.** A row carries a standing from 0 to 10; a crew sees every row and can take those its standing at that base reaches. Standing is earned by jobs (plan 34), never by trading, so a crew cannot buy its way to an exotic.
4. **Making a trade.** Docked at an NPC base's Pad, the Trade row (in More, and the second action while docked there, plan 44) shows the table. Taking a row once takes its goods from the ship's cargo and puts what it gives into the cargo; the NPC base's pool never joins the ship's (plan 49). A shortfall or a full cargo refuses it the way a weld is refused: `NEED 6 STEEL, HAVE 2`, `CARGO FULL`. A row is taken as many times as the cargo allows; the Exotic row at most 2 times a crew per day of world time.
5. **Crews.** Two crews trade by one leaving goods at the other's Landing Pad or Bay with a note, and the other leaving goods back, or by a drone carrying both legs. No escrow, no contract. A co-op server among friends does not need one.
6. **Exotics.** Three in v1: the Isotope (rim Depots), the Lattice (middle Works) and the Culture (quest rewards only), with their uses in plan 49's table. They are what makes a far sector worth the jump.
7. **Routes and drones.** A trade order is "carry X to base B, take row N back". A drone runs it as a standing order on the day clock (plan 17); a ship runs it at session speed. The away log reports what came back: `TRADE: KESSLER DEPOT TOOK 12 STEEL, GAVE 2 ISOTOPE.`
8. **The map as price list.** A known NPC base shows its table in the telemetry once a crew has docked there; a Beacon (R5, plan 36) reads a region's tables from afar. Nothing is hidden that a visit would show.

## Open

1. Whether NPC rates are per world seed or one table for all worlds.
2. Whether a crew's standing changes rates, or only unlocks rows.
3. Whether crews can post offers the way EV's mission computer posts jobs.
4. What stops a drone trade loop from being free surplus forever (EV answers this with cargo hold and distance only).

## Proposed

1. Per world seed, from plan 49's five shapes, so routes differ between worlds.
2. Superseded by the amendment above: both. Standing opens rows and lowers what they take, 5% a point; a row's rate otherwise never moves.
3. Not in v1. A note at a Pad is enough among friends.
4. Distance on the day clock, drone capacity, threat on the route (plan 40), and the Exotic row's daily cap. A drone loop is slow income, not free income.

## Depends on

- Plan 49 for NPC bases, their tables and the exotics.
- Plan 34 for standing and jobs.
- Plan 17 for drones and standing orders; plan 31 for drone rates.
- Plan 32 for Pads, Bays and pools.
- Plan 35 and 36 for what exotics do.

## Exit test

- In a running world: a ship docks at an NPC base, the rate table appears in the telemetry, a trade of Steel for an Isotope lands in its cargo and is welded into a Foundry at the home base.
- The same crew refused the Exotic row at standing 2 with the reason named, and allowed at 3 after a job.
- A drone running a two-leg trade route on the day clock while nobody is on, the return leg in the away log.
- Two crews on one world exchanging goods through a Landing Pad and notes.
