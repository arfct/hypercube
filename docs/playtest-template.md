# Playtest log

One record per playtest session, filled in by whoever ran it, so a number in the catalogs changes because of something seen in play rather than a guess. Plan 36's exit test, plan 40's damage and hazard numbers and plan 31's rates all say "a proposal until a playthrough"; this is the playthrough's record. Copy the template into `docs/playtests/<date>-<world>.md`, one file per session.

## What to record

| Field | What goes in it | Why |
|---|---|---|
| Date and build | the day, and the `main` commit the Worker ran | a number tuned against the wrong build is noise |
| World seed | the `/w/<id>` of the world, so the seed can be replayed | the same seed replays the same ores and distances |
| Home planet type | terran, arid, tundra or exotic, and its moon's type (plan 16) | plan 36's hands differ by home type |
| Players | how many, and whether each had played before (handles only, no names) | a first-timer's ten minutes are the ones that matter |
| Wall-clock time at each rung | minutes from the first connect to the first weld of a Furnace (R1), a Chemistry Lab (R2), a Refinery (R3), a Reactor | plan 36's staging table, line by line |
| Ore mined per kind | the count of each raw mined by hand, and by Extractor where one ran | which ores the climb really needed, against plan 47's costs |
| Waiting on the Crucible or a machine | minutes spent with nothing to do while the Crucible or a Furnace finished a batch | the Crucible's 3 to 1 and 10 s are meant to be the first chore a Furnace removes |
| Power shortfalls | each `WENT DARK` line, with the machine and the minute | plan 48's numbers against what a crew actually welds |
| First trip off the home planet | the minute, the destination, and what it was for | plan 36 expects it to be the moon, for Tungsten ore |
| What the player tried and could not do | each refusal string seen (`NEED 2 CERAMIC, HAVE 0`, `CARGO FULL`, `NO ANTIGRAVITY FIELD`) and each thing tried that the game has no verb for | the gaps a plan does not know about |
| Notes | anything else: confusion, a toast nobody read, a number that felt wrong | |
| Proposed changes | each number the session suggests changing, as old, new and the evidence | the input to the next catalog PR (below) |

Record minutes from the session's first connect, from the telemetry or a stopwatch. A session that stops before R1 is still a record.

## The template

```
DATE:          2026-11-02
BUILD:         <main commit>
WORLD:         /w/<id>
HOME:          terran (moon: terran moon)
PLAYERS:       2 (1 new)

STAGE TIMES (minutes from first connect; plan 36)
  S1 FURNACE:          
  S2 COMPUTER MK.2:    
  S3 COMPUTER MK.3:    
  S4 COMPUTER MK.4:    
  S5 COMPUTER MK.5:    
  WARP:                

ORE MINED (by hand / by Extractor)
  ALUMINUM ORE:   /
  CLAY:           /
  QUARTZ:         /
  GRAPHITE:       /
  <home ores>:    /

WAITING ON THE CRUCIBLE OR A MACHINE (minutes, what):
POWER SHORTFALLS (minute, machine):
FIRST TRIP OFF HOME (minute, where, for what):
TRIED AND COULD NOT (refusal or missing verb):
NOTES:

PROPOSED CHANGES (table, row, old -> new, evidence):
```

## A worked example: the Furnace in under ten minutes

Plan 36's pacing proposal (proposal 5) predicts the first rung. This row is the prediction written in the log's own fields, so the first real session has something to be compared against; it is not a measured session.

