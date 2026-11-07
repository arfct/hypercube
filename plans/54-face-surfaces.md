# Face surfaces

A surface becomes one face of its body at the face's true shape: a triangle on an icosahedron, a pentagon on a dodecahedron, a kite on a deltoidal solid. Every edge carries a mountain range with one pass. The ground starts under fog and is revealed by what goes there. The builder clears interior rock, and the figures path round rock. This changes where rock, fields and bases lie on every surface, so it ships with a world reset. It replaces plan 16's square plane and its fitted-polygon drawing, and plan 18's 128-cell moon surface. Plan 16's flight, driving, figure, ore tables and units stay.

The prototype is `demos/face-surfaces.html` (shapes baked from the renderer by `game/scripts/build-face-demo.mjs`). Its numbers are the ones below.

## Settled

### Shapes

- A body's faces may differ in area by at most 4 times. Four solids fail and leave `SHAPES` (`game/sim/universe.ts`): truncated dodecahedron (17.77 times), truncated cube (11.15), truncated icosidodecahedron (7.69) and truncated cuboctahedron (4.83). They are 10 of the 91 weight points today. The icosidodecahedron and rhombicosidodecahedron stay, at 3.97.
- Every body stands on a vertex at its south pole. Every remaining solid but the tetrahedron has a vertex opposite every vertex, so it also has a vertex at the north pole. The tetrahedron has a face at the north pole.

### Face geometry in the sim

