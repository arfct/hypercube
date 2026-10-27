# Style and rendering

Rewritten 2026-10-26: the four layers of the first draft became one nested zoom path (system, planet, face, with the station as a branch) under one orthographic camera, with one rotation on the path, the tilt into the driving camera, which keeps north up; the four compass buttons became rotate left, rotate right and tilt; orbits became faded circles and bodies polyhedra that spin, with a starfield behind them. The first draft's layers table and its open questions 3 and 5 are replaced; decisions 13 to 15 record it.

## Summary

The world is one scene, an isometric grid of cubes drawn as lines, seen from one of four compass directions, with the roof removable and, in space, the underside viewable. The views are not modes but one nested zoom: the system, a planet, a face of that planet, each a framing of the same scene by the same orthographic camera, so a step in or out is a scale and a translate with no cut and no turn. The only rotation on the path is the tilt into the driving camera when piloting; a quarter turn or a tilt is an explicit control, a short tween, off the path. Planets, moons and stars are polyhedra that spin on their axes and run circular orbits drawn as faded lines; ranges stay square and a ring follows its body's midline outline. Building is select a piece, tap a cell. This plan fixes the view, the zoom path and the construction gesture; the visual tokens (palette, type, line rules) stay in [AGENTS.md](../AGENTS.md) and page section 07, and the technology stays in [02-rendering-layer.md](02-rendering-layer.md).

Two rules here differ from the page: section 07's Bodies card has planets as cubes, and decision 12 had orbits as squares. Under decision 15 bodies are polyhedra chosen per body from the seed and orbits are circles again, faded; the page, AGENTS.md and the figures change when the page is next edited.

![Fig. L1. The four layers](img/layers.svg)

## Settled

- 2:1 dimetric projection over a flat sim: screen position is (x − y, (x + y)/2 − z) (page section 07; AGENTS.md).
- Painter's-order occlusion, faces filled with the three background shades, 1 px creases, 2 px silhouettes, glow as a second faint stroke, nothing animates (section 07).
- Landroid's palette and type, the catalog-format console, flicker on load (AGENTS.md).
- Pieces: cube, slope, corner, inner corner, each straight, convex or concave (decision 11); thirds on both grids (plan 21).
- Planets and stars are cubes (decision 6).
- The view pops the roof off to look inside (section 07, Layer 3).
- Controls are Material Symbols Sharp icons at the lightest weight (Apache 2.0): one strip of the common buttons, icon-only at every width, and a More menu for the uncommon actions with descriptive labels and shortcut tags; the README's controls table lists the icon per action.
- The piece picker is a row of rendered thumbnails, not words: each button draws the piece its choice would give with the rest of the pick as it is (kind, profile, low side, colour; the layer buttons a three-slab glyph with the chosen slab lit), with the world's own geometry and materials through an offscreen renderer on an eigengrau tile with the 1 px edge look, 44 px square and 40 on phones, scrolling sideways, redrawn when a pick changes.
- The views are one nested zoom path of one scene under one orthographic camera, and the only rotation on the path is the tilt into the driving camera (decisions 13 and 14).
- Orbits are circles drawn faded; bodies are polyhedra from the seed, up to 120 faces and mostly under 24, spinning on their axes; bodies and grids never share a figure at one scale (decision 15).

## The model

1. **One scene, three view controls, one rotation on the path.** At rest and while building, the camera is orthographic, looking from N, E, S or W at 30 degrees of elevation in the page's dimetric projection. Three controls move it off the path: rotate left and rotate right, a quarter turn each, the camera orbiting the focus about the vertical axis in a short tween (350 ms); and tilt, which toggles the elevation between 30 and 60 degrees in the same tween. 60 rather than 90 because at 90 every vertical face vanishes and a cube reads as a square, and because 60 is the driving camera's elevation, so a tilted view and the cockpit differ only in projection. These replace the first build's four compass buttons, which sat next to the slope's own N, E, S, W buttons in the builder and were taken for them. The single-rotation rule is about the zoom path, which never turns; the explicit controls turn because the player asked. Entering the driving camera is the one rotation on the path: the camera tilts from 30 to 60 degrees of elevation and the projection goes from orthographic to perspective in one dolly-and-fov morph (the camera dollies in while the lens widens, every frame a true perspective, and the orthographic camera is the limit, as in size.fyi). The azimuth does not change: the driving camera keeps north up, so the tilt is the whole rotation and the ship turns under a fixed frame. Leaving the driving camera reverses the morph back to the orthographic framing of the level the player was at. The two cameras share the scene and the line rules; only the projection differs. Block data is 3D (section 07, Projection), so a turn is a change of projection, not of data. The page's Fez idea, which plan 21 deferred, is settled as a view control, not an editor feature. The default view is the page's.
2. **Roof off.** A button lifts layer 3 as frames, the FIG. 03 treatment, on whatever grid the camera is on. Interiors are only ever seen this way.
   ![Fig. L2. The same station from N, E, S, W, and with the roof off](img/views.svg)

