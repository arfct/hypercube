# The build window

Amended 2026-11-15: the checklist moves into this window ([52-first-session.md](52-first-session.md)). Materials is the last tab. The next step's block and the materials it still needs carry a chartreuse dot (the row, its tab, the window button and the Edit button); the next block is listed with All off even when unlearned, and its riddle gives way to the step's how in chartreuse. Materials lists only the items the crew has found or the next step needs; a needed item shows where it is found or what makes it in chartreuse, Rows carry buttons on their right in place of tap instructions: an unlearned block has Research (`science`); an item with a bed has Scan (`radar`, once researched: with a Material sensor on that face it shows every field of the item's ore there, plan 47) then Go (`near_me`: the ship drives to the nearest known bed, a field seen or scanned, or a seen rock for Stone, and collects). A button that may not run is greyed with its reason.

Written 2026-11-09. Replaces the picker layout of plan 21 (the recent row with the `apps` drawer, and Colour and Miter under the row), the picker rows of plan 38's input table, and the catalog sheet of issue 191: the catalog is part of this window, with no window or mode of its own. The pieces, the grids, the welding and the camera-relative orientation of plan 21 stay.

![Fig. M1. Editing with the window closed; Structure; Motion with All off; Systems with All on; Materials opened with K outside editing](img/build-menu.svg)

## Summary

While editing, one row sits right above the base toolbar: Select, the window button (a 9-grid), then the recents with the current block first. Colour, shown as a sphere, and Orientation stack above the row. The window's bottom row is the tabs, icons without labels (Structure, Supply, Refinement, Power, Motion, Systems, Materials) and above them are the tab's variants. Structure shows the cube as a row with its cost and every other shape of the chosen material under it as a grid; every other tab is a list whose rows say what the block provides and what it takes to build. An unlearned block shows only its name, its price and a riddle. A switch named All at the end of the tab bar, off by default, shows what cannot be built now as well.

## Settled

1. **The build row** sits directly above the base toolbar (plan 44's bar): Select, the window button, then the recents. The current block is the first recent; the others trail right, most recent first, five in all.
2. **The modifiers** stack above the row: Colour, a sphere in the current colour, then Orientation.
3. **The window's bottom row is tabs**, with the selected tab's variants above.
4. **Structure** is the new name for the standard blocks (armor); its variants are its shapes (item 9).
5. **Every other tab is a vertical list**, one block per row: the name and its state, what it provides (the catalog's `does`), and what it takes to build (its cost). Every engine nests in one tab.
6. **One window.** The catalog sheet (`client/catalog.js`) and its Catalog mode go; what it showed is this window's rows and its Materials tab.
7. **All** is a switch at the right end of the window's bottom bar, after the tabs, off by default. Off, the window lists only what can be built here now; on, it also lists what is not learned and what is past the grid's Core. It persists in localStorage.
8. **One row per Computer**: Computer, Mk.2, Mk.3, Mk.4 and Mk.5 are five rows of Systems.
9. **The cube sits above the other shapes** in Structure, as a row like a list row: the cube, what it provides and what it takes to build, for the chosen material. The slopes, corners and inner corners are the grid under it.
10. **An unlearned block hides its details.** Its row shows the name, the price to learn and a riddle in place of what it provides and what it takes; a tap learns it (plan 56), and the details show from then on. Each block carries its riddle (Riddles, below).

## Proposed

1. **Tabs**, each block in exactly one, rows sorted by stage. The tabs are icons along the window's bottom, Material Symbols Sharp at weight 100, with no labels: the name is the `title` and `aria-label`. In this order:
   - **Structure** (`deployed_code`): Light, Heavy and Titanium armor.
   - **Supply** (`package_2`): Drill, Extractor, Condenser, Cargo, Storage.
   - **Refinement** (`science`): Furnace, Alembic, Fabricator, Refinery, Foundry.
   - **Power** (`bolt`): Generator, Solar panel, Battery, Large battery, Reactor.
   - **Motion** (`rocket`): Wheels, Flight engine, Flight engine Mk2, Launch thrusters, Ion thruster, Launch thrusters Mk2, Warp core.
   - **Systems** (`memory`): Cockpit Mk.1 to Mk.5, Computer Mk.1 to Mk.5, Sensor, Heat Shield, Pad.
   - **Materials** (`category`): every item the crew has discovered, where it is found or what it is made from, and in which machines (today's catalog item list). With All on, an undiscovered item is a row with its riddle. Last, since it lists items, not blocks (amended 2026-11-15).
2. **The Structure grid** holds slope, corner and inner corner in every miter, in the material picked by a Light, Heavy, Titanium switch at the top of the tab; the cube row's cost is that material's (one cell takes one). Miter leaves the modifiers; `,` and `.` keep stepping it.
3. **Opening.** The window button opens it while editing; a tap on a block picks it, makes it current, puts it at the head of the recents and closes the window. K, the inventory sheet's head and the More row open it anywhere; outside editing a tap on a block learns it if unlearned and otherwise does nothing. Blocks this grid can never hold are always left out while editing, and a tab with nothing left hides. With All on, a learned block past the grid's Core is grey with its reason (`NEEDS A CORE MK.3`).
4. **The window and the inventory never stack** (#173's rule); Escape, the window button, or a tap on the world close it.
5. **The modifiers hide while the window is open**; the thumbnails draw in the current colour and orientation, as SVG (`client/render/thumbs.js`: the world's geometry and shades, back faces dropped, faces in painter's order, edges clipped where a nearer face covers them), so they stay sharp at every size.
6. **Select is a tool, not a block.** With it on, a tap picks a placed block and the modifiers act on that block: Colour recolours it, Orientation turns it. Three-axis turning is plan 42's; until it lands, Orientation turns the low side as E does today.

## Riddles

One line each, in the Reader's voice of plan 11; `hint` on each block in `sim/catalog.ts`. A riddle names what the block is for, never the item or number its details would give.

| Block | Riddle |
|---|---|
| Light armor | Between the Art and the void. |
| Heavy armor | The first wall, thrice as heavy. |
| Titanium armor | A wall the fire does not take. |
| Pad | A place to come down. |
| Cockpit | Where the hand sits. |
| Cockpit Mk.2 | The hand reaches wider. |
| Cockpit Mk.3 | The hand learns a third floor. |
| Cockpit Mk.4 | A hand for a long keel. |
| Cockpit Mk.5 | A hand the size of a hall. |
| Computer | The reader of the house. |
| Computer Mk.2 | The reader's second tongue. |
| Computer Mk.3 | The reader's third tongue. |
| Computer Mk.4 | The Library's own tongue. |
| Computer Mk.5 | A reader that knows the stars. |
| Cargo | A belly that travels. |
| Wheels | To go round, not up. |
| Storage | A belly that stays home. |
| Antigravity field | Weight let go, for black earth. |
| Furnace | The first fire: two become one. |
| Generator | Black stone into current. |
| Material sensor | It hears the ore under the dust. |
| Alembic | The Art's second door. |
| Solar panel | A leaf that drinks the star. |
| Battery | A jar that keeps lightning. |
| Flight engine | Fire that climbs the seams. |
| Launch thrusters | From the face to the sphere. |
| Ion thruster | A whisper that pushes. |
| Fabricator | Where the Art makes rare metals. |
| Extractor | A mouth that never closes. |
| Drill | Patience, sharpened. |
| Launch thrusters Mk2 | Enough fire to break the well. |
| Refinery | The second fire: three to two. |
| Heat Shield | A skin against the sun's breath. |
| Condenser | It breathes the sky in, slowly. |
| Reactor | A small sun fed light metal. |
| Large battery | A cistern of lightning. |
| Foundry | The last fire: nothing is lost. |
| Folding Core | The fifth essence, spent. |

Items get a riddle the same way (`hint` on each item), written with the item catalog's change; Quintessence's is drawn in Fig. M1.

## Open

1. Whether Materials splits by refinement tier (raw, refined, composite) to match issue 191's tiers. **Not in v1**; issue 191 holds icons by refinement tier (2026-11-10, plan 64).
2. Touch: whether a long press on a recent opens its tab. **Not in v1** (2026-11-10, plan 64).
3. Controller (plan 38): LB and RB step the tabs, the D-pad walks the variants, A picks or learns, B closes, Y flips All. **Not in v1** (2026-11-10, plan 64). The game's README lists it under what does not work yet.

## What changes in the code

1. `client/picker.js`: the row becomes Select, window, recents; the drawer becomes the window with the tab table and two renderers, the Structure tab (cube row, shape grid) and the list rows (name, provides, requires, or the riddle when unlearned), and the All switch. Colour becomes the sphere; Miter goes.
2. `client/catalog.js`: its item lines become the Materials tab, read from the same sim tables; its sheet, `#catalogSheet` and the block list go.
3. `sim/catalog.ts`: a `tab` and a `hint` on each block, checked by `check-catalog.mjs` so a new block cannot ship without them.
4. `client/main.js`: `placePanels()` stacks the modifiers and the window above the row; K and the inventory head open the window; the Select tool's tap path routes Colour and Orientation to the picked piece (a `recolor` message beside today's turn).
5. `client/index.html`: styles for the All switch, tabs, grid and rows; the seven tab icons added to the `icon_names` subset.
6. Plans 21 and 38 point here.

## Exit test

`scripts/buildmenu-path.mjs` in `npm test`: every catalog block has exactly one tab and a riddle; on a ship grid and a base grid the window leaves out what the grid cannot hold and hides an empty tab; with All off it lists exactly the blocks `lockReason` accepts; an unlearned row carries no cost or `does` text; a pick puts the block at the head of the recents and closes the window; a tap on an unlearned block sends `learn`; Systems has five Computer rows. Screenshots of the five states of Fig. M1 in the game, at desktop and phone width.

## Depends on

Plan 11 (the Reader's voice), plan 21 (pieces, orientation), plan 38 (keys and the controller), plan 42 (three-axis rotation), plan 44 (the base toolbar), plan 47 (the catalog), plan 56 (learning), issue 191 (the catalog), #183 (the selection tool).

## Fit (amended 2026-11-15)

From two screenshots Nicholas posted on 2026-11-15: an iPad in portrait with the build window's top off the screen, and a narrow Safari window where the crew line ran into the ship readout.

- Panels that rise from the bottom (the build window, the inventory, the menus) are placed in the frame fixed panels use. The bar sits at bottom 0, so its rect gives that frame's height; `innerHeight` is not read. An `innerHeight` 400 px too tall reproduces the iPad screenshot: the window's top lands at -312 px. That this is what Safari did is a hypothesis.
- After layout each such panel is measured again. A panel whose top is above the room kept at the top (the safe area plus 8 px, plus 40 px for the top readout on a screen over 700 px tall) shrinks, and its list scrolls. A panel past the right edge moves in.
- At 480 px wide or less the ship readout stacks under the telemetry at full width, and the crew line goes under both.
- A row's name and tag share the line when both fit whole; otherwise the tag wraps under the name, right-aligned. Only text wider than the whole row is cut with an ellipsis. The lines under them wrap, long words included. Under 600 px, All moves from the tab bar to the head beside Base and Ship, and the tabs share the bar at 44 px or more each.
- A scrolling section above a frame divider is clipped at the divider's stroke, so its text never shows below the line.
- `scripts/client-live.mjs --fit[=WxH,...] [--scale=N]` checks this at each size and text size. It covers every sheet, menu and build-window tab inside the view; no two pieces of HUD text overlapping; no row running past itself; and every window control inside the window.
- Type (2026-11-15): text in the jgs face has no added letter-spacing, because its advance is already the cell (0.5 em, `--cell-w`); the 0.02 to 0.1 em the stylesheets added took it off the grid. Lines are the cell's height (`--cell-h`), so jgs diagonals meet from line to line. Nothing is italic. Material names are in capitals wherever running text shows them (`client/catalog.js` `upItems`).
- Length (2026-11-15): a riddle, a guide step's how and an item row's line are each one line on a phone, 32 characters or fewer (`scripts/goals-path.mjs` checks the riddles and hows). A how leaves the block's cost to its row.

Renamed 2026-11-22 (plan 71, the Introduction addendum): The riddle table's rows carry the names the game now shows, Antigravity field (was Flight engine), Flight engine (was Flight engine Mk2) and Crucible (was Kit), because `npm run check` reads them. The text above keeps the names as written.

Renamed 2026-11-22 (plan 71, the Introduction addendum): the rows naming the Warp core carry the name the game now shows, Folding Core, and "a fold" where they said "a jump", because `npm run check` reads them. The text above keeps the names as written.