- A new `game/sim/faces.ts` holds, per shape: each face's corners in 3D at unit circumradius, its normal, its area centroid, its north and east axes, and the face and the angle across each edge. The renderer's `client/render/polyhedra.js` stays the source. A check in `npm run check` fails if the two disagree.
- A face's coordinates are cartesian, with the origin at the face's area centroid. North is the pole axis projected onto the face, and east is north crossed with the outward normal. A face square to the pole axis (the tetrahedron's top) takes the prime meridian (+x) as north.
- A surface is named by body and face: `p3:f7`. Everything stored for a surface is filed under that key, so crossing to another face later adds keys and moves nothing.

### Cells

- A cell is on the face when its centre is inside the polygon. A slanted edge is a stair-step in the sim. The drawing clips the ground, the grid and the rock to the true edge line.
- Cells outside the polygon are blocked for the ship, both figures, Found and route-finding. The face's edge is a wall until crossing exists.
- The drawn body is its real radius with the ground on the face, so `client/render/faceground.js`'s enlargement goes away, along with the square's hairline wall.

### Terrain

- **Border range.** Every edge has a range on both sides, deep 7 percent of the radius in cells, clamped to 3 to 20 cells. Its depth and height come from 3D noise sampled at each cell's point on the body, so the two faces of an edge agree.
- **Passes.** Each edge has one pass, at a point along the edge hashed from its two corners, so both faces put it in the same place. Today the pass is ordinary range ground that a driving ship can cross only where the range is low; it becomes the crossing point when crossing exists.
- **Interior rock.** The same noise at a coarser scale, with the per-type densities of `ROCK_DENSITY` (`game/sim/surface.ts`).
- **Ore fields.** The count follows the face's area. A field's centre stays clear of every edge by the range's widest reach, plus the field's radius, plus 2 cells.
- **Bases.** Found slides a base inward from the nearest edge until its 12 by 12 cells are on the face and clear. If no clear place exists within reach, Found is refused with `NO ROOM HERE`.

### Clearing rock

- Interior rock can be cleared one cell at a time. Range cells can't be cleared, so the ranges stay the face's border.
- A tap on a rock cell within the figure's range (24 cells, plan 16) sends the figure. It walks there, works for `FIGURE_WORK_TICKS`, removes the cell, and walks back. Refusals: `NOT ROCK`, `PART OF THE RANGE`, `OUT OF RANGE`, `NO PATH`, `THE FIGURE IS OUT`.
- Cleared cells are stored per surface as a set of cell indexes. That set is the only terrain state players change. `rockAt` reads the layout less the set.

### Pathing round rock

- **The mining and clearing figure** (`tickFigure` in `game/sim/world.ts`) walks a straight line today, blocked per axis by rock and structures, and turns back when both axes block. It gets an A* path on the surface's cells round rock, range, structures and the face's edge, planned when it is sent and replanned when a cell on its path changes. Range is measured along the path, so a field 20 cells away behind a ridge can be out of reach. No path is a refusal at the tap, not a walk that gives up.
- **The welding figure** (`client/figpath.js`) knows only the base's pieces today. Rock and range cells inside its field become taken cells on layer 0, so it goes round them or over them on its jetpack, the same as round a piece.
- Both searches are pure and deterministic, so the server and every client give the same path. The welding path stays in the client, as now.

### Fog of war

- Every surface starts fogged. A fogged cell draws as unknown ground: no rock, range shading, fields or structures, only the face's outline and the cells already revealed.
- Cells are revealed within a radius of each ship on the surface (16 cells), of each figure (6 cells) and of each base (its frame plus 16 cells). Descending reveals the landing radius before the ship sets down. The home landing site starts revealed.
- Revealed cells stay revealed. They are stored per surface as a bitset of the face's cells: at most 8 KB per surface at 65,536 cells.
- The planet view and the system view are unchanged: the polyhedron and its faces are always drawn. Fog is on the ground only.
- Orders respect fog. Go and tap-to-navigate may target a fogged cell. A figure can't be sent to a fogged field or rock, which is refused with `NOT SEEN`.

### The world reset

- Raise `RESET_EPOCH` in `game/server/index.ts` (2 to 3) in the same deploy. Every world starts fresh; accounts and agent keys stay in D1 (game README, Resetting the worlds).
- State goes to v20: `surfaces` keys become `<body>:<face>`, and each `SurfaceState` gains `cleared` and `revealed`. No migration is written, because the reset clears every stored world.
- `npm run climb` keeps reaching warp on all six seeds, because the ore-field count now follows the face's area.
- Plans 16, 18 and 20 are amended to point here. Plan 51's surface stops (112, 56 and 28 cells) are rechecked against the smallest face.

## Open

1. **How surface size is set.** One cell scale for every body (a cube of radius 1150 at today's 65,536 cells) gives planet faces from 290 cells (rhombicosidodecahedron at radius 300, its small faces) to 198,218 (cube at 2000), and moon faces of 12 to 178 cells at radius 60. Neither end is playable.
2. **Who shares the fog.** One fog per world, like the galaxy's explored sectors (plan 41); one per crew (plan 23's membership); or one per player.
3. **Fog against cheating.** The client computes every layout from the world seed (`client/main.js` calls `surfaceLayout`), so fog in the client is a drawing rule a modified client can drop. Hiding the ground for real means the server sends revealed cells and the client stops holding the seed's layouts.
4. **Which face a ship lands on.** With a vertex at the top, three to five faces meet there and none is "the top face". The first one wins today.
5. **The tetrahedron.** Keep it with the prime-meridian fallback for its north-pole face, or drop it (6 weight points).
6. **What clearing yields.** Nothing, or some stone for the builder; there is no stone in the catalog (plan 46).

## Proposed

1. Size by the body's radius in a fixed band, not one scale: a planet's landing face gets 16,384 cells at radius 300 rising linearly to 65,536 at 2000, and a moon's 4,096 at radius 60 rising to 16,384. The cell's size in world units is then per body. The faces of one body keep their true sizes against each other, which the 4-times rule bounds.
2. One fog per crew, falling back to one per player for a ship in no crew. Crewmates already see each other (plan 23, Visibility).
3. Client-side fog for this plan, with the server-side split filed as its own issue. The cost of a drawing-only fog is a modified client; the cost of the split is moving layout generation out of the client.
4. Land on the face whose centroid is nearest the point the approach maps to, which keeps plan 16's "the same approach comes down at the same place".
5. Keep the tetrahedron, with the fallback.
6. Clearing yields nothing.

## Depends on

- Plan 16 for the surface's rules, units and ore table; plan 18 for moons; plan 14 for the figure; plan 20 for the drawing; plan 23 for crews; plan 03 for what the server stores and the reset; plan 51 for the surface stops.

## Exit test

- `npm run check` passes the face table against the renderer for every shape in `SHAPES`, and no shape in `SHAPES` has faces more than 4 times apart.
- Every surface's cells are inside its polygon. A ship, a figure and a route stop at the edge.
- Both sides of every edge of a seed's bodies show the same range heights and the same pass.
- No field and no base straddles the range. Found beside an edge slides inward or is refused with `NO ROOM HERE`.
- A tap on interior rock sends the figure, the cell clears, and the change shows in a second tab and survives a restart. A tap on range is refused with `PART OF THE RANGE`.
- A figure sent to a field behind rock walks round it; one sent to a field it can't reach is refused with `NO PATH` at the tap. The welding figure never enters a rock or range cell.
- A fresh surface shows only the landing radius. Driving reveals a band round the ship, and the band is still revealed after liftoff and a new descent. A crewmate sees it; a stranger doesn't.
- After the deploy, a world stored at epoch 2 starts fresh, and accounts still sign in.
- `npm run climb` reaches warp on all six seeds.
