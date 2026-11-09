# The build menu

Written 2026-11-09. Replaces the picker layout of plan 21 (the recent row with the `apps` drawer, and Colour and Miter under the row) and the picker rows of plan 38's input table. The pieces, the grids, the welding and the camera-relative orientation of plan 21 stay.

![Fig. M1. The build row closed, the menu on Structure, the menu on Thrusters, and the rules](img/build-menu.svg)

## Summary

While editing, one row sits right above the base toolbar: the selection tool first, then the menu button (a 9-grid), then the recents trailing right with the current block first. The modifiers stack above the row: colour, shown as a sphere, then orientation. The menu opens above the row with tabs along its bottom and the selected tab's variants above them. A variant groups the types of one block: Structure (today's armor) shows every shape at once as a grid, and every other tab is a vertical list so the names read; Thrusters nests every engine in one list.

## Settled

1. **The build row** sits directly above the base toolbar (plan 44's bar), left to right: Select, Menu (a 9-grid icon), then the recents. The current block is the first recent; the others trail right, most recent first, at most five in all.
2. **The modifiers** stack above the row: Colour, drawn as a sphere in the current colour, then Orientation (rotate, the low side lettered on it).
3. **The menu's bottom row is tabs.** Above them are the selected tab's variants.
4. **Structure** is the new name for the standard blocks (armor). Its variants are its shapes, the kinds, shown together as a grid.
5. **Every other tab is a vertical list**, one block per row with its name, so the labels are clear. Thrusters nest in one tab: every engine is a row of it.

## Proposed

Each is a reading of the request, drawn that way in Fig. M1, to be confirmed.

1. **The Structure grid is kind by miter**: columns cube, slope, corner, inner corner; rows straight, convex, concave; the cube has one cell. Miter therefore leaves the modifiers (plan 21's Miter button goes), and `,` and `.` keep stepping it.
2. **Material is a segment at the top of the Structure panel**: Light, Heavy, Titanium (the three `shape: "any"` blocks in `sim/catalog.ts`). Locked materials are grey with their reason.
3. **Tabs from the catalog**: Structure; Thrusters (Flight engine, Flight engine Mk2, Launch thrusters, Ion thruster, Launch thrusters Mk2, and Wheels); Power (Generator, Solar panel, Battery, Large battery, Reactor); Machines (Furnace, Refinery, Foundry, Alembic, Fabricator, Drill, Extractor, Condenser); Storage (Cargo, Storage); Core (Cockpit, Computer Mk.1 to Mk.5, Sensor, Heat Shield, Pad, Warp core). Rows sort by stage. A block hidden on this grid today (`blockState().hidden`) is left out, and a tab with no row left hides.
4. **A list row** is the thumbnail, the name, the catalog's `does` line, and the stage; a block the crew has not learned or cannot place is grey with its reason, and a tap on an unlearned one learns it (plan 56), as the drawer does now.
5. **A pick** makes the block current, moves it to the head of the recents and closes the menu. The menu button, Escape, Select or a tap on the world also close it. The menu and the inventory never stack (#173's rule).
6. **The modifiers hide while the menu is open**; thumbnails in the menu draw in the current colour and orientation, so the choice still shows.
7. **The modifiers sit over the current block**, the first recent, so they read as acting on it.
8. **Select is a tool, not a block.** With it on, a tap picks a placed block (ringed in chartreuse) and the modifiers act on that block: Colour recolours it, Orientation turns it. Turning on three axes is plan 42's (a full orientation per piece); until that lands, Orientation turns the low side as E does today.

## Open

1. Where Wheels go: in Thrusters (proposed) or a Drive tab of its own.
2. Whether Heavy and Titanium armor are the Structure panel's segment (proposed) or rows of a list like every other tab.
3. Whether the Computers Mk.1 to Mk.5 collapse to one row showing the next placeable rung, since only one Core is placed per grid (plan 50).
4. Touch: whether a long press on a recent opens its tab in the menu.
5. Controller (plan 38): the D-pad walks the tabs with LB and RB and the variants with the D-pad, A picks, B closes; to be checked against plan 38's table.

## What changes in the code

1. `client/picker.js`: the row becomes Select, Menu, recents; the drawer becomes the menu with a tab model (`TABS` built from `BLOCKS` by a `tab` field or a table in the picker) and two renderers, the Structure grid and the list. Colour moves into a sphere button; Miter goes.
2. `sim/catalog.ts`: a `tab` on each block, or a client-side table if the sim has no use for it.
3. `client/main.js`: `placePanels()` stacks the modifiers above the row and the menu above the row; the Select tool's tap path picks a placed piece and routes Colour and Orientation to it (`recolor` needs a message beside today's turn).
4. `client/index.html`: styles for the tabs, the grid and the list rows.
5. Plans 21 and 38: the picker lines point here.

## Exit test

`scripts/buildmenu-path.mjs` in `npm test`: the tab table covers every catalog block exactly once; on a ship grid and a base grid the hidden blocks are absent and an empty tab hides; a pick puts the block at the head of the recents and closes the menu. A screenshot of each of the three states of Fig. M1 in the game, at desktop and phone width.

## Depends on

Plan 21 (pieces, orientation), plan 42 (rotation on three axes), plan 38 (keys and the controller), plan 44 (the base toolbar), plan 47 (the catalog), plan 56 (learning from the picker), #183 (the selection tool).
