# Drones and standing orders

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

What a drone is, the orders it runs on the day clock, standing haul orders as data, how they show at the map, how a drone is lost, what the away log says, and the messages the server would need. A first version is built: see Built in v1, which is the current approximation; the rest of this plan stays the rule. Mining rates are [31-mining.md](31-mining.md), damage [40-threat.md](40-threat.md), trade and jobs [33-trading.md](33-trading.md) and [34-quests.md](34-quests.md).

## Summary

A drone is a small grid with a Drone core where a ship has its Cockpit: no pilot, no Kit, no stick. It runs one standing order at a time on the day clock: haul from a source grid to a destination grid whenever the source holds enough, mine a field and deliver, run a trade, or carry a job. A standing order is data on the drone (source, destination, items, threshold, what to keep), so it survives every session and the fast-forward runs it in closed form. At the map a drone is a ship-like mark in lavender, and its route shows only when it or one end is selected. A drone is a grid like any other, so a grazer can bite it; a lost drone leaves a wreck with its cargo and its order waits, logged. Drones open at R4 because the core needs a Culture, which only quests pay: other people's help buys the end of hauling by hand.

## Settled

- A drone is a small grid with a drone core instead of a cockpit; it runs orders (mine, haul, trade) on the day clock at rates set by its blocks; it needs no one online, cannot be piloted and cannot fight (plan 31, model point 4).
- Anything with a person at it runs at session speed; anything without runs at the day clock; hand mining is about 20 times a drone (plan 31, point 5).
- Hauling between bases is an order (plan 23); standing orders in v1, one trip in v0.5 (plan 32, proposal 2).
- An order can outlast a session (page section 04; plan 15).
- Docking at a Pad joins a grid's cargo to the base's pool (plans 23 and 32).
- The ship's one-off order as built: `{ kind: go | scoop | haul | return | warp, target, field, issuedAt, exe }` (`game/sim/world.ts`), sent as `{ type: "order", kind, target, field }` and refused with a validator's reason (plan 44).
- The Culture is a quest reward only and gates the drone core (plans 36 and 49).

## The drone

| Attribute | Proposed |
|---|---|
| Grid | small, 4 by 4 by 3 at most |
| Core | one Drone core, cube: 2 Alloy, 1 Glass, 1 Culture; −1 U/s while running; needs a Refinery welded; R4 |

