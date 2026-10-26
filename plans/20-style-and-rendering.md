# Style and rendering

Rewritten 2026-10-26: the four layers of the first draft became one nested zoom path (system, planet, face, with the station as a branch) under one orthographic camera, with one rotation in the whole system, the tilt into the driving camera, which keeps north up. The first draft's layers table and its open questions 3 and 5 are replaced; decisions 13 and 14 record it.

## Summary

The world is one scene, an isometric grid of cubes drawn as lines, seen from one of four compass directions, with the roof removable and, in space, the underside viewable. The views are not modes but one nested zoom: the system, a planet, a face of that planet, each a framing of the same scene by the same orthographic camera, so a step in or out is a scale and a translate with no cut and no turn. The only rotation is the tilt into the driving camera when piloting. Everything round in the page's figures becomes square: planets and stars are cubes, which the page already says, and orbits are squares or rectangles, which it does not. Building is select a piece, tap a cell. This plan fixes the view, the zoom path and the construction gesture; the visual tokens (palette, type, line rules) stay in [AGENTS.md](../AGENTS.md) and page section 07, and the technology stays in [02-rendering-layer.md](02-rendering-layer.md).

One rule here contradicts the page: section 07's Bodies card calls orbits "ground-plane circles, projected to 2:1 ellipses: the one cue that says isometric". Under this plan orbits are rectangles and the cue is gone. The page, AGENTS.md and the `ring()` function in `index.html` change if the group agrees.

![Fig. L1. The four layers](img/layers.svg)

## Settled

- 2:1 dimetric projection over a flat sim: screen position is (x − y, (x + y)/2 − z) (page section 07; AGENTS.md).
- Painter's-order occlusion, faces filled with the three background shades, 1 px creases, 2 px silhouettes, glow as a second faint stroke, nothing animates (section 07).
- Landroid's palette and type, the catalog-format console, flicker on load (AGENTS.md).
- Pieces: cube, slope, corner, inner corner, each straight, convex or concave (decision 11); thirds on both grids (plan 21).
- Planets and stars are cubes (decision 6).
- The view pops the roof off to look inside (section 07, Layer 3).
- The views are one nested zoom path of one scene under one orthographic camera, and the only rotation in the system is the tilt into the driving camera (decisions 13 and 14).

## The model

1. **One scene, four compass turns, one rotation.** At rest and while building, the camera is orthographic, looking from N, E, S or W at 30 degrees of elevation in the page's dimetric projection. A quarter turn between compass views is an explicit button, a cut, and is not part of the zoom path. Entering the driving camera is the one rotation in the system: the camera tilts from 30 to 60 degrees of elevation and the projection goes from orthographic to perspective in one dolly-and-fov morph (the camera dollies in while the lens widens, every frame a true perspective, and the orthographic camera is the limit, as in size.fyi). The azimuth does not change: the driving camera keeps north up, so the tilt is the whole rotation and the ship turns under a fixed frame. Leaving the driving camera reverses the morph back to the orthographic framing of the level the player was at. The two cameras share the scene and the line rules; only the projection differs. Block data is 3D (section 07, Projection), so a turn is a change of projection, not of data. The page's Fez idea, which plan 21 deferred, is settled as a view control, not an editor feature. The default view is the page's.
2. **Roof off.** A button lifts layer 3 as frames, the FIG. 03 treatment, on whatever grid the camera is on. Interiors are only ever seen this way.
   ![Fig. L2. The same station from N, E, S, W, and with the roof off](img/views.svg)

3. **Underside.** In space, the view can flip to look up at a grid from below: the foundation layer, thrusters, what is welded under. On a planet there is no underside. The flip is an explicit button and a cut, like a compass turn, not a free camera and not part of the zoom path.
4. **Squares.** Orbits are drawn as rectangles on the ground plane, projected to parallelograms, with the body at a corner or along a side as the sim says. Belts are square rings. Ranges (Attractor, Turret, figure) are squares. The circle does not appear.
   Planets and moons stand on their point: the body diagonal is vertical and the page's projection draws the cube at that attitude, poles at the top and bottom vertices. Because the camera's elevation (32.5°) is close to a top face's normal (35.3°), the body is turned so two upper faces and one lower face show; a top face toward the viewer reads as a flat square. A body is never drawn in a grid's figure at the same scale; at the system and planet levels, where both appear, the body is far larger than any grid. A ring is a square around the midline, drawn in the plane perpendicular to the axis, so it projects as a tilted square the body passes through. Moons take their planet's orientation.
