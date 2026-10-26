# Plans

One plan per subject. A plan is a repo document that settles a question or lays out the work for one area of the game, written for someone who was not in the conversation. Status (what is done, who is doing it) lives in GitHub issues, not here.

| # | Plan | What it settles |
|---|---|---|
| 01 | [Tech spikes](01-tech-spikes.md) | The known stack choices, the eight spikes that test the unknowns, and the order they run in. |
| 02 | [Rendering layer](02-rendering-layer.md) | How the same game is drawn on iOS, Android, desktop and the web, and which option the spike tests first. |
| 03 | [Sectors and bodies](03-sectors-and-bodies.md) | Generation from a seed, what a sector stores, planets and stars as cubes, the discovered-sector map. |
| 04 | [Flight and the two clocks](04-flight-and-clocks.md) | Physics, the autopilot as the command layer, piloting, and how sim time and wall clock meet. |
| 05 | [Resources](05-resources.md) | Four classes of resource: mined, fabricated, earned, traded. No cash. Reopens three cut-list items. |
| 06 | [Blocks and building](06-blocks-and-building.md) | Block pieces, the two grids, the three layers, frame and weld, the Workshop editor, components. |
| 07 | [Ships](07-ships.md) | The six ship blocks, cargo, scanning, one ship per player, death and the wreck. |
| 08 | [Bases and membership](08-bases-and-membership.md) | Station and planet bases, bays, the pile, Power budget, many-to-many membership with one home. |
| 09 | [Threat](09-threat.md) | Environmental threat, Turrets, where damage lands, what the away log reports. |
| 10 | [Session and the away log](10-session-and-away-log.md) | Drop in and out, orders that outlast a session, the generated log, the spectator view. |
| 11 | [Server and state](11-server-and-state.md) | One Durable Object per world, the JSON state format, offline ticking, identity on a group server. |
| 12 | [The player is a builder](12-player-builder.md) | Bolo's builder transposed: the ship is the player, a jetpack figure goes out to build, fetch and repair, and returns. |
| 13 | [Storage and logistics](13-storage-and-logistics.md) | Bases and ships are grids; resources move freely within a grid; between grids something travels. |
| 14 | [Mining](14-mining.md) | The ore chain and the Attractor; ore kinds; Miners and drones on the day clock, hand mining at session speed. |
| 15 | [Quests](15-quests.md) | Escape Velocity's mission layer cut to a co-op server: generated carry jobs, a few strings, standing per crew, no cash. |
| 16 | [Trading](16-trading.md) | Goods for goods at fixed NPC rates; exotics only from trade and quests; drones run routes. |
| 17 | [Tech progression](17-tech-progression.md) | Materials with quality, parts in block slots, blueprints as flags; the tree itself deferred to 17a. |
| 18 | [Style and rendering](18-style-and-rendering.md) | Four compass views, roof off, underside in space, square orbits, select-then-tap construction. |
| 19 | [Movement](19-movement.md) | A 2D plane with lift levels 0, 1, 4 and space; mass sets mobility; collide with fixed grids, pass through moving ones. |
| 20 | [Lore](20-lore.md) | Where names and backdrop may come from: real astronomy and Landroid's catalog as the spine; open settings as style only. |
| 20a | [Escape Velocity as a lore anchor](20a-escape-velocity-as-anchor.md) | Contained investigation: not usable as found; rights fragmented; who to ask. |

## How a plan is written

Each game-area plan (03 to 20) has the same sections, so the set can be read across:

1. **Settled.** What the page and [docs/decisions.md](../docs/decisions.md) already fix, with links. A plan does not reopen these without naming the input that changed.
2. **Open.** The questions the plan has to answer, numbered. The page's own open questions (section 10) are cited by their number there.
3. **Proposed.** A default for each open question, labeled as a proposal until the group decides.
4. **Depends on.** Other plans whose answers this one needs.
5. **Exit test.** What has to be runnable or written for the area to count as defined. Every plan ends in something that can be played or diffed, not a document alone.

The two tech plans (01, 02) and the investigation (20a) are decision records: options argued as their advocates would, a decision where one is made, and what would reopen it.

## Order

Plans 01 and 02 come first because every other plan's exit test needs a sim and a renderer to run in. Among the game areas, 03, 04, 11, 18 and 19 are the v0 toy on the page (section 08); 05 to 10, 12 and 13 are v0.5 and v1; 14 to 17 are v1 and after, and reopen three items on the page's cut list, which the group decides.

## Rules that apply to every plan

- Names appear only as document authors ([AGENTS.md](../AGENTS.md)).
- Anything added to the design pays by removing or simplifying something else (the page, section 05).
- A platform or cost fact that has not been measured is marked unverified.
