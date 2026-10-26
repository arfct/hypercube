# S2: what does one world cost, and does fast-forward work?

Status: measured (one run of 12 minutes; the day-long dashboard numbers come in the morning).

## Question

A world is alive only while someone is connected and fast-forwards on wake (plan 03). Two things to learn on a running Durable Object: what a world costs in requests and duration under each tick policy, and whether a closed-form fast-forward lands on the same state as a world that ticked the whole time.

## What was built

One Worker, `exo-space-s2`, with two SQLite-backed Durable Object classes on `partyserver` 0.5.10, deployed to the Artifact Cloudflare account (`wrangler.jsonc` carries the account id; migration `v1` with `new_sqlite_classes`).

- `src/sim.mjs`: a toy sim shared by both classes and by the driver. One body on a 600 s circular orbit, one ship flying a loop of four waypoints at 2 units/s (legs of 400, 300, 400, 300 s), arrivals logged. `tick()` advances one second; `fastForward(state, elapsed)` is the closed form: angle = rate × elapsed, every order whose ETA passed completes at its ETA and the next leg starts from there.
- `WorldA` (never hibernates): a Durable Object alarm every 1 s while nobody is connected, a `setInterval` while a socket is open. Each wake ticks until sim time equals whole seconds since the epoch, so a late alarm catches up rather than drifting.
- `WorldB` (`static options = { hibernate: true }`): ticks by interval only while a socket is open. On the last disconnect it stores the state and the time. On the next connect it fast-forwards in closed form, stores, and sends the connection a `hello` with the elapsed seconds and the log lines the fast-forward produced.
- Both: `GET /parties/world-{a,b}/<name>/status` (tick count, sim time, last wake, wakes, alarms, elapsed handled, connections, state, log; WorldB adds `projected`, what closed form gives right now, when asleep), `POST .../reset?epoch=`, `POST .../stop` (WorldA, ends the alarm loop), `GET .../bench?ticks=N` (replays N ticks on a copy; the object's clock is frozen during a request, so the cost is measured by round trip), and a WebSocket at `/parties/world-{a,b}/<name>` that broadcasts a `tick` line a second.
- `drive.mjs`: resets both worlds to one epoch, opens two WebSocket clients on each for 60 s, disconnects, waits 600 s (one status poll at the midpoint), reconnects one client to each, compares the two states, runs the replay benchmark, and writes every status JSON with wall times to `results/<run>.json`.
- `analytics.mjs`: the Durable Objects request and duration counts per namespace and object from Cloudflare's GraphQL analytics API. `tail-summary.mjs`: outcomes and alarm wall times from `wrangler tail`.

## How to run

```
cd spikes/s2 && npm install
npx wrangler deploy                                   # logged in as the Artifact account
node drive.mjs https://exo-space-s2.arfct.workers.dev <run-name> 60 600
node analytics.mjs 2026-10-26 2026-10-27              # UTC days
node tail-summary.mjs 90
curl -X POST https://exo-space-s2.arfct.workers.dev/parties/world-a/<run-name>/stop
```

`npx wrangler dev` serves the same worker at `http://localhost:8787`; `drive.mjs http://localhost:8787 local 10 20` runs a short version against it.

## Result

Deployed worker: https://exo-space-s2.arfct.workers.dev. Run `overnight-2026-10-26`, epoch 2026-10-26T05:41:11.494Z, driven from a Mac in the Pacific time zone reaching the SEA colo; full record in `results/overnight-2026-10-26.json`. All times UTC.

### Both worlds, same wall time

| Moment | WorldA (ticked) | WorldB (hibernating) |
|---|---|---|
| 05:41:13, first connect | hello in 116 ms and 120 ms | hello in 151 ms (fast-forwarded 2 s) and 212 ms |
| 05:42:15, 60 s connected | t = 63, ship (126, 0), angle 0.6597 | t = 63, ship (126, 0), angle 0.6597 |
| 05:42:15, disconnect | interval stopped, alarm set | state and `sleptAt` stored; object evicted |
| 05:47:27, midpoint poll | t = 363 at wall 363.9 s; 298 alarms, 301 alarm ticks, largest catch-up 3 ticks | asleep with t = 63; `projected` t = 375, ship (750, 0); the cold HTTP wake took 12,409 ms this once (three later cold wakes: 486, 415, 302 ms; warm 146 ms) |
| 05:52:28, reconnect after 612 s absent | hello in 188 ms; caught up 0 ticks; the instance had restarted at 05:48:08 and kept its alarm loop | hello in 298 ms; `elapsed: 612`, one log line `{t: 400, event: arrive, leg 0, at (800, 0)}` |
| 05:52:31, compare | t = 679, ship (800, 558), angle 0.827286065445327, 1 arrival | t = 679, ship (800, 558), angle 0.8272860654453122, 1 arrival |

Difference after the same elapsed time: sim time 0 s, ship 0 units, orbit angle 1.5e-14 rad (one tick is 0.0105 rad). Both logs hold the same arrival line. The ticked world and the closed-form world agree to floating point.

### Wake time for WorldB

298 ms from `new WebSocket()` to the `hello` frame after 612 s away, measured at the client; the server's fast-forward is one closed-form step and does not register on the object's frozen clock. The HTTP cold wake (object evicted, storage read, status) was 302 to 486 ms in three samples and 12.4 s in one, which is not understood.

### Tick-replay cost, measured and extrapolated

`bench` on WorldB at 05:52:32: 100,000 ticks in a 78 ms round trip, 1,000,000 in 129 ms, status baseline 43 ms. That is 56.5 ns per tick inside the Durable Object (26.4 ns in Node on an Apple M4). Extrapolated for the toy sim:

| Absence | Ticks at 1 Hz | Replay in the object | Ticks at 60 Hz | Replay in the object |
|---|---|---|---|---|
| 1 h | 3,600 | 0.2 ms | 216,000 | 12 ms |
| 24 h | 86,400 | 4.9 ms | 5,184,000 | 293 ms |
| 72 h | 259,200 | 14.6 ms | 15,552,000 | 878 ms |

The closed form is independent of absence: one orbit multiply and one loop over completed legs (two for 612 s). For this toy, a 72 h tick replay also fits a request with room to spare; plan 03's arithmetic (15.5 million ticks do not fit 30 s of CPU) holds once a tick costs more than about 2 µs, which Landroid's gravity over every body and ship will. S1's sim should be put through the same `bench` route before proposal 3 is called settled.

### Requests and duration, from the analytics API

Pulled 06:06 UTC with `analytics.mjs`, which the wrangler OAuth token on this machine is allowed to call (no separate API token needed). The analytics lag the objects by a few minutes and the day is not over. Three WorldA objects were looping (two smoke runs and the overnight run), separable by object id.

| Object | Requests | Of which alarms | Errors | Active time | Duration |
|---|---|---|---|---|---|
| WorldA `0ebe5595` (overnight run, 25 min old, 70 s of it connected) | 1,411 | 1,398 | 24 | 457 s | 58.5 GB-s |
| WorldA `4279217b` (smoke, 27 min, alarm loop only) | 1,533 | 1,524 | 10 | 265 s | 33.9 GB-s |
| WorldB `27dc0c07` (overnight run) | 21 | 0 (18 http, 3 hibernation) | 3 | 72 s | 9.2 GB-s |

`wrangler tail` over 3 minutes at 05:58: 137 alarm invocations `ok`, 1 `canceled`, wall time per alarm median 34 ms, max 1,492 ms. The `errors` column in the analytics is of the same order as the canceled alarms and is not yet explained; no exception appeared in the tail.

Per day, from these rates:

| Policy | Requests a day | Duration a day | Against the free plan (100,000 requests, 13,000 GB-s) |
|---|---|---|---|
| WorldA, alarm every 1 s, nobody connected | 86,400 (docs; measured 1 per second) | 0.19 to 0.33 s active per alarm (overnight object: (457 − 70) / 1,398; smoke object: 265 / 1,524), so 2,100 to 3,600 GB-s | Fits, with 14% of the request budget left for players |
| WorldA, someone connected all day | 86,400 plus 20:1 inbound messages | 86,400 s × 0.128 = 11,059 GB-s (plan 01's figure; the object is awake throughout) | Fits once |
| WorldB, nobody connected | 0 | 0 | Free |
| WorldB, someone connected all day | Connections plus 20:1 inbound messages | 11,059 GB-s while connected (the interval keeps it awake; hibernation only helps while idle) | Fits once |

The alarm policy costs requests, not duration: an alarm wakes the object for tens of milliseconds, not the whole second. The hibernating policy costs nothing while empty, and the same as the alarm policy while someone is on. The difference that matters is the request count: 86,400 a day for alarms against zero.

### Behaviour worth knowing

- A deploy did not restart the WorldA objects in their alarm loops; they kept serving the old code (the `stop` route 404ed on them) while a fresh object got the new version. The loop survives deploys and instance restarts (`wakes` went 1 to 3 over 25 minutes with no gap in ticks).
- WorldB was evicted within seconds of its last disconnect each time (`wakes` incremented at every reconnect and at the midpoint poll).
- The alarm fired late by up to 3 s at least once (`maxCatchUp: 3`); the catch-up loop kept sim time equal to wall time.

## Answer

Fast-forward works: after 612 s away, the closed-form world and the ticked world hold the same state and the same log line, to 1.5e-14 rad. Wake is under 300 ms at the client and the fast-forward itself is not measurable. On cost, a hibernating world is free while empty, and an alarm-ticked world spends 86,400 requests a day to be awake for between 3% (the tail's wall time per alarm) and 30% (the analytics' active time) of the day. For the toy sim a tick replay would also fit any absence; the real sim decides whether that stays true, and plan 03's rule (closed form where possible, ticks only for encounters) is the safe default either way. Proposal 3 of plan 03 stands; its arithmetic should quote this spike's per-tick number once S1's sim replaces the toy.

## Not verified

- A full day's dashboard numbers. WorldA `overnight-2026-10-26` is left looping; run `node analytics.mjs 2026-10-26 2026-10-27` in the morning and replace the table above, then `POST .../stop` it.
- The one 12.4 s cold wake and the `errors` counts in the analytics.
- Wake time after 1 h, 24 h and 72 h is extrapolated from the per-tick cost and the one 612 s wake, not measured; the closed form has no term in elapsed time, so the number to watch is the object's cold start, not the sim.
- The two 60 s clients were the same process; two browsers on two networks were not used.
- Whether a `setInterval` keeps a hibernating object from hibernating under memory pressure; if it were evicted while connected, WorldB would stop ticking until the next message (the status would show `ticks` behind `wallSinceEpoch`). Not seen in this run.
- Cost of the sim itself: the toy tick is a few floating point operations.
