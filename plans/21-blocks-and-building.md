# Blocks and building

Amended 2026-11-09: the picker's layout (the recent row, the drawer, Colour and Miter under the row) is replaced by the build and catalog window, [58-build-menu.md](58-build-menu.md). The pieces, orientation and welding below stand.

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

## Settled

- The picker's controls under the recent row are Layer, Colour and Miter (the profile), one button each showing the current choice, each opening a small picker above it, then Rotate. The drawer holds the kinds and the blocks.

- A placed slope or corner turns in place by quarter turns (E clockwise, Q back, with the pointer over it), free and undoable; in the editor Q and E turn pieces, not the camera.

- Blocks come from the Tea in Space: Block Builder doc; the look is isometric line art (decision 3). Every piece occupies one cube cell; within it, each vertex is full, straight, convex or concave (page section 07). The renderer draws slope, corner and inner corner in all three profiles (decision 11; FIG. 05).
- Pieces stretch 1 to 3 cells per axis. Hull takes any shape; the six functional ship blocks keep theirs (section 07).
- Two grids, one subgrid. Bases are large grid, ships and vehicles are small grid (decision 7). Both grids subdivide 3 × 3 × 3: a large cell is 27 small cells, and placement inside a cell snaps to thirds. This settles the ratio decisions.md listed as proposed.
- Some blocks are not full cubes: flat floors at ⅓ height, solar panels centred in the cell at ⅓ height, ramps at ⅓ or ⅔ height, on either grid. Thirds are a rendering matter: each piece still occupies its whole cell for placement, cost and hit points, as decision 10 requires; the subgrid is where its geometry sits.
- Three layers, all full cubes: foundation, one FTL-style interior deck, roof. Walls are 1 × 1 × 1 (decisions 9 and 10).
- Space Engineers building: placing lays a dashed frame, welding spends ore or Metal to finish it, anyone can weld anyone's frame, grinding reverses it, a projector lays a blueprint as frames, symmetry mode mirrors placement (section 07).
- A system works only while a passageway connects its room to the cockpit (decisions.md, proposed).
- Components: a ship, a module, a nacelle, saved with a canonical URL and shared. A 12-cell grid is proposed (page question 04).
- Color per face from the five line colors; no gradients (section 07).
- The Landing Pad is a piece kind: a flat one-cell pad on the foundation layer, drawn as the cell's outline with a cross, lines only, chosen from the picker's objects. A ship arriving at a base sets down on a free pad (plan 23) and its cargo joins the base's pool while it is there (plan 32). The hub starts with two. The Extractor is the second object: laid on a structure's foundation cell at a planet, drawn as the cyan box the map draws for one, it is that planet's extractor (plan 31) and costs 6 ore from the cargo plus the base's pool at placement, welded at once; one per planet, and not on a ship.
- Deleting is an act of the figure. A right-click (a two-finger tap on touch) deletes the piece under the pointer with whatever tool is on; the Delete tool stays for taps and drags. Each delete fires a shot, a 1 px chartreuse segment that travels from the figure to the block at twice the figure's pace; the block is removed when the shot arrives (the client sends the arrival as a delay, the server removes at that time, the client animates). Several deletes in a row queue their shots, each leaving when the last has landed.
- Hover highlights, in a lit chartreuse outline, the face a placement would attach to (a loop on that face of the block under the pointer, or the cell on the layer plane when nothing is under it) and, for a delete, the whole block, and draws the picked piece as a dashed ghost in the cell it would take; a tap flashes the same highlight, which is how touch sees it. A controller has no pointer and gets a cursor cell instead (plan 38).
- A piece's orientation is relative to the camera. The picker's N, E, S, W name screen sides in the N view (E is down-right), and a quarter turn of the view turns the stored side with it, one step round N, E, S, W per turn, so a slope picked E lands with its low side down-right from any azimuth and 'toward the camera' means the same thing in every view. The thumbnails are rendered from the current view with the turned side, so what you see is what you get. The figure's movement eases in and out on each leg of a trip, a smoothstep of the leg's time at the pace of a straight walk, so the trip takes the same time; the welding trips on the client and the mining trips in the sim alike.
- The picker separates the kind from the profile and the orientation. The drawer (`apps`) lists the layers, the colours, the kinds once each (cube, slope, corner, inner corner, drawn with the current profile and low side) and the objects (the Landing Pad; the Extractor and the machines when they exist). Under the recent row two controls: the profile, one thumbnail per profile drawn as a slope in it (straight, convex, concave; , and . step, plan 38), and the orientation, a rotate button that steps the low side N, E, S, W (R) with the side lettered on it, plus a flip where a kind has one (F; none does yet). Both are dim for a kind without sides. The recent row keeps the last five full combinations (kind, profile, low side, colour) placed, most recent first, since that is what fast access is; a placement puts its combination at the head, and the row persists in localStorage. The ghost (the picked piece as a dashed frame in the cell a tap would fill) and every thumbnail follow the current profile and orientation. Thumbnails have no boxes; the chosen one is underlined in chartreuse. Roof off moved to O.
- The Workshop is a two-person editor with mitered shapes and three layers (section 08, v0.5).

