# First session: the goals track and How to play

Amended 2026-12-27: How to play is the second tab of the introduction, beside Guide ([71-playtest-2026-11-22.md](71-playtest-2026-11-22.md), Introduction), cut to at most six rows: only what a player would not find alone. H, the strip, Settings and the Guide window's Goals open it.

Amended 2026-11-15: the checklist panel goes; the build window is the guide ([58-build-menu.md](58-build-menu.md)). The next step's block and the materials it still needs carry a chartreuse dot in the window, on its tab, on the window button and on the Edit button; a next block's riddle gives way to the step's how, and a needed material's to where it is found or what makes it, both in chartreuse; a tap on a material shows its nearest bed. Materials stay hidden until found or needed. The first step is Add a sensor to your vehicle, made from 3 Stone (plan 47; a Scan on a researched material's row shows its fields on that face), before Mine ore. Each step names its block, its materials or Place base (`sim/goals.ts`, `guideFor`). J and the overflow's Checklist row go; the log's `GOAL n/N` lines stay. How to play is cut to one paragraph of story and the movement and collection controls (Move: drive, double-click or double-tap, the Go menu, zoom; Collect: Collect, harvesting rock, the inventory); building is taught by the dots.

Amended 2026-11-11: one checklist per player, never per base. A base step counts at any base the player's ship is at or founded or is crew at, so visiting a base is enough; the per-base tracks of before merge into each follower's checklist. Leave the well counts from the base's planet, else the home planet.

Amended 2026-11-08: the ladder gains "Learn the Thruster" before the weld, and tracks become per player, every step still completing from the sim's state so a crewmate's work finishes it ([56-research.md](56-research.md), Decided 5).

A new group opens a world link and needs to know what to do next without a tutorial screen. This plan settles the two things that tell them: a goals track, a short ladder of steps from the first ore to the first warp shown in a compact panel, and a How to play sheet of seven lines. It fills the "First session" gap of [90-gaps.md](90-gaps.md). The climb's numbers and the time it takes are [36-tech-tree.md](36-tech-tree.md)'s; the generated jobs at the hub are [34-quests.md](34-quests.md)'s.

## Settled

- **No tutorial screens.** The game teaches through the goals panel, the greyed reasons on the bar and the picker (plans 44, 47), and the away log (plan 15).
- **The ladder is the tech tree's spine** (plan 36), one step a verb, and starts on the ground (2026-11-03, plan 22's ground start): mine ore (drive the rover to a field, Scoop or send the figure), smelt at the Kit, found a base on the surface, weld a Furnace, power it, refine at the base, weld a Thruster on your ship (the flight rung), reach orbit, trade at the depot, build a drone, leave the home planet (arid worlds need a Heat Shield, said in its how), weld a Chemistry Lab, Computer Mk.2, reach the Refinery, warp: fifteen steps. The drone and the trade steps were added after the first group build so the track names every system a crew meets in the first hour. Each step has one line of how, read from the sim's own rules (costs, where the ore is).
- **Steps complete from the sim's state**, checked once a second of sim time (`game/sim/goals.ts`, `tickGoals`), never from what the client claims. A step done out of order (a crewmate's Furnace first) counts. The log reads `GOAL 3/13: FOUND A BASE (SHOT)`.
- **Progress is shared by a crew, per base.** Every new ship starts on a track of its own (keyed by its ship id), since there is no hub to share. A ship moves to the track of the newest base it founds, or of the base it last set down on a pad at, and a track a ship moves to is started from the one it left, so nothing a crew has done is asked again. A crewmate who sets down at your base sees your progress, and their steps count for it.
- **The panel** (gone 2026-11-15; the build window guides, see the amendment above) sat under the top-left telemetry as jgs7 text (plan 24): `GOALS 3/13 <BASE>`, the next step and its how; a tap shows every step (`[x]` done, `[>]` next); the close button or J hides it; the overflow's Goals row or J shows it again. The choice persists per browser (`exo.goals`).
- **How to play** is a framed jgs7 sheet of seven lines (goal, move, zoom, mine, build, power, crew), keys and touch side by side, opened from the overflow's How to play row or H, closed by a tap or Escape. It does not open by itself, so headless drivers and returning players are not interrupted; the panel's first view carries `H: HOW TO PLAY`.
- **State.** `state.goals` (state v16): per base id, each done step with its sim time, and per ship name, its track. A world stored at v15 gets an empty record, and the first ticks credit what each crew already has.

## Open

1. Whether the ladder should continue past the first warp (Mk.3, the Warp drive, R4) once plan 36's upper rungs are built.
2. Whether a step should name its place (the moon with Tungsten ore) from the seed rather than the ore's planet types.
3. Whether a crew is a base (as built) or a membership list (plan 23).

## Proposed

1. Yes, one step per rung, added with the rung.
2. Yes, once the map marks ores by body; until then the how line names the planet types.
3. A base, until plan 23's membership exists; then a ship's track follows its home base.

## Depends on

- Plan 36 for the rungs; plan 50 for the Computer tiers; plan 47 for costs; plan 24 for the text; plan 38 for the keys (J, H); plan 23 for crews.

## Exit test

- `game/scripts/goals-path.mjs` (in `npm test`): every step completing from the state, the log line, two new ships on tracks of their own, founding copying it, setting down on a crewmate's pad joining theirs, a step done out of order, the v15 to v16 migration run twice.
- Screenshots at 1200 x 800 and 390 x 844: the compact panel, the full list, the How to play sheet, the overflow's Goals and How to play rows.
- A playtest ([../docs/playtest-template.md](../docs/playtest-template.md)) where a first-timer reaches the Furnace without being told anything outside the game.
