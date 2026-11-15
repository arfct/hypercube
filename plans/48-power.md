# Power

Amended 2026-11-10 ([64-evaluation-fixes.md](64-evaluation-fixes.md)): a Generator leaves a docked ship its fuel reserve, and a base whose crew is all offline draws nothing for its Core while nothing else on it draws, so an idle base burns no fuel while its crew is away.

Amended 2026-11-08 (issue 190): the Generator burns Coal, 1 per 60 s at full draw, and Carbon, 1 per 120 s, only when the grid holds no Coal.

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md) adds the Fabricator (4 U/s), Computer Mk.5 (10 U/s), and Reactor (20 U/s); renames the Chemistry Lab to Alembic. Mentions of the hub below are history (amended 2026-11-03).

How Power is made, stored and drawn on a grid, from Astroneer's units and Space Engineers' dispatch. This revises plan 32's "Power is never stored": batteries store it, as they do in both games. The blocks are in [47-blocks.md](47-blocks.md); every number here is mirrored in `game/sim/catalog.ts`.

## Summary

Power is counted in Astroneer's units: U stored, U/s flowing. Each grid adds up what its producers make and its consumers draw every tick. Solar panels go first, then batteries, then generators and reactors, which burn fuel only for the share they supply. Surplus charges batteries. When a grid is short after all of that, consumers go dark newest first until the rest are met (plan 23's rule). A docked ship and its base are one grid for Power, as they are for inventory (plan 32).

## Settled

- Units: U and U/s, as in Astroneer.
- A grid is a base, a ship, or a docked ship and its base together.
- Dispatch order, as in Space Engineers: solar, then batteries, then generators and reactors in the order they were welded.
- Fuel burns in proportion to the share of a fuelled producer's output that is drawn, so an idle Generator burns nothing.
- The Generator burns Coal as it is mined, and Carbon when the grid holds no Coal (plan 46, Coal), so the first fuel needs no refining. A Carbon lasts twice a Coal, since a Furnace makes it from two, so Coal a Furnace refines before the Generator takes it is not lost.
- Short Power darkens consumers newest weld first; a dark consumer pauses its batch and resumes when Power returns (plan 46).
- Fuel thrusters (Flight engine, Flight engine Mk2, Launch thrusters, Launch thrusters Mk2), the Kit, Pads, Storage, Cargo and armor draw nothing. The Ion thruster draws while it thrusts (Open 2, settled with plan 47's thrust and mass): it is a consumer like a machine, so a short grid darkens it newest weld first, and a dark Ion thruster gives no thrust.
- v1 as built: a docked ship's Cockpit battery joins its base's grid like any store; a base grid's burners take fuel from the base's pool first, then the docked ships' cargo. `POWER` is the demand served over the demand asked, so a grid with something dark reads less on the left. Away time steps the grids every 5 s, longer for long absences so there are never more than 2000 steps (`FAST_FORWARD_ECONOMY_DT`, `FAST_FORWARD_ECONOMY_STEPS`); the log line reads `🝥 FURNACE ON <GRID> WENT DARK AFTER 4M 0S`, once per machine per wake. A Drill's bonus counts the Drills lit on the tick before.

## Producers and stores

| Block | Makes | Stores | Charge and discharge | Fuel |
|---|---|---|---|---|
| Solar panel | 1 U/s × light | | | |
| Generator | 4 U/s | | | 1 Coal per 60 s, or 1 Carbon per 120 s, at full draw |
| Reactor | 20 U/s | | | 1 Lithium ingot per 600 s at full draw |
| Cockpit | | 10 U | 1 U/s | |
| Cockpit Mk.2 | | 10 U | 1 U/s | |
| Cockpit Mk.3 | | 10 U | 1 U/s | |
| Cockpit Mk.4 | | 10 U | 1 U/s | |
| Cockpit Mk.5 | | 10 U | 1 U/s | |
| Battery | | 50 U | 5 U/s | |
| Large battery | | 500 U | 25 U/s | |

Light is the inverse square of the grid's distance from its sector's star, against the distance of the sector's rim point (where the hub stood): `(rim distance / distance)²`, clamped to 0.25 to 2. A base at a planet uses the planet's distance. A grid in a lane makes no solar Power.

## Consumers

| Block | Draws while working |
|---|---|
| Furnace | 1 U/s |
| Alembic | 2 U/s |
| Fabricator | 4 U/s |
| Condenser | 1 U/s, while it draws gas |
| Refinery | 4 U/s |
| Foundry | 8 U/s |
| Drill | 1 U/s, while the ship mines |
| Ion thruster | 2 U/s, while the ship thrusts in space |
| Computer Mk.2 | 2 U/s, while it stands |
| Computer Mk.3 | 5 U/s, while it stands |
| Computer Mk.4 | 8 U/s, while it stands |
| Computer Mk.5 | 10 U/s, while it stands |

## The tick

For each grid, each tick of length dt:

1. Demand is the sum of the working consumers' draw.
2. Solar supplies first. Surplus charges the stores, each up to its charge rate, in weld order.
3. If demand is not met, the stores discharge, each up to its rate and its charge.
4. If demand is still not met, Generators and then Reactors supply, each burning fuel from the grid's inventory for the share it gives; one with no fuel gives nothing.
5. If demand is still not met, consumers are switched off newest weld first until the rest are met; the switched-off ones are dark this tick. A base's Core is the last to go: it is served before every other consumer (plan 50).
6. A base works at its Core's tier, or Mk.1 while its Core is dark: its consumers above that tier (a Refinery under a dark Computer Mk.2) are dark this tick too. Producers and stores never go dark this way, so a dark base can always power its Core back up.

Away time (plan 03) runs the same rule in steps of a few seconds, so a base left with a Generator and a bin of Coal burns through it and goes dark at the hour the log reports.

## What shows

- In structure view and at the ship level, the telemetry carries `POWER: 3/5 U/s` (supplied over demanded) and `STORED: 40/60 U`.
- A dark machine is drawn with its lines dimmed; its telemetry row reads `DARK`. A paused machine (plan 46's pause switch) draws nothing and is drawn the same way, its row reading `PAUSED`.
- The away log names a machine that went dark and when.

## Open

1. Day and night on surfaces (Astroneer's solar panels follow the sun).
2. Priorities a crew can set, beyond newest-first.
3. Wind (Astroneer's turbines) on planets with weather.

## Proposed

1. With plan 16's rotation of surfaces, not before.
2. Not in v1. Newest-first is predictable and the log names what went dark.
3. Not in v1.

## Depends on

- Plan 47 for the blocks, plan 46 for what machines do while powered, plan 32 for grids, plan 23 for darkness, plan 03 for away time.

## Exit test

- `scripts/check-catalog.mjs` matches these tables against `game/sim/catalog.ts`.
- A sim run: a base with one Solar panel at light 1 and a Furnace runs the Furnace continuously; with an Alembic added it is short 2 U/s and the Alembic, welded last, goes dark; with a Battery charged to 50 U both run for 25 s and the Alembic then goes dark.
- A Generator with 10 Coal supplying 2 U/s burns one Coal every two minutes and runs dry in 20 minutes.
- A ship docked at a base with a Solar panel runs its own Furnace on the base's Power.