As built: a drone costs 3 Aluminum ingot, 1 Ceramic and 1 Glass (`DRONE_COST`, `game/sim/drones.ts`), all made in the home sector, and one drone a base needs only its Computer. The Culture is sold only by Archives, which sit in the core, far from a rim home, so the Culture core above waits until a Culture is obtainable within a lane of home (a home Supply row or a job's pay); `game/scripts/trade-path.mjs` fails if a block or the drone comes to cost an exotic that no NPC base at home or a lane away trades.
| Must carry | the core and at least one Thruster |
| Holds | 10 per Cargo; the core holds nothing |
| Moves | at a quarter of a ship's Autopilot speed limit, by the same flight profile (plan 13), within one sector |
| Mines | 1 ore per 40 s per Drill (a ship by hand: 1 per 2 s), so a drone with one Drill does in a day what a person does in about an hour |
| Power | its own Solar panels and Batteries; docked, the base's (plan 48). A dark core stops the order where it is |
| Built | at a base with a free Pad: Found drone lays a core frame on the Pad as a new grid, edited at the Ship level of the zoom path pointed at the drone, welded from the base's pool |
| Belongs to | the crew of the base it was founded at; any member can order it |
| Count | at most 4 per crew in v1, which bounds the fast-forward |

## Orders as data

A ship holds one order; a drone holds one standing order and repeats it. Both are one record, so the Autopilot runs both with the same legs.

```
Order {
  kind: "go" | "scoop" | "haul" | "return" | "warp" | "mine" | "trade" | "job"
  target, field                  // as built, for one-off orders
  standing?: {
    from: GridRef | FieldRef     // a base, the hub, a field on a surface
    to: GridRef                  // a base or the hub, with a Pad
    items: string[] | null       // null is every kind in the source
    threshold: number            // start a trip when the source holds this many of items
    keep: number                 // leave this many of each item at the source
    row?: number                 // trade: the NPC table's row (plan 33)
    job?: string                 // job: the job's id (plan 34)
  }
  state: "waiting" | "loading" | "flying" | "unloading" | "blocked"
  reason?: string                // the refusal string while blocked
  trips: number, moved: Record<string, number>, since: number
}
```

| Kind | From | To | One cycle |
|---|---|---|---|
| Haul | a base or the hub | another, with a free Pad | wait for the threshold, fly to the source's Pad, load up to capacity less `keep`, fly, unload into the destination's pool |
| Mine | a field on a surface, or Regolith loose in a sector | a base or the hub | mine until full at the drone's rate, fly, unload |
| Trade | a crew's base | an NPC base | load the row's takes, fly, take the row as often as the load allows (plan 33), fly back, unload |
| Job | an NPC base | the job's destination | a non-rush Carry job (plan 34) as one cycle; the order ends with the job |

- **Threshold.** The default is the drone's capacity, so a drone never flies half empty; a crew lowers it to keep a base fed (a Generator's Carbon).
- **Chaining.** A standing order is its own chain of legs; there is no list of orders. A crew that wants two routes builds two drones.
- **What ends one.** A Cancel from any crew member, a new standing order (which replaces it), the job finishing, or the drone being ground. Nothing else ends it; a blocked order waits.
- **Blocked.** The order waits with a reason and resumes by itself when the reason clears: `SOURCE SHORT 12/20`, `DEST FULL`, `NO FREE PAD AT <BASE>`, `DARK`, `NO FLIGHT ENGINE`, `DRONE LOST`.
- **Ships.** A ship can be given a standing Haul too, run by its Autopilot while the owner is away. It ends when the owner takes the stick or gives any other order.
- **One sector.** Both ends of a standing order are in the drone's sector in v1. Routes across lanes wait on fuel (plan 13) and a per-sector hub (plan 41's Open 4).

## The day clock

- A drone's legs are computed in closed form: the flight time of the Autopilot's profile at the drone's speed, a fixed 10 s to load or unload, and the mining time at its rate. Nobody needs to be online.
- On wake, the fast-forward runs drones on the same 5 s economy steps as the machines (plan 48), so a drone hauling a base's Furnace output sees the output the Furnace made, and a destination that fills mid-absence blocks the drone at that hour.
- At most 4 drones a crew keeps the step count within plan 48's 2000.

## At the map

| Thing | Drawn as |
|---|---|
| A drone | its own pieces as a mark, like a ship's (plan 22), in lavender rather than the crew's chartreuse, at every level where ships show |
| Its route | a faded dashed lavender line from source to destination, only while the drone or one of its ends is selected; a blocked route dashed in peach |
| A drone in a lane | not in v1 (one sector) |
| Telemetry, drone selected | `DRONE:`, `ORDER: HAUL PLANET BASE -> HUB`, `WAIT: 12/20 ALUMINUM INGOT` or the reason, `TRIPS: 14`, `CAP:` and the cargo by kind |

Giving an order: select the drone, then its Orders row (More, and the second action while a drone is selected, a row plan 44 would add), tap the source and the destination, adjust the threshold on a stepper that starts at the capacity, and confirm. Cancel is the same menu's last row. Nothing about drones is on screen uninvited.

## Loss