![Fig. B1. The 3 × 3 × 3 subgrid and the third-height pieces](img/subgrid.svg)

## Open

1. Page question 04: an 8- or 12-cell ship grid.
2. Shell versus solid pieces and the four thicknesses (hairline, ⅓, ½, solid) from the doc. Listed on the page, not drawn, and not given a game meaning.
3. What a block costs to weld, by piece and by grid.
4. Whether the Workshop editor is the same tool as building on the base (place frames in the world) or a separate mode with the ship on a bench. Building on a base is the Edit tool in structure view (plan 16): the same picker, strip tools and figure as the standalone builder, on a shared structure the server validates; the standalone page stays a local sandbox. Ship editing is the same tool one level further in, the ship level of the zoom path (plan 20), reachable from anywhere the ship is: built, it is the structure view's editor pointed at the ship as its target (the ship's `pieces` in the world state, a 6 by 6 by 3 grid at half a structure's cell, the place, remove and weld messages taking the ship's id and validated against the small grid and the sender's own ship), drawing from the ship's cargo plus the docked structure's pool, cargo first. Existing ships are edited the same way, not only built new; every ship starts with the FIG. 03 hull. Not built: the 3 by 3 by 3 subcells, thirds, and pads or extractors on a ship.
5. How a component is stored and shared: a file in the state, a URL on the server, both.
6. Rotation and the quarter-turn view (page section 07, Projection): whether the editor needs it in v0.5.
7. Which third-height blocks exist beyond the three named (floor, solar panel, ramp).

## Proposed

1. 12 cells. The doc calls 8 hard to center on; 12 has the divisors.
2. Thickness is cosmetic in v0.5 (every piece is solid for hit points and cost) and shell pieces are cut until something needs them. Drawing them waits on a reason.
3. Cost is per cell: one ore per small-grid cell, one Metal per large-grid cell, whatever the piece's shape. Shape is free so the editor is a place to draw, not to optimise.
4. One tool, two places. The Workshop is building on a bench with the ship's grid; a base is building in the world. Same placement, same frames, same weld.
5. A component is a JSON block list with a content hash; the server stores it by hash and the URL is the hash. Two crews who draw the same nacelle get the same URL.
6. Settled by plan 20: quarter turns as a camera control, a tween between them, not an editor feature; and the piece's low side follows the view (Settled above).
7. The three named and no more. A ⅓ floor and a ⅔ ramp are the Block Builder's stretch along one axis applied to height; the renderer draws them with the existing `box` and `slope` pieces at fractional height, on both grids.

## Depends on

- Plan 47 for the block catalog (costs, capacity, Power, unlocks); plans 46 and 48 for materials and Power.

- Plan 42 for the full orientation of a piece and the rotation keys and touch tile.

- Plan 02 for the renderer the editor draws with.
- Plan 03 for where components live.
- Plan 22 for the six ship blocks' shapes.

## Exit test

- The editor: two people place, carve, color and weld pieces on one small-grid ship at once, roof popped, and the result is a component with a URL that a third person can lay as a frame.
- A base: one person lays a module as frames from a component and another welds it.
- A ship docked at the hub gains a piece from the hub's pool and the change shows in the second tab; the same ship in flight gains one from its cargo alone.

Amended (building beside a base): a ship need not be docked. Editing its own blocks within reach of a player's base it is crew at (`nearStructure`: on a surface within `STRUCTURE_NEAR_CELLS` of the base, in space holding at its planet) draws on that base's pool after the cargo, and grinding refunds there when the cargo is full. Docked wins; otherwise the nearest such base (`shipPool`).
- A written cost table replacing proposal 3.
- FIG. 01 or a new figure showing a ⅓ floor, a centred solar panel, a ⅓ and a ⅔ ramp on the large grid beside a 27-cell small-grid cube, so the subgrid is visible, and the same three on the small grid.
