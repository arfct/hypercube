# The build and catalog window

Written 2026-11-09. Replaces the picker layout of plan 21 (the recent row with the `apps` drawer, and Colour and Miter under the row), the picker rows of plan 38's input table, and the catalog sheet of issue 191 as a separate window: the catalog becomes a mode of the build window. The pieces, the grids, the welding and the camera-relative orientation of plan 21 stay.

![Fig. M1. Editing with the window closed; Build mode on Structure and on Motion; Catalog mode on Refinement](img/build-menu.svg)

## Summary

While editing, one row sits right above the base toolbar: Select, the window button (a 9-grid), then the recents with the current block first. Colour, shown as a sphere, and Orientation stack above the row. The window has two modes, Build and Catalog. Its bottom row is the tabs (Structure, Motion, Power, Refinement, Supply, Systems) and above them are the tab's variants. Structure shows every shape of the chosen material at once as a grid; every other tab is a labelled list. Build mode picks a block to place; Catalog mode shows what each block and item costs and makes, learns blocks, and adds a Materials tab for the items.

## Settled

1. **The build row** sits directly above the base toolbar (plan 44's bar): Select, the window button, then the recents. The current block is the first recent; the others trail right, most recent first, five in all.
2. **The modifiers** stack above the row: Colour, a sphere in the current colour, then Orientation.
3. **The window's bottom row is tabs**, with the selected tab's variants above.
4. **Structure** is the new name for the standard blocks (armor); its variants are its shapes, shown together as a grid.
5. **Every other tab is a vertical list**, one block per row with its name. Every engine nests in one tab.
6. **One window, two modes.** Build and Catalog are a switch in the window's head. The catalog sheet (`client/catalog.js`) stops being its own window.

## Proposed

1. **Tabs**, each block in exactly one, rows sorted by stage:
   - **Structure**: Light, Heavy and Titanium armor.
   - **Motion**: Wheels, Flight engine, Flight engine Mk2, Launch thrusters, Ion thruster, Launch thrusters Mk2, Warp core.
   - **Power**: Generator, Solar panel, Battery, Large battery, Reactor.
   - **Refinement**: Furnace, Alembic, Fabricator, Refinery, Foundry.
   - **Supply**: Drill, Extractor, Condenser, Cargo, Storage.
   - **Systems**: Cockpit, Computer Mk.1 to Mk.5, Sensor, Heat Shield, Pad.
   - **Materials**, Catalog mode only: every item the crew has discovered, with how it is made (today's catalog item list).
2. **The Structure grid** holds every kind in every miter (the cube in one), in the material picked by a Light, Heavy, Titanium switch at its top. Miter leaves the modifiers; `,` and `.` keep stepping it.
3. **Build mode** opens from the window button while editing. A tap picks the block, makes it current, puts it at the head of the recents and closes the window. A block the crew has not learned is grey with its price and a tap learns it (plan 56); one it cannot place here is grey with its reason. Blocks this grid can never hold are left out, and a tab with none left hides.
4. **Catalog mode** opens from K, the inventory sheet's head and the More row, anywhere. It shows every block on every grid. A tap opens the row in place: cost, what it draws or makes, its stage, and Learn when unlearned. Nothing is placed from it. Build is greyed in the switch when not editing; switching to Build while editing keeps the tab.
5. **The window and the inventory never stack** (#173's rule); Escape, the window button, or a tap on the world close it.
6. **The modifiers hide while the window is open**; the thumbnails draw in the current colour and orientation.
7. **Select is a tool, not a block.** With it on, a tap picks a placed block and the modifiers act on that block: Colour recolours it, Orientation turns it. Three-axis turning is plan 42's; until it lands, Orientation turns the low side as E does today.

## Open

1. Whether Computer Mk.1 to Mk.5 collapse to one row showing the next rung, since a grid holds one Core (plan 50).
2. Whether Materials splits by refinement tier (raw, refined, composite) to match issue 191's tiers.
3. Touch: whether a long press on a recent opens its tab.
4. Controller (plan 38): LB and RB step the tabs, the D-pad walks the variants, A picks or opens, B closes, Y switches mode.

## What changes in the code

1. `client/picker.js`: the row becomes Select, window, recents; the drawer becomes the window with the tab table and two renderers, the Structure grid and the list. Colour becomes the sphere; Miter goes.
2. `client/catalog.js`: its block and item lines become the Catalog mode's row details and the Materials tab, read from the same sim tables; its sheet and `#catalogSheet` go.
3. `sim/catalog.ts`: a `tab` on each block, checked by `check-catalog.mjs` so a new block cannot ship without one.
4. `client/main.js`: `placePanels()` stacks the modifiers and the window above the row; K and the inventory head open the window in Catalog mode; the Select tool's tap path routes Colour and Orientation to the picked piece (a `recolor` message beside today's turn).
5. `client/index.html`: styles for the head switch, tabs, grid and rows.
6. Plans 21 and 38 point here.

## Exit test

`scripts/buildmenu-path.mjs` in `npm test`: every catalog block has exactly one tab; on a ship grid and a base grid Build mode leaves out what the grid cannot hold and hides an empty tab; Catalog mode lists every block; a pick puts the block at the head of the recents and closes the window; a learn from either mode sends `learn`. Screenshots of the four states of Fig. M1 in the game, at desktop and phone width.

## Depends on

Plan 21 (pieces, orientation), plan 38 (keys and the controller), plan 42 (three-axis rotation), plan 44 (the base toolbar), plan 47 (the catalog), plan 56 (learning), issue 191 (the catalog), #183 (the selection tool).