3. **Underside.** In space, the view can flip to look up at a grid from below: the foundation layer, thrusters, what is welded under. On a planet there is no underside. The flip is an explicit control and a short tween, like a quarter turn, not a free camera and not part of the zoom path.
4. **Circles for orbits, polyhedra for bodies, squares for the rest.** Orbits are circles on the ground plane, drawn as faded lines (lavender at 28 percent), as Landroid draws them (cyan at 50 percent, 1 px over zoom); the sim moves a body by angle on the circle at the speed `Universe.kt` gives it. Belts are faded rings. Ranges (Attractor, Turret, figure) are squares. A body is a regular or semi-regular polyhedron chosen per body from the seed: the five Platonic solids, ten Archimedean solids and their ten Catalan duals, from 4 faces to the disdyakis triacontahedron's 120, weighted so most bodies have fewer than 24 (plan 10 has the table). Faces are flat fills in the dark shades with 1 px edges in the body's colour and no lighting. Each body stands on a vertex, spins about its vertical axis at a per-body rate from the seed (a turn in two to eight minutes, either way), and runs its orbit, both as functions of sim time with no new state, visible at the system and planet levels. A body is never drawn in a grid's figure at the same scale; at the system and planet levels, where both appear, the body is far larger than any grid. A ring follows the body's own outline at the midline, scaled out: as many sides as the body's cross-section there has (a cube on its point six, an octahedron four, an icosahedron ten). Moons take their planet's shape family and orientation.
   Landroid's own background, for the record: no starfield; flat Eigengrau with a world-space line grid in Eigengrau2 at one step, every tenth line heavier, which pans with the world and is the only depth cue; the sun a filled circle with two rotating many-pointed star polygons; planets filled circles with a coloured outline. The game keeps the grid (with the tenth line heavier, under the flashlight fade) and adds a sky behind the system, planet and station levels, with the stars at infinity: a pan moves them not at all; a zoom magnifies the sky about the screen centre, so zooming in shows a fraction of the same pattern with the stars spread apart; rotate, tilt and the pilot morph turn the sky 1:1 with the camera's rotation; it is hidden at the face level where the ground fills the view. Drawn as one full-screen quad under a shader: each pixel's view ray, from the camera's basis and its lens (the real one in the cockpit, a synthetic one in the orthographic views, run geometrically across the morph so the ends meet), is hashed with the world seed on a cube-map cell grid for a star in one of three brightness bins (Eigengrau4 at alpha 0.9 and 0.5, Eigengrau3), each a crisp one to two pixel dot at any zoom. Perceived density holds across zoom by octaves of ever finer grids, every star fixed in direction, each octave weighted by its mean star spacing on screen so stars arrive dim between the existing ones as the view zooms in; the README lists the uniforms and the octave count.
