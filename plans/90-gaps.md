# Gaps

What the plan set does not cover, found by reading plans 01 to 40 against the page and against each other. Each gap says what it blocks, so the order to fill them follows from the exit tests. A gap becomes a plan when someone needs it; this file is the queue, not a commitment.

## Blocking an existing exit test

| Gap | Blocks | Shape of the plan |
|---|---|---|
| **Tech tree (plans 36, 46 to 48, 56).** The stages and prices are catalogued; the numbers are proposals until the first playthrough. | 36's exit test, which needs a playthrough on two home types | The playthrough log ([../docs/playtest-template.md](../docs/playtest-template.md)) against the staging table; the exotics named; thrust against mass (plan 47). Hazards are plan 40's. |
| **HUD and map UI.** Plan 20 covers the world view and the chrome, plan 38 the input per level; nothing covers the order palette, the pile readout, the log panel beyond what is built. | S6; every "in the S2 world" exit test that needs a person to give an order | Plan 24: Landroid's `Telemetry` extended; one layout per layer. |
| **State schema.** Plan 03 names the parts (event log, snapshot, components by hash); spike S5 writes it. No plan lists the entities. | S5; 03's exit test | A reference document, not a plan: `docs/state.md` generated from the schema. |

## Not blocking yet

| Gap | Why it matters | Shape |
|---|---|---|
| **Worlds and admin.** Creating a world, its seed, its link, retiring it, backups (03 proposes R2 daily), who can reset. | Running a second world | Part of plan 03. |
| **exo*planets integration.** Page question 08; plan 03 proposes read-only. The empire layer in 20 reads the sector map. Nothing says what it reads or how turns map to the day clock. | Only if the daily game is built | Plan 19, with the other game's author. |
| **Spectator view.** Named in 15 as a client mode. | v1 | Fits in 15. |
| **Components sharing.** 21 proposes content-hash URLs. Nothing says where they are listed, whether across worlds, or how a crew imports one. | When two crews exist | Part of 21. |
| **Threat kinds beyond one.** 40 settles one creature in v1 and names a swarm, a storm and a nest as later kinds, each with its answer. | v1 and after | 40's own follow-up, one kind at a time. |
| **Standing and factions as a system.** Standing is per crew per NPC base, 0 to 10 (plans 34 and 49); a faction is a name in a base's catalog entry. Nothing makes bases of one faction share standing. | Story strings after v1 | Part of 11, when a string needs a faction; plan 11 now names the three powers (Readers, Furnace, Ledger) and their bases ([../lore/powers.md](../lore/powers.md)). |
| **Playtest process.** Who plays and how often. What is recorded per session and how a tuned number gets back into the catalogs is [../docs/playtest-template.md](../docs/playtest-template.md). | Every tuning claim | A schedule, once there is a build worth playing for an evening. |
| **Accessibility.** Reduced motion is honoured on the page; nothing for the game: colour-only signals (chartreuse selection), one-handed phone play. Input (touch, keyboard and mouse, controller) is plan 38. | Store listings; S6 | Part of plan 24. |
| **Privacy and moderation.** Sign-in is an account (plan 45: an emailed code, Google or Apple; no guests), and a world's name is still all it takes to enter it. Names are free text. Nothing on blocking, reporting, or what the server logs about people. | Before any world has strangers | Part of plan 03; the Primer's rules apply. |
| **Localization.** The Namer's bags are English. | Not planned | Note only. |

## Closed

| Gap | Closed by |
|---|---|
| **Sound.** Landroid has none; the demo beeps. | [25-sound.md](25-sound.md): chip-voice cues and minimalist generated music from samples and synthesis, both derived in the client from one key and sim time; volumes on the device. |
| **Start and spawn.** What a new player is given and where they appear, now that there is no hub. | [22-ships.md](22-ships.md), The ground start: a rover (Cockpit, Cargo, Wheels) at one landing site on a terran home planet; flight by welding a Thruster; a table of what replaced each hub service. |
| **First session.** What a new player sees and is told in the first ten minutes. | [52-first-session.md](52-first-session.md): a goals track from the first ore to the first warp, shared by a crew per base and completed from the sim's state, and a seven-line How to play sheet; no tutorial screens. |
| **Orders.** What an order is as data, how it chains, what cancels it, how a standing order looks. | [17-drones-and-standing-orders.md](17-drones-and-standing-orders.md): one record for a ship's order and a drone's standing order, chaining as legs of one order, the ends and the blocked state, the messages. The gesture per level is plan 44's action bar. |
| **NPC bases.** What one is, what it looks like, whether it is a grid, whether it can be damaged. | [49-npc-bases.md](49-npc-bases.md): a generated grid with Turrets that cannot be hit, its catalog entry, its trade table and the exotics; trade and jobs in plans 33 and 34. |
| **Combat.** How a shot is resolved, what damage is, how a breach is computed, what a hit between grids that pass through each other means. | [40-threat.md](40-threat.md): hit points per block, shots as rays striking the top piece of the first column, breach and repair, the wreck and the loaner. |

## Gaps in the page that the plans create

None while the page states every row of the index's "Decisions the plans leave to the group" as a proposal (decision 17). A plan that changes what the page says adds a row there; a group decision against a row edits its card.