- A drone is a grid: shots and bites strike it by plan 40's ray. A loaded drone counts as loose ore for a grazer's seeking, so a busy route draws threat; the Turrets at its two ends cover the ends, not the middle.
- A drone whose core falls to a frame is a wreck where it is, with its cargo, its order `blocked` with `DRONE LOST`. The core frame drops half its cost (1 Alloy; the Culture rounds to nothing), so welding the core back costs a Culture again. That is the price of an undefended route.
- A crew recovers the cargo by grinding the wreck into a ship (plan 40's wreck rules, no loaner) or rebuilds the core, after which the order resumes.

## The away log

| Event | Line |
|---|---|
| Trips while away | `DRONE KITE: 6 TRIPS, PLANET BASE -> HUB, 120 ALUMINUM INGOT.` (one line per drone per wake) |
| Blocked | `DRONE KITE WAITING: HUB FULL SINCE 3H 10M.` |
| Lost | `DRONE KITE LOST AT HD 4471 II. WRECK HOLDS 18 REGOLITH.` |
| Trade | `TRADE: KESSLER DEPOT TOOK 12 STEEL, GAVE 2 ISOTOPE.` (plan 33) |
| Job | `JOB DONE: OLM WORKS. +1 STANDING AT KESSLER DEPOT.` (plan 34) |
| Order changed | `DRONE KITE: NEW ORDER, MINE FIELD 3 -> HUB.` |

## Messages

New messages from a client, each checked by a validator in `sim/world.ts` whose refusal string the bar greys with (plan 44):

| Message | Does | Refusals |
|---|---|---|
| `{ type: "drone", op: "found", structure, pad }` | lays a Drone core frame on a free Pad of a base the sender belongs to, as a new grid | `NO FREE PAD`, `NOT YOUR BASE`, `4 DRONES ALREADY`, `WELD A REFINERY FIRST` |
| `place`, `remove`, `weld`, `turn` with `drone` in place of `structure` | edits the drone's pieces, as ship editing takes the ship's id | `NOT ON A DRONE` for a base block |
| `{ type: "standing", drone, order }` | sets or replaces the standing order | `NOT YOUR CREW'S DRONE`, `NO PAD AT <BASE>`, `NOT IN THIS SECTOR`, `NO DRILL` (mine), `STANDING 2 OF 3` (trade row) |
| `{ type: "standing", drone, cancel: true }` | ends it | `NO ORDER` |
| `{ type: "standing", ship, order }` | a standing Haul for the sender's own ship | `NOT YOUR SHIP` |
| `{ type: "name", drone, name }` | names it, under the ship-name rule (plan 45) | `NAME TAKEN` |

The server needs nothing new outbound: the state broadcast carries `drones` (pieces, items, position, order and state) beside `ships`, and log lines go in `log`.

## Built in v1

The smallest version a group can play, in `game/sim/drones.ts` and `game/client/drones.js`. Where it departs from the plan above, the plan stays the rule and this is the approximation.

- **A drone is an entity, not a grid.** It belongs to the base it was built at; it has no pieces, cannot be edited or lost, and draws no Power. Built from the base Computer's panel (Build drone) for 3 Aluminum ingot, 1 Ceramic and 1 Glass from the ship's cargo and the base's pool, with the ship at the base. Names come from a short bag (KITE, WREN, TERN, ...).
- **One order a drone:** source, destination, item (one kind or any) and threshold (1 to 10). The source is a base's pool (the hub included) or the loose ore an Extractor spills at its planet; the destination is a base or the hub. NPC bases are neither (trade is plan 33's). Both ends are in the base's sector. No `keep`, no mine, trade or job kinds.
- **The cycle:** wait at the source until it holds the threshold (`THRESHOLD MET` in the log), load up to 10 in 10 s, fly a straight line between the two ends' moving positions at 400 units a second (a planet's base to the hub is about five minutes), unload in 10 s, fly back. A one-trip order ends after its unload and waits for Run again.
- **The gate (plan 50):** a Core Mk.1 base builds one drone and gives it one-trip orders only (`NEEDS A CORE MK.2` on Set standing order); Mk.2 adds standing orders; Mk.3 allows four drones (`NEEDS A CORE MK.3` on a second drone below it). The tier is `coreTier()` from `sim/cores.ts` (Mk.1 while the Computer is dark); a standing order whose base drops below Mk.2 stalls with `NEEDS A CORE MK.2` at its next trip.
- **Stalls** wait and resume by themselves, logged once when they start: `NO ROOM AT <BASE>` (the destination full, before loading or with a load aboard), `NO SOURCE AT <PLACE>` (the base gone, or the Extractor ground), `NO DESTINATION`.
- **The away log:** while away, one line per drone with its trips, `DRONE KITE: 7 TRIPS, TEST BASE -> HUB, 70 ALUMINUM INGOT`, and one per stalled drone, `DRONE KITE WAITING: NO ROOM AT HUB SINCE 3H 0M`. Live, each trip, threshold and stall is a line.
- **The day clock:** drones advance every tick and on each of the fast-forward's economy steps, so a drone hauling a Furnace's output sees what the Furnace made; when a drone serves an Extractor, the fast-forward spills its ore step by step too.
- **At the map:** a lavender diamond at its position in space (peach while stalled) and a faint line from its leg's start to its end while it flies, at the system and planet levels; not on a surface or in a building mode, and no selection or telemetry block.
- **Messages:** `{ type: "drone", op: "found", structure }`; `{ type: "standing", drone, order: { from, to, item, threshold, standing } }`, `{ type: "standing", drone, run: true }` and `{ type: "standing", drone, cancel: true }`, refused with the strings above plus `NO SUCH DRONE`, `NOT NEAR THAT STRUCTURE`, `NO COMPUTER`, `THRESHOLD 1 TO 10`, `ALREADY RUNNING` and `NO ORDER`. Building and ordering need the ship at the base and the edit right there (crew, plan 23's access). A cancel with a load aboard delivers it first.
- **State:** `drones` in the world document (v15), an empty list on older worlds.
- **Test:** `node scripts/drones-path.mjs` (in `npm test`).

## Open

1. How a drone is drawn and controlled at the map (plan 31, Open 1).
2. Which rung drones open at (plan 31, Open 2, proposed Tier 2 there).
3. Whether a drone can be lost to threat (plan 31, Open 3).
4. Whether standing orders cross lanes.
5. Whether a base can prioritise which drone docks first.

## Proposed

1. A ship-like mark in lavender with its route on selection; ordered through its own menu, never piloted.
2. R4, by the Culture in its core, replacing plan 31's Tier 2: a drone is what other people's help buys, and it removes the chore of hauling (plan 36's rule for a rung).
3. Yes, as Loss above.
4. Not in v1.
5. No: Pads are taken first come; a drone that finds none waits with `NO FREE PAD AT <BASE>`.

## Depends on

- Plan 31 for drone rates and the day clock; plan 48 for the economy step and Power; plan 03 for fast-forward.
- Plan 22 for marks drawn from pieces; plan 21 and 47 for editing and blocks; plan 23 for Pads.
- Plan 40 for damage and wrecks; plans 33, 34 and 49 for trade, jobs and the Culture.
- Plan 44 for the Orders row; plan 15 for the log.

## Exit test

- `scripts/drones-path.mjs` (headless, beside `blocks-path.mjs`; it tests what Built in v1 lists, so the grazer line below has no test): a drone founded at a planet base and welded with its core, a Thruster and two Cargo; a standing Haul to the hub with threshold 20 Aluminum ingot; 24 hours of away time move every whole load the base's Furnace made, to within one load; the hub filled to capacity blocks the drone with `DEST FULL` at the hour the log names.
- The same drone bitten by a grazer to a wreck: the order reads `DRONE LOST`, the wreck holds its cargo, and welding a new core resumes the route.
- Each message in the table refused with its string by the validator and accepted when the reason clears.
- A crew sees `DRONE KITE: 6 TRIPS` on drop-in after a night away.
