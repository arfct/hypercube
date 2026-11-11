# Threat, damage and hazards

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

Expanded 2026-10-31: hit points per block, how a shot is resolved, breaches and repair, the wreck and the loaner, hazards by planet type as blocks a ship carries, the threat for v1, Turrets and the Gun, and the away log's lines. The first version's six proposals are kept, revised where the catalog (plan 47) gave them numbers.

## Summary

Damage is a number on each welded block. A shot is a ray from a block, resolved at once on the server: it strikes the first column of another grid along its line, the top welded piece in that column first, so roofs take hits before rooms. A block at zero falls back to a frame, drops half its cost loose, and darkens its room's system until someone welds it again. A ship whose Cockpit falls is a wreck, recovered by a loaner the Autopilot flies out. Hazards are the environment's damage, one per planet type, and each is answered by a block the ship carries, so a far world asks for a refit first. The one threat in v1 is a creature named from the sector's FAUNA entry, drawn to loose ore, Extractors and growing bases, and killed by Turrets and Guns.

This plan does not cover the controls for firing (plan 38) or the threat's lore beyond its name (plan 11).

## Settled

- Environmental, live, never PvP. Drawn to a growing base, to loose ore, to a running extractor beam. If nobody is on, the turrets handle it or they don't, and the away log says which (page section 05).
- Turrets shoot at what comes out of the dark and log what they hit (section 05). The away log's sample: "something scratched the hull near a bay. Turret logged it. It did not log a kill." (section 04).
- Hits land on the roof first; a hit through the roof breaches a room and its system goes dark until the breach is welded (section 07; plan 22).
- Death leaves a wreck; the owner fetches their stuff in a loaner the Autopilot flies (plan 22, proposal 1).
- Moving grids pass through each other; guns and threat hit grids by position, not by contact (plan 12, point 5).
- Every piece occupies its whole cell for placement, cost and hit points (plan 21; decision 10). Grinding returns a block's whole cost (plan 47).
- Short Power darkens consumers newest weld first; a dark machine pauses and resumes (plan 48). Breach darkness uses the same state.
- Planets sometimes hold "a ruin, a signal, a nest" (section 05, Bodies). Threats and turrets are v1 (section 08).

## Hit points

| Block | Hit points | Note |
|---|---|---|
| Light armor | 10 | |
| Heavy armor | 40 | three times the mass (plan 47) |
| Titanium armor | 20 | ignores burn (Hazards, below) |
| Every functional block | 10 | Cockpit, Cargo, Thruster, Furnace and the rest |
| Pad, Solar panel, Extractor | 10 | flat blocks are hit like any other |
| The hub | none | cannot be damaged |

Hit points are per block on either grid: a large-grid block is no tougher per cell than a small-grid one, and threats that reach bases deal more. Each welded piece carries `damage`, an integer from 0 to its hit points; the client dims a damaged piece's lines in proportion and the editor's hover names it (`LIGHT ARMOR 6/10`).

## Resolving a hit

1. **A shot is a ray.** It starts at the centre of the firing block's cell (a Gun, a Turret, a threat's mouth), runs along a direction in the plane, and has a range in cells. The server steps it cell by cell through every grid it crosses, in order of distance (a grid traversal, not a physics query), skipping the firer's own grid.
2. **First column, top piece.** The ray stops at the first column of another grid that holds a welded piece, or at a threat's cells. In that column it strikes the top welded piece: roof, then interior, then foundation. Frames are not struck; a shot passes a column of frames.
3. **Damage and overflow.** The struck piece takes the shot's damage. Damage past its remaining hit points carries down the same column to the next welded piece, never further along the ray. A 40-point hit on a Light armor roof over a Furnace destroys the roof and the Furnace beneath.
4. **Instant.** The hit is resolved in the tick the shot is fired. The client draws the ray as a 1 px segment from the firer to the struck cell, the same shot as plan 21's delete, chartreuse for the crew's and pink for a threat's, fading in 0.3 s.
5. **Moving grids.** A shot ignores the motion of both grids within the tick, which is why passing through each other (plan 12) costs nothing: no contact is ever damage. Ramming is not a hit in v1.

## Breach and dark rooms