5. **The zoom path.** The page's three zoom levels (section 06) become one path of framings of the one scene: system, planet, face, with the station as a branch beside the planet. A step down is one continuous camera move, a tween of the frame centre and the orthographic half-height over 400 to 700 ms with an ease, interrupted by the next step; a step up reverses it. The projection, azimuth and elevation never change along the path, so north is the same screen direction at every level and nothing on the way in or out turns. Line width divides by scale so hairlines stay 1 px; what is drawn at each level is a per-level list, not a continuous LOD.

   | Level | Focus | What the view shows | Zoom in | Zoom out |
   |---|---|---|---|---|
   | Sector map | Nowhere; a map | The discovered sectors as a graph (FIG. 02); for the selected ship, which jumps it can make | Tap a sector, to its system | None; the outermost level if kept |
   | System | The star | The star, the planets as cubes on square orbits, belts, every station and ship as a mark; for the selected ship, its range on its fuel and what a move costs | Wheel, pinch, or tap a planet, to that planet; tap a station, to the station | To the sector map |
   | Planet | One planet | The planet cube large and centred, with what is around it: orbiting stations, ships, moons, loose ore | Wheel, pinch, or tap the planet, to a face; tap a station, to the station | To the system |
   | Face | One of the planet's six faces | The face as an isometric grid: base, vehicles, the figure, loose ore, landed ships | None; the innermost level | To the planet |
   | Station | One station, in orbit or the hub | The station large and centred, docked ships | None | To the level it was entered from |

   A planet has six faces and each is a surface layer of its own; the page's "top face" becomes "a face". Gravity is toward the planet's centre, so every face is down when you are on it. The face is framed as the face of the point-standing cube that the compass view looks down on: the surface grid lies on that face and north keeps the screen direction it has at the system level. The station is a branch, not a level: a station tapped at the system or planet level is framed the same way, and zooming out returns to the level it was entered from. The first draft's surface, orbit and system layers are the face, planet and system levels; the sector map is kept as the outermost level only if open question 3 says so. The empire layer (exo*planets) sits outside the path and reads the sector map.
6. **Construction gesture.** Select a piece from a palette (shape, profile, material), then tap a cell face: the piece attaches there as a frame, oriented by the face tapped. A second tap on a placed frame selects it for move, rotate or grind. Tap-and-hold on a placed piece picks it as the current selection, so copying a shape is a tap, not a palette trip. No drag.
7. **Pieces can be selected.** Selection is a cell, or a run of cells on one line, or a saved component. A selection can be mirrored (symmetry mode, section 07), copied as a component, or ground. Selection is drawn as a chartreuse dashed outline, the flag color, so it is the only thing in that color besides flags and stars.
8. **Cursors are squares.** The map cursor, the build cursor and the figure's target are square outlines on the ground plane.

## Open

1. Whether the four views are free to any player or shared per crew (a crewmate's screen turns with yours).
2. Whether a quarter turn is animated. Section 07 says nothing animates.
3. Whether the sector map is a level of the zoom path above the system, or a separate screen reached from a button (plan 10's graph).
4. Whether rectangles for orbits keep Keplerian timing (speed varies along the sides) or run at constant speed.
5. The driving camera's elevation and field of view, and whether the underside flip is offered at every level or only at face and planet.
6. How a step of the zoom path is triggered by the wheel and by a pinch: one step per notch and per pinch past a ratio, or a continuous zoom that snaps to the nearest level when the gesture ends.

## Proposed

1. Per player. The world is the same; the camera is yours.
2. A cut, not a tween, between compass views. The switch to and from the driving camera is the morph above, since a cut between projections reads as a jump; a step of the zoom path is the tween above, since a cut between scales reads as a different place; nothing else animates.
3. A level of the path, reached by zooming out from the system, once plan 10's sector graph exists. v0 has one sector and the system is the outermost level.
4. Keplerian timing kept: the body runs the rectangle's perimeter at the speed `Universe.kt` gives it along the equivalent ellipse, so the sim is unchanged and only the drawn path is square.
5. Elevation 60°, a 40 degree lens, north up. Heading-up would turn the frame every time the ship turns and the rule allows one rotation, the tilt; with north up the ship turns under a fixed frame and the heading line the view draws says where W will push. The underside flip is offered at every level in v0 (the system level too, since the sector plane has a foundation side), to be narrowed if it reads wrong.
6. One step per gesture: a wheel notch (120 units of delta, accumulated so a trackpad's small deltas add up) or a pinch past a ratio of 1.35 steps the path once and the tween runs; a continuous zoom is only inside the driving camera. The step in at the system level goes to the planet or station nearest the pointer or the pinch midpoint.

## Depends on

- Plan 02 for the renderer and spike S4 for its frame rate.
- Plan 21 for pieces, frames and components.
- Plan 10 for orbits in the sim and the sector graph.
- Plan 12 for the gestures while piloting and outside it.

## Exit test

- FIG. 01 redrawn with rectangular orbits, a square belt, and the planet's square range ring, published beside the current one.
- In the S4 renderer: the hero station in all four views and from below, the roof off in each, at 60 fps on the Fold8.
- A ship piloted across the station in the overhead perspective camera at 60 fps, hairlines 1 px at every depth, and the morph back to the compass view on release.
- One ship taken down the zoom path, system to planet to face and back, and into a station and back, with a screenshot at each level: north the same screen direction in every one, every frame of every transition orthographic, no cut.
- The morph into the driving camera and back, sampled frame by frame: azimuth constant, elevation 30 to 60, every frame a true perspective.
- The editor: select, tap, attach; tap-and-hold to pick; a selection mirrored and saved as a component, with a screenshot of each state.
- The page's Bodies card, AGENTS.md and `ring()` updated if the group takes the square orbits.
