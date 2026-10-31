# Gaps

What the plan set does not cover, found by reading plans 01 to 40 against the page and against each other. Each gap says what it blocks, so the order to fill them follows from the exit tests. A gap becomes a plan when someone needs it; this file is the queue, not a commitment.

## Blocking an existing exit test

| Gap | Blocks | Shape of the plan |
|---|---|---|
| **Tech tree (plans 36, 46 to 48).** R0 to R3 are catalogued in plan 47; the numbers are proposals until the first playthrough. | 36's exit test, which needs a playthrough on two home types | The playthrough log against the staging table; the exotics named; thrust against mass (plan 47). Hazards are plan 40's. |
| **Orders.** The verbs are listed (go, scoop, haul, build, return, mine, trade, fetch) across 13, 14, 31, 33. No plan defines the order model: what an order is as data, how it is given at each layer, how it chains, what cancels it, how a standing order looks. | 13, 15 and 31 exit tests; spike S2 | Plan 16: the order schema, the gesture at each layer, the Autopilot's strategy list from `Autopilot.kt` extended. |
| **HUD and map UI.** Plan 20 covers the world view and the chrome, plan 38 the input per level; nothing covers the order palette, the pile readout, the log panel beyond what is built. | S6; every "in the S2 world" exit test that needs a person to give an order | Plan 24: Landroid's `Telemetry` extended; one layout per layer. |
| **State schema.** Plan 03 names the parts (event log, snapshot, components by hash); spike S5 writes it. No plan lists the entities. | S5; 03's exit test | A reference document, not a plan: `docs/state.md` generated from the schema. |

## Not blocking yet

| Gap | Why it matters | Shape |
|---|---|---|
| **First session.** What a new player sees: a world link, a name, a figure at a Bay with no ship (14). Nothing says what they are told or what the first ten minutes are. | Playtests in v0.5 | Plan 17: the first session as a script, no tutorial screens; the away log as the teacher. |
| **Worlds and admin.** Creating a world, its seed, its link, retiring it, backups (03 proposes R2 daily), who can reset. | Running a second world | Part of plan 03. |
| **exo*planets integration.** Page question 08; plan 03 proposes read-only. The empire layer in 20 reads the sector map. Nothing says what it reads or how turns map to the day clock. | Only if the daily game is built | Plan 18, with the other game's author. |
| **Sound.** Landroid has none; the demo beeps. The page says nothing. | Feel, not function | Plan 25: a short palette in the Landroid register, or silence by choice. |
| **Spectator view.** Named in 15 as a client mode. | v1 | Fits in 15. |
| **Components sharing.** 21 proposes content-hash URLs. Nothing says where they are listed, whether across worlds, or how a crew imports one. | When two crews exist | Part of 21. |
| **Threat kinds beyond one.** 40 settles one creature in v1 and names a swarm, a storm and a nest as later kinds, each with its answer. | v1 and after | 40's own follow-up, one kind at a time. |
| **Standing and factions as a system.** Standing is per crew per NPC base, 0 to 10 (plans 34 and 49); a faction is a name in a base's catalog entry. Nothing makes bases of one faction share standing. | Story strings after v1 | Part of 11, when a string needs a faction. |
| **Playtest process.** Who plays, how long, what is recorded, how a tuned constant gets back into a plan. Several exit tests say "tuned in play" with no method. | Every tuning claim | A short document in `docs/`, not a plan. |
| **Accessibility.** Reduced motion is honoured on the page; nothing for the game: colour-only signals (chartreuse selection), one-handed phone play. Input (touch, keyboard and mouse, controller) is plan 38. | Store listings; S6 | Part of plan 24. |
| **Privacy and moderation.** A world link is the only gate (03). Names are free text. Nothing on blocking, reporting, or what the server logs about people. | Before any world has strangers | Part of plan 03; the Primer's rules apply. |
| **Localization.** The Namer's bags are English. | Not planned | Note only. |

## Closed

| Gap | Closed by |
|---|---|
| **NPC bases.** What one is, what it looks like, whether it is a grid, whether it can be damaged. | [49-npc-bases.md](49-npc-bases.md): a generated grid with Turrets that cannot be hit, its catalog entry, its trade table and the exotics; trade and jobs in plans 33 and 34. |
| **Combat.** How a shot is resolved, what damage is, how a breach is computed, what a hit between grids that pass through each other means. | [40-threat.md](40-threat.md): hit points per block, shots as rays striking the top piece of the first column, breach and repair, the wreck and the loaner. |

## Gaps in the page that the plans create

The plans now disagree with the page in the places the index lists under "Decisions the plans leave to the group". Once those are decided, the page needs one rewrite that takes all of them at once, under AGENTS.md's word-budget rule, rather than a card at a time.
