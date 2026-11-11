# Server and state

Amended 2026-11-10: identity is an account, not a device key. [45-accounts.md](45-accounts.md) settles sign-in by emailed code, Google or Apple, with a handle and no guests, and replaces Proposed 5 below. The event log and replay of Proposed 4 and the daily snapshot of Proposed 7 are not built: the state is a snapshot stored as a world value and one value per surface, with no backup ([64-evaluation-fixes.md](64-evaluation-fixes.md), Built and Settled). The exit tests that name a replay test, a device key and a week's dashboard numbers have not been run.

## Settled

- A new world builds no structure for its players: each new ship spawns as a rover at the home planet's landing site (plan 22, The ground start). Raising `RESET_EPOCH` starts every world fresh under new rules, keeping accounts.

- One persistent 2D universe on a server the group runs (page section 01).
- A sector is a seed plus a list of changes; the server stores seeds and changes, never terrain (section 04).
- Physics is authoritative on the server, predicted on clients (section 06).
- One JSON state format shared with exo*planets (section 02). v0's state is one JSON file (section 08).
- Cloudflare Durable Objects through PartyServer (plan 01).
- A world is alive only while someone is connected. On wake it fast-forwards through the time nobody was there. The away log reports what the fast-forward produced.
- Who sees which ship: your own ship always; another player's ship only while that player is signed in (an account owns the ship) and online. The rule is one function, `canSee` in `game/sim/account.ts`, which plan 50's access (a crew, a base's members) extends. The server does not send a viewer the ships it may not see: each state message carries only the visible ships, built per distinct visible set (today one set for everyone), while the sim keeps every ship, so docking, pads, orders and fast-forward treat a hidden ship exactly as before.
- Client versus server, thing by thing (your ship predicted from your stick and the shared sim step, bodies drawn at a client clock, everything else from the last state): [docs/netcode.md](../docs/netcode.md).

![Fig. S1. A world is awake while someone is connected and fast-forwards on wake](img/server.svg)

## Open

1. Page question 06, server language: TypeScript so client and server share the sim, or Kotlin on the JVM with a client against its JSON. Plan 02 argues the Worker constraint settles this for TypeScript; spike S1 tests it.
2. One Durable Object per world or per sector. A world is one object's clock and one object's cost; a sector per object scales but splits the clock.
3. How fast-forward on wake is computed, and its cost for a long absence (spike S2).
4. The state format: snapshot, event log, or both; what a "change" to a sector is; how components are stored (plan 21).
5. Identity (spike S7): a shared link and a name, or accounts. Plan 45 proposes accounts by email code, with guests kept.
6. Page question 08: whether exo*planets reads the same server.
7. Backups and resets: "retire a world, start a new seed" (section 02).

## Proposed

1. TypeScript. Reopened only by S1 failing.
2. One object per world in v0 and v0.5, holding every visited sector. Per-sector objects are a v1 question answered by S2's cost numbers and by how many sectors a crew visits.
3. Fast-forward is analytic where it can be and ticked only where it must. Orbits are closed-form in time, an Extractor's output is rate × elapsed, an Autopilot order has a known arrival time, so most of a sleeping world is computed in one step whatever the absence. Only encounters (a threat at a base, a ship arriving at ore) need ticks, and those run at a coarse step inside the 30 s CPU limit. Arithmetic on why: a three-day absence is 259,200 s, which at 60 ticks a second is 15,552,000 ticks; a fast-forward that replays ticks does not fit a request. S2 measures the gap between the analytic result and a ticked one.
4. Both: an append-only event log (orders, welds, arrivals, hits) and a snapshot every N events. A sector's change list is the subset of events that touch it. Replay from the log must reproduce the snapshot (S5). Components by content hash.
5. A world is a link with a secret; a player is a name chosen on first connect plus a key the device generates and keeps. No passwords, no email. A lost device means asking a crewmate to re-admit the name. Accounts are a v1 question if the group wants more than one world or a phone and a desktop as the same person.
6. Yes, read-only: exo*planets reads sectors and bodies and writes nothing in v1. Its own daily turn stays in its own server.
7. The snapshot is the backup: a JSON file in R2 every day, keyed by world and date. A reset is a new world object with a new seed and the old one left readable.

## Depends on

- Plan 01 spikes S1, S2, S5, S7.
- Plan 10 for what a sector is.

## Exit test

- S5's schema in the repo, and the replay test passing.
- A world running on the group's Cloudflare account with two players over a week, its dashboard numbers recorded in this file.
- A device key lost and the name re-admitted by a crewmate, in the S2 world.
- The decision records from S2 and S7 replacing proposals 3 and 5.