| Field | Predicted by plan 36 | How it is reached |
|---|---|---|
| R1 Furnace | under 10 minutes | the Furnace costs 3 Aluminum ingot and 2 Ceramic (plan 47) |
| Ore mined by hand | 9 Aluminum ore, 6 Clay | at the Crucible's 3 to 1 (plan 46), 15 raw, which the starter ship's 20 holds |
| Time mining | about 30 s | 15 ore at one per 2 s (`HAND_SCOOP_PERIOD` in `game/sim/constants.ts`) |
| Waiting on the Crucible | about 50 s, mostly overlapping the mining | 5 batches of 10 s, run while the ship mines and flies |
| Welding | two figure trips | 5 units of material at 4 a trip (`FIGURE_LOAD`) |
| The rest of the ten minutes | descending, finding the fields, opening the ship level or founding a base, picking the Furnace | the margin the target leaves for a first-timer |
| R2 | end of a first hour | the moon trip for Tungsten ore |
| R3 | a first evening | Iron ore from another planet |

A real session that welds the Furnace at 4 minutes says the margin is wide and the Crucible is not yet a chore; one at 15 minutes says where the time went in its waiting and could-not lines, and the proposed change follows from that.

## A worked example: the scripted climb to the first warp

`game/scripts/progression-path.mjs` plays the whole climb headless with a crew of three (plan 36, The scripted climb) and prints each stage's sim time; `npm run climb` in `game/` runs six seeds. It is a bot, so it never hesitates, misreads the picker or explores; a human crew's log is compared against it to see where people spend the time the bot does not. Seed ci, on plan 36's five stages:

| Field | The scripted crew (seed ci, 6-face home) | How it is reached |
|---|---|---|
| Base founded | 0h00m01s | the leader founds on the landing face as a rover |
| S1 Furnace, Thrusters, Alembic | 0h04m06s, 0h08m15s, 0h08m23s | Stone, Resin, Copper and Quartz from the landing face, refined by the Kits |
| S2 Computer Mk.2 | 0h16m05s | Gold from the Alembic |
| S2 Flight, Launch thrusters | 0h18m08s, 0h22m04s | Aluminum, Zinc and Lead ore across the face edges (plan 55) |
| S3 Computer Mk.3, Orbital thrusters, Fabricator | 0h39m53s, 0h44m56s, 0h50m57s | Tungsten, Titanium and Silver ore from the home moon |
| S4 Computer Mk.4, Thrusters Mk3 | 1h06m47s, 1h09m52s | the Fabricator's Titanium ingot |
| First exotic, S5 Computer Mk.5 | 1h12m24s, 1h22m26s | Lithium ore from another planet; Isotope traded at the home Depot |
| S5 Reactor, Foundry | 1h29m32s, 1h50m12s | |
| Warp drive, then the warp | 2h09m02s, 2h10m06s | the lane to the nearest neighbour |
| The six seeds | warp at 2h06m (c), 2h10m (ci), 2h12m (a), 2h14m (b), 2h33m (climb), 2h55m (d) | plan 36's target is 2 to 3 hours |

A human crew that warps at 4 hours with the same stages spaced like these has the climb's shape right and its numbers long; one stuck on a stage the bot passed in minutes points at a missing explanation, not a cost.

## How a tuned number goes back

1. **Write the session down first.** The log file is committed with the PR that changes the number, and the PR body cites it by file name.
2. **Catalog numbers change in two places at once.** Costs, yields, batch times, Power, capacity and unlocks live in the tables of plans 46, 47 and 48 and in `game/sim/catalog.ts`. Edit the plan's row and the matching entry in the same PR; `node game/scripts/check-catalog.mjs` (part of `npm run check` in `game/` and of CI's game-check job) parses the plan tables and fails while the two differ.
3. **Other constants** live in `game/sim/constants.ts` (hand mining's `HAND_SCOOP_PERIOD`, the figure's `FIGURE_LOAD` and range, the Extractor's `ORE_PER_RICHNESS_PER_SECOND`). Change the constant and the plan that states it (plan 14 for the figure, plan 31 for mining) in the same PR, since no script checks those.
4. **Plan numbers with no code yet** (plan 36's staging, plan 40's hit points and hazards, plan 17's drone rates) are edited in the plan, with the proposal's text changed from "proposed" to the tuned value and the session cited.
5. **One change per number per session.** If two sessions disagree, the next session decides; a number is not averaged across home types, because plan 36 expects them to differ.