- A **room** is a functional block on the interior layer and the column above it (plan 22's "every system is a room"). On a ship, where Thrusters sit on the foundation, a functional block on any layer is its own room.
- A room is **breached** while its block, or a piece above it in its column that was welded, is a frame after being destroyed. A breached system is dark by plan 48's rule: a machine pauses its batch, a producer makes nothing, a store neither charges nor discharges, a Cargo or Storage keeps its contents and takes nothing in, a Thruster gives no thrust, and a breached Cockpit stops the Kit and refuses the stick (the Autopilot still flies).
- The telemetry row reads `BREACHED` instead of `DARK`; the block is drawn with its lines dimmed and its open roof cell as a dashed frame.
- A block at zero **falls back to a frame** in its cell. Half its cost, each material rounded down, drops loose beside the grid (plan 32, point 5), to be scooped or fetched; the rest is lost. The frame stays, so a weld restores it for its full cost and ends the breach.

## Repair

- Welding a damaged (not destroyed) piece restores its hit points for its cost times the damage over its hit points, each material rounded up: a Light armor roof at 4/10 costs 1 Aluminum ingot, a Heavy armor piece at 20/40 costs 1 Steel. The figure does it as it welds a frame (plan 14), from the same pool.
- Welding a destroyed piece's frame costs the whole block, as a new weld does.
- The build queue (plan 14) takes damaged pieces after frames, worst first, so a crew that leaves the Edit tool on repairs by being there.

## Wrecks and the loaner

1. **When a ship is wrecked.** A ship is a wreck when its last Cockpit falls to a frame. The grid stays where it is, at rest, unpowered, every piece as it was, the cargo inside. The figure, if out, returns to the wreck and waits (plan 14, point 6).
2. **The loaner.** The owner is given a loaner at the home base's free Pad (the hub's if none): plan 22's fixed component, a Cockpit, one Thruster and one Cargo, carrying the Cockpit's cost (4 Aluminum ingot, 2 Glass). The Autopilot flies it to the wreck on the owner's order, or at once if the owner is away.
3. **Recovery.** At the wreck, the figure welds the Cockpit frame from the loaner's cargo. The wreck is a ship again, the owner's, its breaches still to weld; the loaner flies home on its own and is removed there. A crew can instead grind the wreck into the loaner's cargo trip by trip, when the hull is past saving or in the wrong place.
4. **Whose it is.** A wreck is its owner's for 24 hours of world time, then anyone's to grind or weld. Threats eat a wreck's loose drops like any loose ore, not its pieces.
5. **One ship, one loaner.** A player has one ship and at most one loaner; a second wreck while the first is unrecovered sends no second loaner.
6. **Bases are never lost.** A base can be broken back to frames, but the frames stay and the hub cannot be hit (the first version's proposal 6).

## Hazards

Hazards act on ships at a planet's surface level (plan 16), not in a planet's space or at the system level. Each is answered by carrying one kind of block, so the three far places ask for three different refits.

| Place | Hazard | Without the answer | The answer | Rung |
|---|---|---|---|---|
| Terran, moons | none | | | |
| Arid | heat | every piece on the roof layer takes 1 damage per 60 s | a Heat Shield aboard | R1 |
| Tundra | cold | the ship's grid draws 1 U/s more; when its stores are empty the Kit and Drills go dark and the Cockpit takes 1 damage per 60 s | a charged Battery aboard (plan 47), with a Solar panel to keep it | R1 |
| Exotic (volcanic) | burn | every piece on the foundation layer takes 1 damage per 30 s, except Titanium armor | the foundation refitted in Titanium armor (the Thrusters stay exposed) | R1 |

The starter ship on an arid surface loses its first roof piece in about ten minutes and on an exotic one its first Thruster in five: long enough for a first trip, short enough that a second asks for the refit. A hazard's damage is logged once per landing, not per piece.

### Planned blocks

These join plan 47's catalog and `game/sim/catalog.ts` together when built, as plan 36's R3 to R5 blocks do.

| Block | Grid | Shape | Cost | Power | Does | Needs | Rung |
|---|---|---|---|---|---|---|---|
| Heat Shield | S | cube | 2 Ceramic, 1 Aluminum ingot | | the ship ignores heat | Furnace | R1 |
| Titanium armor | both | any | 1 Titanium ingot | | hull, 20 hit points; ignores burn | Furnace | R1 |
| Gun | S | cube | 2 Aluminum ingot, 1 Tungsten ingot | −1 while firing | fires forward: 5 damage a shot, 1 shot a second, range 12 small cells | Furnace | R1 |
| Turret | B | cube | 2 Steel, 1 Copper ingot, 1 Glass | −1 while firing | fires at the nearest threat: 5 damage a shot, 1 a second, range 8 large cells; logs every hit | Chemistry Lab | R2 |

## The threat in v1

One kind, generated per sector from its FAUNA entry so each sector's threat has a Namer name ("a grazer of the hollow kind"). Drawn as a pink outline, the line colour nothing else in a sector uses (NPC bases are pink only as galaxy marks, plan 41), at small-grid scale.

| Attribute | v1 |
|---|---|
| Size | 2 by 1 small cells, one layer |
| Hit points | 30 |
| Speed | 1 small cell a second in the plane, passing through grids and over rock |
| Spawn | at a sector's edge, at most 3 alive per sector; one chance an hour, weighted by a base's block count (1 per 50 blocks), loose ore in the sector (1 per 20) and a running Extractor (2) |
| Seeks | loose ore first; then the nearest frame; then the nearest welded piece of the base that drew it |
| Eats | 1 loose ore per 2 s, kept inside it |
| Bites | 2 damage a second to the struck piece, by the ray above at range 1 |
| Leaves | after an hour with nothing to eat or bite, back over the sector's edge |
| Drops | what it ate, loose, where it dies |

A base with an Extractor spilling into reach of a Turret and no loose ore is quiet; a Turret is the answer to the rest. A drone on a haul is a grid like any other and can be bitten (plan 17).

Later kinds, each paying for itself with a new answer: a swarm (many small, one hit point each, a reason for a Turret that fires fast), a storm (weather crossing a surface, answered by a roof), a nest (a planet feature, plan 10, that spawns until ground away). None is in v1.

## The away log

| Event | Line |
|---|---|
| Threat arrived | `FAUNA: A GRAZER CAME IN OVER THE EDGE NEAR <BASE>.` |
| Ate loose ore | `FAUNA: IT ATE 6 REGOLITH NEAR <BASE>.` |
| Turret hits, no kill | `TURRET ON <BASE> LOGGED 3 HITS. NO KILL.` |
| Killed | `KILLED: GRAZER, BY <SHIP OR TURRET>. DROPPED 6 REGOLITH.` |
| Pieces destroyed | `HIT: 2 LIGHT ARMOR ON <GRID> WENT TO FRAME.` (one line per grid per wake) |
| Breach | `BREACH: FURNACE ON <GRID>. DARK UNTIL WELDED.` |
| Repaired | `WELDED: FURNACE ON <GRID>. LIT.` |
| Hazard | `HEAT: <SHIP> LOST 2 ROOF PIECES ON <PLANET>.` |
| Wreck | `WRECK: <SHIP> AT <PLACE>. LOANER SENT.` |
| Recovered | `RECOVERED: <SHIP>. LOANER HOME.` |

The page's sample maps onto these: the scratch is a Turret line, the missing kill its `NO KILL`.

## Built

The smallest playable part of this plan, in `game/sim/hazard.ts` and `game/client/hazard.js`; `game/scripts/hazard-path.mjs` (in `npm test`) runs it headless.

- Hit points as the table above. Damage is `damage` on a welded piece; the editor dims a damaged piece's lines toward the grid colour and the edit telemetry reads `DAMAGE: 12 PIECES 40%`.
- Hazards as the Hazards table, with heat and burn striking the top and the bottom welded piece of each column (so a roof shelters what is under it until it falls, and a ship without a roof is not immune): heat on arid surfaces (1 a minute, answered by a welded Heat Shield aboard), cold on tundra (the ship's stores drain at 0.25 U/s, then the Cockpit takes 1 a minute; answered by a charged Battery), burn on exotic surfaces (1 every 30 s, except Titanium armor). Terran surfaces and moons have none. Heat Shield and Titanium armor are in the catalog (plan 47).
- A hazard acts only while the ship's owner is online, so nobody returns to a ship broken while away. Its first tick on a surface logs the warning (`HEAT ON <PLANET>: <SHIP>'S ROOF TAKES DAMAGE WITHOUT A HEAT SHIELD`), it logs once when a struck piece reaches 80%, and once per period when pieces fall.
- The planet's block in the telemetry names the hazard before landing (`HAZARD: HEAT, NEEDS HEAT SHIELD`); on the surface the ship's block reads `HEAT 40% NO HEAT SHIELD` (the worst struck piece's damage), `SHIELDED`, or for cold the stored Power left.
- A piece at its hit points falls back to a frame; half its cost, rounded down, goes to the ship's cargo where it fits (surfaces have no loose items yet), and the frame welds back at its whole cost.
- Repair as above: with the Edit tool on, the figure takes damaged pieces after frames, worst first, and the server's `repair` message charges the share of the cost.
- Wrecks and the loaner (`game/sim/wreck.ts`, `game/client/wreck.js`): a ship whose last Cockpit falls is a wreck where it stood, its pieces and cargo kept, drawn on its surface as dim dashed pieces labelled `WRECK <OWNER>`. Its owner is given the loaner docked at the hub (a Cockpit, one Thruster, one Cargo) carrying the Cockpit's cost and the fuel reserve; the ship block reads `WRECK ON <PLANET>`. Landing on that surface sets the loaner down beside the wreck (`WRECK HERE: RECOVER IN MORE`); the overflow's Recover wreck welds the Cockpit frame from the loaner's cargo and the wreck is the owner's ship again, with both cargos. Salvage wreck takes its cargo, then grinds its welded pieces for their whole cost, as far as the hold allows, trip after trip; a wreck is its owner's for 24 hours of world time, then anyone's to salvage, and only its owner recovers it. Abandon ship (on a surface, chosen twice) grinds the Cockpit to a frame for nothing and wrecks the ship there: the way out of a ship stranded by burn. The loaner's pieces are lent, worth nothing when ground, salvaged or fallen, and a loaner is never left as a wreck: its owner's Abandon, or a fallen Cockpit, flies it home as it is. Wrecks exist only on surfaces in v1, since only surfaces have hazards.
- Not built yet: breaches and dark rooms, shots, the threat, Turrets and the Gun, loose drops. Nothing lets one player damage another.

## Open

1. What a threat is: a body, a creature, a weather.
2. What it does: scratches hulls, eats ore, grinds blocks, breaches rooms.
3. How it finds a base: the three attractants on the page, with what weights and ranges.
4. Whether a threat can be killed, and what it drops.
5. What a Gun on a ship is for if threat is the only target.
6. Whether a base can be lost.
7. Hit points and how a shot is resolved (plan 47, Open 3).
8. Hazards as blocks or ratings (plan 36, Open 2), and whether they act on bases.
9. Whether damage needs quality (plan 35) in v1.

## Proposed

1. A creature, one kind in v1, as the table above. Weather and nests later.
2. It eats loose ore first, bites the nearest frame second, and breaches rooms only when nothing loose or framed is left.
3. Weighted by a base's block count, loose ore and a running Extractor, as the spawn row says. Range is the sector.
4. Killable by Turret or Gun; drops what it ate.
5. The Gun is the pilot's Turret: the reason to zoom in when the log says something is scratching.
6. No. A base can be broken to frames, and the hub cannot be hit.
7. 10 per block, Heavy armor 40, Titanium armor 20; a shot is a ray striking the top piece of the first column it meets, as above.
8. Blocks, as the Hazards table; on ships only in v1, since a base is sited by choice and a ship is the thing that visits.
9. No. Quality (R4) may raise hit points later, once a playthrough shows armor choices that matter.

Every number here is a proposal until a playthrough.

## Depends on

- Plan 47 for the blocks and their costs; plan 48 for darkness; plan 32 for loose items.
- Plan 21 for frames, welding and the delete shot; plan 14 for the figure, its build queue and its loss.
- Plan 22 for the ship and the loaner; plan 12 for passing through.
- Plan 16 for planet types; plan 36 for the rungs the planned blocks sit on.
- Plan 15 for the log; plan 17 for drones as targets.

## Exit test

- `scripts/damage-path.mjs` (not written: the Gun and the threat are not built; `scripts/hazard-path.mjs` tests the hazards, hit points, repair, wrecks and the loaner that are, see Built) would run these on the sim:
  - A Gun's ray across a base strikes the roof first: a Light armor roof over a Furnace falls to a frame after two shots, drops nothing (half of 1 rounds to 0), and the Furnace reads `BREACHED` and pauses its batch.
  - The figure welds the roof frame from the pool; the Furnace reads lit and finishes its batch with no input lost.
  - A 40-point hit on that roof destroys the Furnace beneath too; a shot along a line of frames passes through to the welded piece behind.
  - A ship whose Cockpit is destroyed is a wreck; a loaner leaves the home Pad, the figure welds the Cockpit back, the loaner returns and is removed.
  - The starter ship on an arid surface loses a roof piece in 600 s and none with a Heat Shield aboard; on a tundra surface with a charged Battery the Kit keeps running past 10 s; on an exotic one a foundation of Titanium armor takes no burn.
- In a running world: a grazer drawn by an Extractor's spill, eating loose ore, logged by a Turret with `NO KILL`, killed by a piloted Gun, its drop scooped, with the log lines above.
- Proposal 6 confirmed or changed by the group before any base can lose a Bay.
