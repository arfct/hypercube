# Research

Amended 2026-11-08, after that day's playtest thread (thruster names, [36-tech-tree.md](36-tech-tree.md)):

- The thrusters are renamed and folded, ids and prices unchanged: Flight engine (was Thruster, 150), Flight engine Mk2 (was Flight thruster, 300), Launch thrusters (was Launch thruster, 600), Launch thrusters Mk2 (was Thruster Mk3, 1,200), Warp core (was Warp drive, 5,000). The Orbital thruster (600) is gone; Launch thrusters take its reach, so stage 3's spine is the Fabricator and the Computer Mk.4 (3,200, was 3,800) and the spine to the first warp is 16,150 Data. The Condenser is new at stage 4, 800 Data; the climb learns it for the Warp core's Argon, off the spine the check counts.
- New firsts: Propellant (a composite, 300) at stage 2; Argon, Methane and Hydrogen (gases, 300 each, stage 4's raw worth); Quintessence (1,000, stage 5). `check-research.mjs` counts the gases among stage 4's firsts (2,100, was 1,200).
- The climb, 3 players, after these changes (`progression-path.mjs <seed> 3 3 --min=2`): seed ci reaches Launch thrusters at 0h32m41s, Launch thrusters Mk2 at 1h15m54s, the Condenser at 1h53m12s, the Warp core at 2h08m17s and warps at 2h09m21s; seed climb at 0h54m06s, 1h47m49s, 2h09m40s, 2h28m24s and 2h29m32s. Seeds a, b and d warp at 2h03m13s, 2h02m48s and 2h23m43s; seed c at 1h49m53s, under the 2 h floor, as it was before these changes (1h57m13s). The climb draws Argon from a Condenser on the home base and buys its Hydrogen at the home base's Import row: the home sector may hold no exotic world, and the trade is quicker than a second base.

Amended 2026-11-08, after that day's playtest (issue 190):

- Prices and stages: the Extractor moves from stage 1 (150) to stage 3 (500); the Alembic from stage 1 (250) to stage 2 (300), where the Lead it turns into Gold lies; the Sensor is new at stage 2 (200); the Warp drive goes from 4,000 to 5,000. The spine is now Thruster and Computer Mk.2 at stage 1; Flight and Launch thrusters, the Alembic and the Computer Mk.3 at stage 2. Staging below is recomputed (`check-research.mjs`).
- The Core's tier no longer gates welding. What a crew may weld is what it has learned with Data, on any grid, ship or base, whatever the Core's tier or Power ([50-base-computer.md](50-base-computer.md), amended the same day). Learning is per crew, so a second base of the crew builds what the first could. The Core's tier still sets what a base runs: a machine above it pauses.
- The scripted climb (`scripts/progression-path.mjs`) samples ahead: from stage 3 a second ship goes for samples while the crew's Data is short of the next two blocks it does not know, not only of the next one; and the leader learns a Solar panel only when the Data left still pays for the block the panel is for. It also reads standing and the exotic row's daily cap per crew, as plan 57 keeps them; does not trade away what the next blocks are made of; docks a ship to weld only once the crew holds the cost; and stocks Coal only for the Power the Sun and a fuelled Reactor do not cover. Sample worth, counts, regrowth and Record frequency are unchanged.
- The climb, 3 players, after these changes: ci 2h12m58s, climb 2h45m47s, b 2h11m38s, d 2h40m25s, a 2h09m41s, c 1h57m13s (under the 2 h floor; c's crew is never short of Data, so a price does not slow it). On the base commit ci did not warp within 3 h.

Written 2026-11-08; the five open items were decided the same day and are folded in below (decision 18 in [../docs/decisions.md](../docs/decisions.md)). With [57-crews.md](57-crews.md) the record below lives on the crew and the pool is the crew's own count, not a sum over crewmates; this plan's per-ship record is the shape without that plan. This plan reopens "Research and artifacts" from the page's cut list (section 09, kept cut by decision 17) and reverses plan 35's line that nothing in this game is researched. Most blocks past the first base are learned with Data a crew gathers, per crew, before they can be welded. It replaces the world-wide unlock by welding (`state.unlocked`, plan 35 Settled, plan 47's "what unlocks it" column) and folds plan 34's blueprints into the same record. The stages, Computer tiers and reach gates of [36-tech-tree.md](36-tech-tree.md) stay and are the frame this fills: a stage is what a Computer allows, research is what a crew has learned inside it. Every number below is a proposal until `check-research.mjs` and a playthrough.

This plan does not cover what the blocks cost in materials (plan 36), where ores lie (plans 16 and 36), or trade rows (plan 33).

## Summary

A crew earns Data three ways: the first time its machines make something new (a first), when its figure reads a sample lying on a surface, and when a Record from a wreck, a ruin or an Archive is unloaded at a base. Data is spent in the picker: a block the crew has not learned shows greyed with its price, and a tap learns it. Firsts pay for the spine of each stage on their own; samples pay for the rest and regrow, so a crew that explores its faces is never stuck; Records are the far reward. The record is per player, and a crew pools: a ship's Data is the sum of its own and its crewmates', and what it may weld is the union of what they know, so crewmates learn together and a player who is crew at two bases joins their pools. There is no research screen and no research machine: the picker is the tree, the Computer is the reader.

## Prior art

| Game | What it does | What this game takes | What it leaves |
|---|---|---|---|
| Astroneer | Bytes, a currency, from a Research Chamber (2 U) fed Research Items (2,580 to 12,111 bytes over 25 to 85 minutes), Research Samples picked off plants and rocks (read on the spot for a little, or in the chamber for several times more; they respawn), and any resource (Compound 50 bytes, Iron 250, Nanocarbon Alloy 1,000, 2 m 30 s each); bytes buy schematics in a catalog (300 to 10,000); bytes and unlocks are shared by every player in a save | A currency; samples found lying in the world that respawn; finds worth more than samples; prices in the same band as the chamber's yields; the whole catalog visible with its prices | The chamber and its item slot; feeding stock for bytes (the machines work the pool on their own, plan 35, and a chamber that eats ingots would eat the next build); per-save sharing, which is per crew here |
| Space Engineers | Progression: a block unlocks when its prerequisite has been hand-welded once, per world | What this plan replaces; the weld chain was the v1 stand-in | The per-world unlock |

Astroneer's figures are from its wiki (`astroneer.wiki.gg`, Bytes, Research Item, Schematic), read 2026-11-08.

## Settled

1. **Data is a count per crew**, not an item: it is never carried, traded or lost. Shown as `DATA: 1,240` in the Core panel and the top-left console.
2. **The record is per player (per ship id), and Data pools across a crew.** A crew is a base's owner and members (plan 23, `sim/access.ts`); a ship's crewmates are `crewmatesOf` (every ship that shares a base with it as owner or member, not through "open"). A ship's Data is the sum over itself and its crewmates, so a player crew at two owners' bases joins the two pools. Firsts credit the record of the grid's owner (a base's owner, a ship itself); samples and Records credit the ship that brings them home. Learning spends from the pool, the learner's own Data first, then crewmates' in order of ship id, and writes the block into the learner's record.
3. **A block is known or not, per record.** What a ship may weld is the union of its own and its crewmates' known sets (so a visitor's ship edit draws on its own record). The picker shows an unknown block greyed with `LEARN: 400 DATA`; the main act on it reads `LEARN FLIGHT THRUSTER (400 DATA)` and learns it from the ship's record, anywhere, docked or not. Learning never costs materials and is never undone.
4. **Known from the start:** the rover (Cockpit, Cargo, Wheels), Light armor, Pad, Computer, Storage, Furnace, Generator, Sensor (added 2026-11-15: the first goal, [52-first-session.md](52-first-session.md)). Everything else is learned. A new record starts with exactly these.
5. **The stage gate stays above this one.** A block of a stage above the grid's built Computer is left out of the drawer (plan 36 Settled 8), so a crew sees stage 2's blocks, each with its price, once its Computer Mk.2 stands. Each Computer is a block of the stage below and the costliest thing to learn in it.
6. **The weld chain goes.** `needs` and `WELD A FURNACE FIRST` are removed from the catalog and the validator; `state.unlocked` is dropped at the next state version. Plan 34's blueprint is a block learned for free when the chain completes, written into the same record.
7. **Data comes from three sources and nothing else:** firsts, samples and Records. No stock is consumed for Data.

## Acquiring Data

| Source | What | Where | Worth | Repeats |
|---|---|---|---|---|
| First | The first time a crew's machines make a material or composite, or its ships or figures take a raw it has never held | Any grid of the crew, in `economy.ts` where a batch lands and in `inventory.ts` where a pickup lands | By the item's stage of place (table below) | Once per item per record |
| Sample | A find lying on a surface cell, laid by the seed like a small ore field, in fog until seen; the figure walks to it and brings it back (plan 14's fetch), and the ship carries it as unread Data (`UNREAD: 75` in the telemetry, no cargo slot) until it sets down on a pad at a base with a Computer or founds one, which reads it; a ship lost to a wreck loses what it carried unread | 12 per face of the home planet and its moon; 8 per face elsewhere; never in a range or on rock | By the surface's stage (table below) | Regrows on its cell one sim day after it is taken |
| Record | An item (exotic class, 1 slot, symbol below) found in a wreck (plan 40), at a ruin or signal (plan 10's feature, fetched by the figure as plan 34's chain already has it), or bought at an Archive (plan 49) | Read by the Computer of the base it is unloaded at: the Computer takes one Record from the pool every 10 s and credits the record of the ship that unloaded it | 500 (wreck), 1,000 (ruin, Archive) | Each Record once |

### Worth by stage of place

A thing's stage is the first stage whose reach holds it (plan 36's stage table). A first is worth the figure in its row; a sample the figure in the surface's row.

| Stage | Raw first | Material first | Composite or exotic first | Sample |
|---|---|---|---|---|
| 1 landing face | 50 | 100 | 300 (Plastic, Steel, Alloy, made at stage 1 from stage 1 and 2 ingots) | 25 |
| 2 other faces | 100 | 200 | | 50 |
| 3 moon and orbit | 200 | 400 | 500 (Carbide) | 100 |
| 4 the system's other bodies | 300 | 600 | | 200 |
| 5 NPC bases and the galaxy | | | 1,000 (Isotope, Lattice, Culture) | 400 |

The log names each: `FIRST COPPER INGOT: +100 DATA`, `SAMPLE READ: +50 DATA`, `RECORD READ: +1,000 DATA`. A player sees the pool's firsts as a list in the Core panel, in catalog order, unread items greyed, so the panel doubles as the list of what the crew has not yet held.

## Using Data: the prices

Everything in the catalog not in Settled 4, by stage. The spine is the set a crew must learn to open the next stage.

| Stage | Block | Price | Spine |
|---|---|---|---|
| 1 | Flight engine | 150 | yes |
| 1 | Computer Mk.2 | 400 | yes |
| 2 | Alembic | 300 | yes (Propellant for Launch thrusters) |
| 2 | Solar panel | 300 | |
| 2 | Battery | 300 | |
| 2 | Flight engine Mk2 | 300 | yes |
| 2 | Launch thrusters | 600 | yes |
| 2 | Computer Mk.3 | 1,000 | yes |
| 3 | Ion thruster | 600 | |
| 3 | Drill | 500 | |
| 3 | Extractor | 500 | |
| 3 | Fabricator | 1,200 | yes (Titanium for the Mk.4) |
| 3 | Computer Mk.4 | 2,000 | yes |
| 4 | Launch thrusters Mk2 | 1,200 | yes |
| 4 | Heavy armor | 600 | |
| 4 | Heat Shield | 800 | |
| 4 | Titanium armor | 1,000 | |
| 4 | Refinery | 1,500 | |
| 4 | Condenser | 800 | (Argon for the Warp core's Quintessence; a crew may trade for the gas instead) |
| 4 | Computer Mk.5 | 4,000 | yes |
| 5 | Large battery | 1,500 | |
| 5 | Reactor | 2,500 | |
| 5 | Foundry | 2,000 | |
| 5 | Warp core | 5,000 | yes |

Blocks other plans add take a price in their stage's band: the Turret (plan 40, 600 at stage 2), the Drone core (plan 17, 800 at stage 2). Plan 34's two chains give the Dock and the Beacon, which have no price.

## Staging

Per stage: the spine's price against what the stage's reach yields on its own, with no regrowth counted. The sample counts assume a six-faced home planet and moon; a body with more faces yields more.

| Stage | Spine | All | Firsts | Samples, first pass | Records | Yield / spine |
|---|---|---|---|---|---|---|
| 1 | 550 | 550 | 850 | 300 | 0 | 2.09 |
| 2 | 2,200 | 3,000 | 2,500 | 3,000 | 0 | 2.50 |
| 3 | 3,200 | 4,800 | 2,500 | 1,200 | 1,000 | 1.47 |
| 4 | 5,200 | 9,900 | 2,100 | 12,800 | 1,000 | 3.06 |
| 5 | 5,000 | 11,000 | 4,000 | 6,400 | 2,000 | 2.48 |

The spine to the first warp is 16,150 Data. The figures are `check-research.mjs`'s, from the catalog and the surface layout; it fails a stage whose yield is under 1.2 times its spine.

The asks each stage adds: stage 1 is paid by refining alone, so the first session is unchanged until the Thruster, which costs the first 150 Data a crew earns after its Furnace; stage 2 asks the crew to walk the other faces, which the Flight thruster was already for; stage 3 is the tight one and asks for the moon and the wrecks; stage 4 and 5 ask for distance. The rule plan 36 set holds: a new stage changes the verb (refine, walk, fly, cross, trade), and research never asks for a chore the stage did not already have. Where the yield ratio falls under 1.2, the fix is the sample count or the price, never a Data source from stock.

What stays unmeasured: the time the figure spends walking to twelve samples on a face, and so the climb's time per stage. The scripted climb sets it.

## The Record

| Item | Symbol | Code point | Unicode name | Class |
|---|---|---|---|---|
| Record | 🝮 | 1F76E | Alchemical symbol for hour | exotic |

Plan 37's rule: one symbol per item, reserved marks for the things that carry the meaning. The hour sign is free in the set (plans 37 and 36 use neither it nor its neighbours) and reads as a mark of time kept. Checked against Noto Sans Symbols' cmap with `scripts/alchemy-glyphs.py` before the catalog change; unverified until then.

## The world clock

Machines, Record reading and sample regrowth run on the world's clock, the server's, and not on any player's presence (issue 186). While anyone is connected or an agent's lease runs, the server steps the sim every `TICK_MS` (one `DT`): a furnace runs its batches whenever its base has input and Power, whoever stands at it; a base's Computer reads one Record from its pool every `RECORD_READ_SECONDS`; and a taken sample stands again once the clock is `SAMPLE_DAY_SECONDS` past the time it was taken. With nobody connected and no lease, the world stops ticking and stores itself, and the next connection runs the time away (`fastForward`) before anyone sees the world: up to `FAST_FORWARD_TICK_LIMIT` seconds in whole steps, past that machines and Power in at most `FAST_FORWARD_ECONOMY_STEPS` steps, and the clock moves by the whole absence, so samples regrow over it. Records are the exception: the long catch-up does not read them, so a pool's Records are read from the wake on, one every `RECORD_READ_SECONDS`.

## What changes in the code

1. `game/sim/research.ts`: the record (`{ data, known: BlockId[], firsts: string[] }` per ship id), `poolOf(ship)` (self plus `crewmatesOf`), `knownFor(ship)`, `learn`, `credit`, the three source hooks and the log lines; `state.research` at the next state version, `state.unlocked` and `needs` dropped, an old world's `unlocked` set seeded as known on every ship that exists at load and the starter set on every record.
2. `game/sim/catalog.ts`: a `price` per block (0 for the starter set), the Record item; plans 47 and 46's tables in the same change so `check-catalog.mjs` passes.
3. `game/sim/surface.ts` and `faces.ts`: samples as a cell feature laid by the seed, in fog, regrowth on the day clock; `fog.ts` reveals them.
4. The figure's fetch (`world.ts`, plan 14): a walk to the cell, the sample's worth added to `ship.unread`, the cell marked taken; the read into the record where a ship sets down on a pad or founds a base.
5. `economy.ts`: the Computer reads Records from the pool; firsts credited where batches and pickups land.
6. The validator: `lockReason` becomes `LEARN <BLOCK>: <N> DATA` from the ship's union of records; a `learn {block}` message; `view-state.js` and the picker show the price and the main act; the Core panel's Data line and firsts list.
7. `agent.ts`: a `learn` tool and the record in `status` (plan 53).
8. `goals.ts`: tracks per ship instead of per base, every step still completing from the sim's state so a crewmate's Furnace completes it for everyone at the base; "Learn the Thruster" as its own step before "Weld a Thruster"; the steps' how lines name the price.
9. `game/scripts/check-research.mjs`, run by `npm run check`: the staging table above computed from the catalog and the surface layout (firsts per stage, samples per face, prices), failing when any stage's yield falls under 1.2 × its spine. `game/scripts/research-path.mjs` in `npm test`: a crew earning each source, learning, a crewmate building from it, a visitor refused, the migration.
10. `progression-path.mjs` learns as it climbs; `npm test` keeps the 1.5 to 3 hour bound (2 to 3 until plan 61).
11. `RESET_EPOCH` raised, since every surface is laid again with samples.
12. The page: the lede's "no research screen" stays true (there is none); the cut-list entry "Research and artifacts" moves out, and the index's decisions table gets the row.

## Decided 2026-11-08

1. "Research and artifacts" leaves the cut list.
2. Data pools across every crew a player is in (Settled 2).
3. A sample is carried home and read at a base, not where it lies (Acquiring Data).
4. The Extractor is learned, not in the starter set; its 150 is the first thing Data buys after the Thruster. Amended the same day: the Extractor is a stage 3 block at 500, so the early loop stays on hand mining.
5. Goals are per player, completing from the sim's state, so steps a crewmate did finish on their own.

## Open

1. A grind valve from stock: a Lab block that reads ingots for Data at Astroneer's rates, switched on per base. Proposed: not in v1; regrowth is the valve. Reopens if the climb shows a stage waiting on regrowth. **Not in v1** (2026-11-10, plan 64).

## Depends on

- Plan 36 for the stages, the Computer tiers and the reach gates; plan 35 for the layers; plans 46 and 47 for the catalogs; plan 37 for the symbol.
- Plan 23 for crew (owner and members, `crewmatesOf`); plan 50 for the Core panel; plan 52 for the goals.
- Plan 54 for surfaces and fog; plan 14 for the figure's walk; plan 13 for the day clock.
- Plan 40 for wrecks, plan 10 for ruins and signals, plan 49 for the Archive, plan 34 for the chains.
- Plan 44 for the main act, plan 53 for the tool.

## Exit test

- A fresh record knows the starter set and nothing else; the picker on a Mk.1 base shows the Thruster greyed at `LEARN: 150 DATA` and no stage 2 block.
- A crew's Furnace making its first Copper ingot logs `FIRST COPPER INGOT: +100 DATA`; a second batch logs nothing.
- The figure sent to a sample cell brings it back: the ship shows `UNREAD: 25`, the record gains 25 when it sets down on a pad at a base, the cell regrows one sim day later; a sample in fog is not in the drawer of targets; a ship wrecked with unread Data loses it.
- A Record unloaded at a base is gone 10 s later and the unloader's record is 500 richer; at an NPC base nothing happens.
- A member with 0 Data at a base whose owner holds 200 learns the Thruster (the owner's record falls by 150) and welds one on their own ship away from the base; a visitor at the same base is refused with `LEARN THRUSTER: 150 DATA`; a player crew at two bases sees the sum of both crews' Data.
- An old world's ships hold its `unlocked` set as known on load.
- `check-research.mjs` passes on the catalog and the surface layout at the ratios in Staging.
- The scripted climb reaches the first warp between 1.5 and 3 hours of sim time on every one of its six seeds, learning every spine block on the way.
