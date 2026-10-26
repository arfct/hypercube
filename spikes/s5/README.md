# S5: what is a sector on disk?

Status: written. A draft JSON schema and a replay-test skeleton with a stand-in reducer; the sizes in the exit test need S1's sim.

## Question

The JSON state format for a world: seed, append-only event log, snapshot. A sector is a seed plus the subset of events that touch it, never terrain. Can a session of building and flying be written as a log, reloaded from the log, and reloaded from a snapshot, to the same state?

## Exit test (plan 01)

A JSON schema in the repo. A replay test: log replay and snapshot load produce identical state. The size of one hour of two players' play, in bytes.

## What it settles

Plan 03 open item 4 and its proposal 4 (log plus snapshot every N events, components by content hash). The schema also pins what an event is for the away log (plan 15) and what a change to a sector is (page section 04).

## The draft schema

`state.schema.json` (draft 2020-12). Top level: `format`, `world`, `events`, optional `snapshot`. Definitions: `world` (id, seed, epoch, sim version, players), `player`, `sector` (coords, seed, bodies as a cache, grids), `body` (kind, side in cells, orbit as parent, radius, period, phase, so position is closed form in t), `grid` (ship, base, station or wreck; where it is as one of surface, orbit or space; blocks; components by hash), `block` (cell, kind, dir, profile, material, module), `ship` (an alias of grid), `order` (kind, target, issued, eta), `event` (dense `seq`, sim `t`, kind, by, sector, data), `snapshot` (atSeq, t, sectors, orders, bytes).

Choices made in the draft, all open to the group:

- Times are sim seconds from the world's epoch, not wall time; the wall clock appears once, as `world.epoch`.
- An order carries its `eta` so fast-forward (S2) completes it without ticking.
- Events are the only thing written during play; sectors in a snapshot are a fold of events over the seed.
- Bodies are in the snapshot as a cache and could be dropped; the seed regenerates them.

## The replay test

`node --test spikes/s5/replay.test.mjs`. A five-event session (two placements, an order, a grind, an arrival) is replayed from the seed; a snapshot is taken after event 2; the remaining events are applied to the snapshot; the two states must be deep-equal. The reducer in the test is a stand-in that only knows those five kinds. One `todo` test holds the size measurement.

## Build plan

1. `spikes/s5/state.schema.json` (done, draft).
2. `spikes/s5/replay.test.mjs` (done, skeleton).
3. Replace the stand-in `apply` and `generate` with S1's sim (`spikes/s1`): generation from the seed, the sim's order and arrival events, building as block events.
4. `spikes/s5/record.mjs`: a client of the S2 world that writes every event it receives to `spikes/s5/sessions/<date>.json`, validated against the schema with `ajv` (`npm install ajv` inside `spikes/s5`).
5. Two players for an hour on the S2 world; the log and a snapshot at the end; `wc -c` of both in the README, and the event count, so bytes per event and per minute are known.
6. Snapshot cadence: from the measured sizes, pick N so a snapshot plus the tail of the log stays under one Durable Object storage value (128 KiB per key on the SQLite backend) or is split by sector.

## Not verified

- Every size figure: nothing has been recorded.
- Whether `grid.where` as a `oneOf` survives a validator; the test only checks required keys.
- Whether components by hash belong here or in plan 21's format.
- The event kinds list is a guess at the sim's vocabulary.
