# Style and rendering

## Summary

The world is an isometric grid of cubes drawn as lines, seen from one of four compass directions, with the roof removable and, in space, the underside viewable. Everything round in the page's figures becomes square: planets and stars are cubes, which the page already says, and orbits are squares or rectangles, which it does not. Building is select a piece, tap a cell. This plan fixes the view and the construction gesture; the visual tokens (palette, type, line rules) stay in [AGENTS.md](../AGENTS.md) and page section 07, and the technology stays in [02-rendering-layer.md](02-rendering-layer.md).

One rule here contradicts the page: section 07's Bodies card calls orbits "ground-plane circles, projected to 2:1 ellipses: the one cue that says isometric". Under this plan orbits are rectangles and the cue is gone. The page, AGENTS.md and the `ring()` function in `index.html` change if the group agrees.

![Fig. L1. The four layers](img/layers.svg)

## Settled

- 2:1 dimetric projection over a flat sim: screen position is (x − y, (x + y)/2 − z) (page section 07; AGENTS.md).
- Painter's-order occlusion, faces filled with the three background shades, 1 px creases, 2 px silhouettes, glow as a second faint stroke, nothing animates (section 07).
- Landroid's palette and type, the catalog-format console, flicker on load (AGENTS.md).
- Pieces: cube, slope, corner, inner corner, each straight, convex or concave (decision 11); thirds on both grids (plan 21).
- Planets and stars are cubes (decision 6).
- The view pops the roof off to look inside (section 07, Layer 3).

## The model

1. **Four views, and a driving camera.** At rest and while building, the camera looks from N, E, S or W in the page's dimetric projection, a quarter turn at a time. While piloting or driving, it goes to an overhead view with perspective, centred on the grid and turning with its heading, so the ground recedes and the path ahead reads as a road; letting go of the stick returns to the nearest compass view. The projection switch is a dolly-and-fov morph: the camera dollies out while the lens narrows (or in while it widens), every frame a true perspective, and the orthographic camera takes over at the limit, as in size.fyi. The two cameras share the scene and the line rules; only the projection differs, and the renderer already carries two (plan 10's bodies). Block data is 3D (section 07, Projection), so a turn is a change of projection, not of data. The page's Fez idea, which plan 21 deferred, is settled as a view control, not an editor feature. The default view is the page's.
2. **Roof off.** A button lifts layer 3 as frames, the FIG. 03 treatment, on whatever grid the camera is on. Interiors are only ever seen this way.
   ![Fig. L2. The same station from N, E, S, W, and with the roof off](img/views.svg)

3. **Underside.** In space, the view can flip to look up at a grid from below: the foundation layer, thrusters, what is welded under. On a planet there is no underside. The flip is a fifth view, not a free camera.
4. **Squares.** Orbits are drawn as rectangles on the ground plane, projected to parallelograms, with the body at a corner or along a side as the sim says. Belts are square rings. Ranges (Attractor, Turret, figure) are squares. The circle does not appear.
   Planets and moons stand on their point: the body diagonal is vertical and the page's projection draws the cube at that attitude, poles at the top and bottom vertices. Because the camera's elevation (32.5°) is close to a top face's normal (35.3°), the body is turned so two upper faces and one lower face show; a top face toward the viewer reads as a flat square. A body is never drawn in a grid's figure at the same scale; at the system and orbit layers, where both appear, the body is far larger than any grid. A ring is a square around the midline, drawn in the plane perpendicular to the axis, so it projects as a tilted square the body passes through. Moons take their planet's orientation.
5. **Layers.** The page's three zoom levels (section 06) become four layers, each a place a grid can be and a view the camera can show. Line width divides by scale so hairlines stay 1 px; what is drawn at each layer is a per-layer list, not a continuous LOD.

   | Layer | Where a grid is | What the view shows | How you leave it |
   |---|---|---|---|
   | Surface | On one of a planet's six faces, at level 0, 1 or 4 (plan 12) | The face as an isometric grid: base, vehicles, the figure, loose ore | Launch (thruster tier 3) to orbit |
   | Orbit | Above one face of a planet, in space | The planet cube from above the face, docked and orbiting grids, the station if it orbits here | Land on the face below; burn to the system layer |
   | System | On the sector plane, between bodies | The star, its planets as cubes on square orbits, belts, every grid in the sector; for the selected ship, the range it can reach on its fuel and what a move costs | Enter a planet's orbit; warp from the sector's edge |
   | Sector map | Nowhere; a map | The discovered sectors as a graph (FIG. 02); for the selected ship, which jumps it can make | Order a warp-capable ship to jump |

   A planet has six faces and each is a surface layer of its own; the page's "top face" becomes "a face". Gravity is toward the planet's centre, so every face is down when you are on it. The empire layer (exo*planets) sits outside these four and reads the sector map.
6. **Construction gesture.** Select a piece from a palette (shape, profile, material), then tap a cell face: the piece attaches there as a frame, oriented by the face tapped. A second tap on a placed frame selects it for move, rotate or grind. Tap-and-hold on a placed piece picks it as the current selection, so copying a shape is a tap, not a palette trip. No drag.
7. **Pieces can be selected.** Selection is a cell, or a run of cells on one line, or a saved component. A selection can be mirrored (symmetry mode, section 07), copied as a component, or ground. Selection is drawn as a chartreuse dashed outline, the flag color, so it is the only thing in that color besides flags and stars.
8. **Cursors are squares.** The map cursor, the build cursor and the figure's target are square outlines on the ground plane.

## Open

1. Whether the four views are free to any player or shared per crew (a crewmate's screen turns with yours).
2. Whether a quarter turn is animated. Section 07 says nothing animates.
5. The driving camera's elevation and field of view, and whether it turns with the heading or keeps north up.
3. Whether the underside view is also available at the system layer or only at surface and orbit.
4. Whether rectangles for orbits keep Keplerian timing (speed varies along the sides) or run at constant speed.

## Proposed

1. Per player. The world is the same; the camera is yours.
2. A cut, not a tween, between compass views. The switch to and from the driving camera is the morph above, since a cut between projections reads as a jump; nothing else animates.
5. Elevation 60°, a narrow field of view so the perspective is felt and not seen, heading-up. Measured in spike S4 on a phone, since perspective makes the hairline rule (width divided by scale) depth-dependent.
3. Surface and orbit only. System and sector map are top views by definition.
4. Keplerian timing kept: the body runs the rectangle's perimeter at the speed `Universe.kt` gives it along the equivalent ellipse, so the sim is unchanged and only the drawn path is square.

## Depends on

- Plan 02 for the renderer and spike S4 for its frame rate.
- Plan 21 for pieces, frames and components.
- Plan 10 for orbits in the sim.

## Exit test

- FIG. 01 redrawn with rectangular orbits, a square belt, and the planet's square range ring, published beside the current one.
- In the S4 renderer: the hero station in all four views and from below, the roof off in each, at 60 fps on the Fold8.
- A ship piloted across the station in the overhead perspective camera at 60 fps, hairlines 1 px at every depth, and the cut back to the compass view on release.
- One ship taken through all four layers in order, surface to sector map and back, with a screenshot of each layer and the range and fuel readout at the system layer.
- The editor: select, tap, attach; tap-and-hold to pick; a selection mirrored and saved as a component, with a screenshot of each state.
- The page's Bodies card, AGENTS.md and `ring()` updated if the group takes the square orbits.
