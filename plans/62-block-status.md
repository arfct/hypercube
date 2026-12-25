# Block status: cargo contents and production pulses

Written 2026-11-10, from issue #184's Machine state item ("a running machine looks the same as an idle one... animation when powered and when producing") and the cargo-colour note in #191. Amends plan 25 (Products play on the next half beat, not the next beat) and plan 47's models (Storage's four bins are open). Takes up #184's "animation when powered and when producing" and the sound timing; the progress bar, the inspect screen, the recipe display and the on/off toggle stay in #184.

## Settled

1. **Blocks show their status.** Cargo blocks show what they hold; production blocks show when they are running and pulse when they produce an item.
2. **The pulse comes with the item's tone.** It lands on the next half beat after the production, the same instant the product's tone sounds, on the music's global tempo (plan 25's grid, the eighth of 44 to 58 bpm).
3. **Ship and base both,** and every grid drawn: other players' bases and ships pulse the same way, their tones at 0.6 and panned as plan 25 has them.

## How cargo is stored

The sim keeps cargo as one pool per grid, by kind, not per block: a ship's `items` up to `shipCap` (10 per Cockpit, 10 per Cargo), a base's `items` up to `structureCapacity` (20 of the base's own, 50 per Storage). No block knows its own contents. The client therefore deals the pool out over the grid's bins for drawing; nothing in the sim changes.

## Proposed

1. **The holders that draw contents** are the open bins: Cargo (a ship's, 10) and Storage (a base's, 50, four bins of 12.5). The Cockpit's 10 and the base's own 20 have no bin and are dealt last, so a grid with a bin shows contents from the first item.
2. **Dealing.** The pool's kinds are sorted by count, most first (then by name), and laid end to end; the welded bins take that run in piece order, each up to its capacity. A bin's share is therefore mostly one or two kinds, and the bins together read as a bar graph of the pool (#191's cargo colours).
3. **What a bin shows: a tray of item cubes.** A Cargo bin holds a 3 x 3 tray, a Storage bin a 2 x 2 tray (each of its four bins). One cube stands for a ninth (a quarter) of the bin's capacity; the count is `ceil(slots x fill)`, so anything held shows one cube and only a full bin shows them all. A 3 x 3 tray fills centre first, then the edges' middles, then the corners, so a nearly empty bin's cubes sit where its walls hide them least. Each cube is drawn in the colour of the kind at its place in the run (the item's catalog colour on its lines, the page's dark faces). The tray's floor rises with the fill: empty it sits on the bin's floor, full the cubes' tops are flush with the rim, so a full bin reads as a lid of coloured squares from every three-quarter view and from overhead. Storage's four bins become open (a hollow square tube on the plinth, like Cargo's) so their trays show.
4. **Production blocks** are the machines, `machineOf(block)`: the Kit (the Cockpit, on a ship), Furnace, Refinery, Foundry, Alembic and Fabricator; plus the Condenser, which makes one unit of its planet's gas every 60 s. The Extractor spills loose ore onto the ground rather than making a product, the Generator burns fuel, and neither pulses.
5. **Production is derived from state, not sent.** A machine produced when its piece's `batch` was cleared or replaced between two states (plan 25's `productsOf`); a Condenser when its accumulator `acc` fell. `productsOf` gains the piece's id, so the pulse knows which block. The first state and a resync play nothing (plan 25).
6. **The timing rule.** On seeing a production in a state message at wall time `now`, the client schedules both the pulse and the tone at `nextHalfBeat(now) = epoch + ceil((now - epoch + 0.02) / h) x h`, with `h = 30 / tempo` seconds (one eighth; the beat is a quarter) and `epoch` the start of the UTC day, the origin of plan 25's song time (`Date.now() / 1000 mod 86400`). Every production seen inside one half beat lands on the same instant. One scheduler (`client/pulse.js`) returns the time; the tone is played at that time converted to the audio clock, and the pulse is drawn when the frame's wall clock passes it. The tempo comes from the sector's piece (`piece(seed, class)`), so pulses keep the grid when sound is off or not yet unlocked.
7. **The pulse:** the block (its model's faces and lines) scales about the middle of its cell's floor, up to 1.14 over 60 ms, then back with an exponential fall (time constant 120 ms), gone at 500 ms; its lines flash in the product's colour on the same envelope, from full back to the block's own colour (the scaled copy hides the block under it, so its lines stay at full opacity). Under a fast tempo (the shortest half beat is 517 ms) a pulse ends before the next can start, so pulses do not overlap on one block.
8. **Idle and running.** Idle is the block as now. Running (a batch with time left, not dark, not paused; a lit Condenser with room) adds a faint copy of the block's lines in the colour of what it is making, its opacity breathing between 0.1 and 0.35 once per beat, in phase with the music. Dark and paused keep plan 48's dimmed colour and do not breathe.
9. **Reduced motion** (`prefers-reduced-motion: reduce`): no scale and no breathing; the pulse is the colour flash alone, and a running machine holds its overlay at 0.25.
10. **Where it draws:** a base's station, your ship's grid at the ship tier and every ship's mark (your vehicle on a surface, other players' ships). Frames do not pulse or show contents; while editing they still do on welded blocks.

## Open

1. The pulse size (1.14) and the breathing range are first guesses for a playtest. **Left for a playthrough by a person; nothing to build** (2026-11-10, plan 64).
2. Whether the Extractor's spill (its `acc` wrapping) should pulse too, with a tone for its ore. **Not in v1** (2026-11-10, plan 64).
3. #184's progress bar and recipe display. **Built**: a running producer draws a progress bar over its cell (a dim track, a cyan fill to the batch's fraction, in tenths), and a tap on a machine outside build mode opens its inspect panel (state, status line, inputs -> output as item tiles, progress, the on/off switch). The inventory sheet and the Computer's panel list each lab with what it makes and its state (plan 64).

## Depends on

Plan 25 (song time, the eighth grid, `productTune`), plan 46 (machines, batches), plan 47 (block models), plan 48 (dark machines).

## Built

2026-11-10, branch `block-status`: Proposed 1 to 10, client only (the sim already carried what was needed).

- `client/pulse.js` is the one scheduler (`nextHalfBeat`, `createScheduler`), the envelope, the breathing and the dealing (`dealContents`); `client/cues.js`'s `productsOf` names the piece and reads Condensers; `client/sound.js`'s `product()` takes the stamped wall time and plays at it on the audio clock (`audioAt`); `render/index.js`'s stations gain `fx(list)`, overlays kept beside the merged pieces so a pulse never rebuilds the station; `render/blockmodels.js`'s `contentParts` lays the trays, and Storage's bins are open tubes.
- Measured on a local world (tempo 53 bpm, half beat 0.566 s): two Kit batches seen 0.207 s and 0.415 s before their half beats, scheduled at half-beat indices 99259.0000002 and 99277.9999999 from the UTC day's start, each with its tone at the same time; a pulse frozen 0.031 s after its half beat shows the Kit scaled up with its lines part way to the product's colour, and under reduced motion at normal size with the flash alone.
- Not yet verified on screen: a Storage block's trays, the running overlay's breathing, a Condenser's pulse, other players' pulses.

## Exit test

- `npm test` with `scripts/pulse-path.mjs`: `nextHalfBeat` for given now, tempo and epoch lands on the grid and strictly after now; several productions inside one half beat share one time; the pulse and the tone of one production share the time; the envelope's peak, end and the reduced-motion case; the dealing of a pool over bins (counts, order, full trays).
- Screenshots at 1280 x 800: a cargo bin holding items, a full one; a machine frozen mid-pulse; a log of scheduled pulse times against the beat grid for a few productions.
