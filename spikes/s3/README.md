# S3: which answer to the two clocks is playable?

Status: written. A switch skeleton with the three clock modes as pure functions and a test that runs each for 600 simulated seconds. No play session yet.

## Question

The page's question 01: when one player pilots in real time and another is at the map where days pass in minutes, which clock does the world keep? Three options: a small world at wall clock; one global speed that drops to real time while anyone pilots; a piloted encounter as its own instance while the map waits.

## Exit test (plan 01)

Two people play each option for ten minutes with one piloting and one at the map. Notes per option on what broke. A decision record.

## What it settles

Page question 01 and plan 13 (flight and clocks), together with S8. The mode chosen fixes what the server's tick loop is (one clock per world, or an encounter object with its own clock) and so feeds S2's per-world cost and plan 03's open item 2.

## The three modes, as functions

`clocks.mjs` keeps a toy state `{ mapTime, encounterTime, piloting }` and advances it one real-time step at a time:

| Mode | Map clock | Pilot clock | What the map player sees while someone pilots |
|---|---|---|---|
| `wall` | real time | real time | Nothing changes; the map is slow always |
| `global` | 60x, 1x while anyone pilots | real time | The map freezes to real time |
| `instance` | 60x always | real time, in its own instance | The map runs on; the encounter is a side room |

`MAP_SPEED` is 60: an hour of map time a minute. The test (`node --test spikes/s3/clocks.test.mjs`) runs each for 600 real seconds with piloting on from 100 to 300 and checks the arithmetic: `wall` reaches 600, `global` reaches 400 × 60 + 200 = 24,200, `instance` reaches 36,000 on the map and 200 in the encounter.

## Build plan

1. `spikes/s3/clocks.mjs` (done): the modes as pure functions.
2. `spikes/s3/clocks.test.mjs` (done): 600 s of each.
3. `spikes/s3/index.html`: the S4 scene with two roles behind a `?role=pilot` or `?role=map` query, a `?clock=wall|global|instance` switch, a ship under keyboard or touch control for the pilot, and an order queue for the map player. Both tabs share one S2-style world (`spikes/s2` with the S1 sim in place of the toy) so the clock is the server's, not the tab's.
4. `spikes/s2/src/index.ts`: a `clock` field on the world and the three policies in the tick loop; `instance` spawns a second Durable Object for the encounter and the map world reads its result when it ends.
5. `spikes/s3/notes.md`: per mode, two players, ten minutes, the pilot's notes and the map player's notes, and what broke. The session is run with S8's relay at 100 ms so the notes are not about a LAN.
6. `spikes/s3/decision.md`: the record, in the plan set's decision shape (options as their advocates would argue, a table, a proposal, reopen conditions).

## Not verified

- Whether 60x is the right map speed; plan 13 may set it.
- Whether `instance` can end cleanly when the pilot disconnects mid-encounter (S2's hibernation rule says the encounter object sleeps and fast-forwards; an encounter has no closed form, so it ends or it is abandoned).
- Everything in the exit test: no session has been played.
