# Crews

Written 2026-11-08. Today "crew" is derived: a ship is crew on every base whose access names it (plan 23), and anything per crew (fog, standing, the goals track, plan 56's Data pool) is kept per ship or per base and joined through `crewmatesOf` at read time. Five systems now key on the same derived set, and plan 56 adds a sixth that spends from it. This plan makes the crew a record in the world state and moves those things onto it. It amends plan 23's access model: a base belongs to a crew, not to a ship.

## Summary

A crew is a named group of ships with one record: its starter planet, its members, its bases, its Data and what it has learned, its standing at every NPC base, what it has seen of every surface, and the sectors it has visited. Every crew has a starter planet of its own, and a new ship lands on its crew's. A ship that arrives by invite joins the inviter's crew and so its planet; a ship that arrives without one joins the world's default crew, which for now is the only one, so today everyone lands on one planet. A base's owner is its crew; the per-base roles stay for visitors and for opening a base to all.

## Settled

1. **One crew per ship, one starter planet per crew.** `state.crews[crewId] = { id, name, founder, home: { sector, body, face, site }, members: shipId[], data, known, firsts, standing, visited, foundedAt }`; `ship.crew` is the id. A ship is in exactly one crew at a time. The world is made with one crew, the default, whose home is the home planet of plan 22's ground start; `state.defaultCrew` names it.
2. **Arrival.** A new ship with an invite code joins that crew and spawns at its home's landing site; without one it joins the default crew. Making a second crew is a later message (`newcrew`), which picks an unused terran planet for its home (plan 41's generator at the rim, a sector away from every other crew's) and lays its landing site as plan 22 does; until it exists, every ship without an invite is in the default crew.
3. **A base belongs to a crew.** `access.owner` becomes `access.crew`; every member of the crew is crew at every base it owns. Per-base `members` keep only visitors and ships from other crews given crew role at this base without joining; `open` stays.
4. **Joining moves a ship.** The invite link (`join`) and the Add row take a ship already in the world out of its crew into the inviter's; its ship is moved to the new crew's landing site if it is not already in that crew's reach, its cargo kept. Nothing merges: Data, standing and fog of the crew left stay with it. Leaving (`leave`) is not in v1; a ship stays in its crew until invited to another.
5. **What lives on the crew:** Data, known blocks and firsts (plan 56), standing per NPC base (plans 33 and 34, today per ship name), fog per surface (plan 54, today per ship and unioned), visited sectors and the discovered map (plan 41, today per world), the blueprint flags (plan 34). A base's pile, Power and log stay on the base; a ship's cargo, orders and unread Data stay on the ship.
6. **Goals stay per player** (plan 56, Decided 5), completing from the sim's state.
7. **Names.** The default crew is named for its home planet; a later crew by its founder's handle, until renamed in the Core panel (`crewname {text}`, the same cleaning as a base name); the crew panel's header reads `CREW <NAME>: <N> ONLINE`. The founder sets the name and access; the default crew's founder is the first ship to arrive.
8. **Visibility.** `canSee`'s crewmate case reads `ship.crew` instead of `crewmatesOf`.

## What changes in the code

1. `game/sim/crew.ts`: the record, `crewOf(ship)`, `defaultCrew`, `join`, `rename`, the home read by `home.ts` for spawn and by `goals.ts` for the first steps; the state version adds `crews`, `defaultCrew` and `ship.crew`. `newcrew` is listed and not built in v1.
2. `access.ts`: `owner` becomes `crew`; `roleOf` reads the crew first, then members, then open; `crewmatesOf` reads the crew's members. Refusals keep their words (`ONLY <CREW> SETS ACCESS` replaces the owner's name).
3. `trade.ts` and `jobs.ts`: standing keyed by crew id; `fog.ts`: revealed keyed by crew id, `fogOwner` returns it; `galaxy.ts`: visited per crew, with the world's visited set kept as the union for sector generation; `research.ts` (plan 56): the pool is the crew's record and nothing is summed.
4. Migration: every ship into the default crew, its home the world's home planet; every base to that crew; standing, fog and known unioned from the ship keys; `unlocked` seeded as known.
5. The Core panel's members list becomes the crew list with the base's visitors under it; the crew panel's header.
6. `agent.ts`: the agent flies its player's ship, so it is in its player's crew (plan 53, amended 2026-11-10); `status` carries the crew.
7. `scripts/crew-path.mjs` in `npm test`: two ships arriving without invites in one crew on one planet, a second crew made by the test's own `newCrew` call with a home elsewhere, an invite moving a ship to it and its landing site, standing and fog following the crew, the migration run twice.

## Open

1. Whether a ship may be in more than one crew. Proposed: no; plan 56's "pools across" is met by moving into one crew, and a second membership brings back every join-at-read-time rule this plan removes. **Not in v1** (2026-11-10, plan 64).
2. Whether a crew can hold a base in another crew's name (an alliance). Proposed: not in v1; a base given crew role per base (Settled 3) covers two crews sharing a station. **Not in v1** (2026-11-10, plan 64).
3. Who may make a second crew, and whether a ship leaves one. Proposed: the world's admin (plan 03's worlds and admin), and no leaving, until a second crew is wanted. **Not in v1** (2026-11-10, plan 64). Newcomers join the world's default crew for now (the owner's decision, plan 64).
4. Where a second crew's planet lies: the same sector as another crew's, or a sector of its own. Proposed: its own, a lane or more from every other home, so two crews meet by warp (plan 41). **Not in v1** (2026-11-10, plan 64).

## Depends on

- Plan 23 for access and the panel; plan 56 for the research record; plan 54 for fog; plans 33, 34 and 49 for standing; plan 41 for visited sectors; plan 53 for the agent ship.

## Exit test

- `crew-path.mjs` passes.
- Two players on a fresh world arriving without invites land on one planet in the default crew and share its bases, fog, standing and Data.
- A second crew made in a test has a home planet of its own; a third player invited to it lands there, and a player invited from the default crew is moved there with their cargo.
- An old world loads with every ship in the default crew and every standing, fog and known set where it was.