5. **The zoom path.** The page's three zoom levels (section 06) become one path of framings of the one scene: system, planet, face, with the station as a branch beside the planet. A step down is one continuous camera move, a tween of the frame centre and the orthographic half-height over 400 to 700 ms with an ease, interrupted by the next step; a step up reverses it. The projection, azimuth and elevation never change along the path, so north is the same screen direction at every level and nothing on the way in or out turns. Line width divides by scale so hairlines stay 1 px; what is drawn at each level is a per-level list, not a continuous LOD.

   | Level | Focus | What the view shows | Zoom in | Zoom out |
   |---|---|---|---|---|
   | Sector map | Nowhere; a map | The discovered sectors as a graph (FIG. 02); for the selected ship, which jumps it can make | Tap a sector, to its system | None; the outermost level if kept |
   | System | The star | The star, the planets as cubes on square orbits, belts, every station and ship as a mark; for the selected ship, its range on its fuel and what a move costs | Wheel, pinch, or tap a planet, to that planet; tap a station, to the station | To the sector map |
   | Planet | One planet | The planet large and centred, spinning, with what is around it: orbiting stations, ships, moons, loose ore | Wheel, pinch, or tap the planet, to a face; tap a station, to the station | To the system |
   | Surface | One planet's surface plane (plan 16) | The plane as a square of cells: rock, ore fields, structures, the ships flying on it, the figure out mining | Tap a structure, to the structure | To the planet |
   | Structure | One structure: the hub, a founded base on a surface or in a planet's space | The structure's grid large and centred, the ships beside it; the Edit tool with the picker row, the strip tools and the figure welding | None | To the level it was entered from |

   The surface is one plane per planet (decision 16), drawn under the planet at 2.4 body radii a side in place of the body, which hides while it shows; the face framing this row once described (one of the polyhedron's faces, its polygon as the outline) is superseded. North keeps the screen direction it has at the system level; descent and liftoff are steps of this path (Enter), tweened like every other step, with no rotation. The station is a branch, not a level: a station tapped at the system or planet level is framed the same way, and zooming out returns to the level it was entered from. The first draft's surface, orbit and system layers are the face, planet and system levels; the sector map is kept as the outermost level only if open question 3 says so. The empire layer (exo*planets) sits outside the path and reads the sector map.
6. **Construction gesture.** Select a piece from the picker (shape, profile, low side, colour, layer; every button a rendered preview of that choice, point above), then tap a cell face: the piece attaches there as a frame, oriented by the face tapped. A second tap on a placed frame selects it for move, rotate or grind. Tap-and-hold on a placed piece picks it as the current selection, so copying a shape is a tap, not a palette trip. No drag.
7. **Pieces can be selected.** Selection is a cell, or a run of cells on one line, or a saved component. A selection can be mirrored (symmetry mode, section 07), copied as a component, or ground. Selection is drawn as a chartreuse dashed outline, the flag color, so it is the only thing in that color besides flags and stars.
8. **Cursors are squares.** The map cursor, the build cursor and the figure's target are square outlines on the ground plane.

## Open

1. Whether the four views are free to any player or shared per crew (a crewmate's screen turns with yours).
2. Whether a quarter turn and a tilt are animated. Section 07 says nothing animates.
3. Whether the sector map is a level of the zoom path above the system, or a separate screen reached from a button (plan 10's graph).
4. Whether rectangles for orbits keep Keplerian timing (speed varies along the sides) or run at constant speed.
5. The driving camera's elevation and field of view, and whether the underside flip is offered at every level or only at face and planet.
6. How a step of the zoom path is triggered by the wheel and by a pinch: one step per notch and per pinch past a ratio, or a continuous zoom that snaps to the nearest level when the gesture ends.

## Proposed

1. Per player. The world is the same; the camera is yours.
2. A short tween (350 ms) for a quarter turn, a tilt and the underside flip, since a cut between azimuths loses north; the switch to and from the driving camera is the morph above, since a cut between projections reads as a jump; a step of the zoom path is the tween above, since a cut between scales reads as a different place; nothing else animates.
3. A level of the path, reached by zooming out from the system, once plan 10's sector graph exists. v0 has one sector and the system is the outermost level.
4. Settled by decision 15: circles at Landroid's speed, so the sim is Landroid's; the question of timing on a rectangle is gone.
5. Elevation 60°, a 40 degree lens, north up. Heading-up would turn the frame every time the ship turns and the rule allows one rotation on the path, the tilt; with north up the ship turns under a fixed frame and the heading line the view draws says where W will push. The underside flip is offered at every level in v0 (the system level too, since the sector plane has a foundation side), to be narrowed if it reads wrong.
6. One step per gesture: a wheel notch (120 units of delta, accumulated so a trackpad's small deltas add up) or a pinch past a ratio of 1.35 steps the path once and the tween runs; a continuous zoom is only inside the driving camera. The step in at the system level goes to the planet or station nearest the pointer or the pinch midpoint.

## Depends on

- Plan 02 for the renderer and spike S4 for its frame rate.
- Plan 21 for pieces, frames and components.
- Plan 10 for orbits in the sim and the sector graph.
- Plan 12 for the gestures while piloting and outside it.

## Exit test

- FIG. 01 redrawn with faded circular orbits, a polyhedral planet and its square range ring, published beside the current one.
- In the S4 renderer: the hero station in all four views and from below, the roof off in each, at 60 fps on the Fold8; a tap on rotate right turning the builder's view a quarter, with a screenshot before and after.
- A ship piloted across the station in the overhead perspective camera at 60 fps, hairlines 1 px at every depth, and the morph back to the compass view on release.
- One ship taken down the zoom path, system to planet to surface and back, and into a structure and back, with a screenshot at each level: north the same screen direction in every one, every frame of every transition orthographic, no cut.
- The picker row with every button a thumbnail, at 1200 x 800 and 390 x 844, a pick changed and the row redrawn to match.
- The morph into the driving camera and back, sampled frame by frame: azimuth constant, elevation 30 to 60, every frame a true perspective.
- The editor: select, tap, attach; tap-and-hold to pick; a selection mirrored and saved as a component, with a screenshot of each state.
- The page's Bodies card, AGENTS.md and `ring()` updated if the group takes the square orbits.
