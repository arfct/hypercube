# The starfield

The sky is drawn as if by one camera, the sky camera, with a position, a direction and a lens. At the system and planet levels the sky camera sits at one point just outside the system and only turns and zooms: pointed at the sun it sees the whole system; pointed at a planet with a narrower lens it sees the sky behind that planet spread across the screen, with the dimmer stars between the bright ones brought up. When the view follows the ship the sky camera moves to above the ship and looks down, and the stars turn with it as a real camera's would. Stars have depth, on a few shells around the system, so the camera's position matters: a ship crossing the system sees the near shell drift against the far one. The shader draws the sky from the sky camera's pose alone; nothing is faked by a parallax factor.

This plan replaces the sky rule in [20-style-and-rendering.md](20-style-and-rendering.md) (the pan-times-parallax composition) and the README's sky paragraph once taken. It does not change the stars' look (bins, dot size, palette, octaves), only what the camera is and how a star's screen position follows from it.

## Settled

- Stars are a seeded field: every star's direction, depth, brightness and arrival are a hash of (shell, face, cell, octave, world seed). The same world shows the same sky to every player, at every zoom, on every device.
- Perceived density holds across zoom: the count of stars per screen area is the same at the system level and at a planet, so zooming in reveals stars that were below the threshold, not a thinner sky.
- The stars' three brightness bins, the crisp one to two pixel dot, the fade at the surface, and the octave grids of plan 20 stand.
- The projection per level stands (plan 20): system and planet three-quarter, following the ship overhead (perspective in the cockpit), surface overhead for driving and three-quarter for a base, with the sky hidden on a surface.

## The sky camera

One camera, three quantities, a pose per level. The render camera (the orthographic one that draws the world, plan 20) is not the sky camera: an orthographic camera has no position along its axis and no lens, so the sky takes a perspective camera that would produce the same framing from a fixed point, and that point is what makes the sky consistent between levels.

| Level | Position | Pointed at | Lens |
|---|---|---|---|
| System | S, on the view axis (azimuth 45, elevation 30) at D system radii from the sun | the sun | 2 atan(frame half-height / D) |
| Planet | S, unchanged | the planet | 2 atan(frame half-height / distance from S to the planet) |
| Planet, turned or tilted | S turned about the sun to the new azimuth and elevation | the planet | as above |
| Following the ship | above the ship, at height H on the world's up axis | the ship, straight down | the cockpit's lens (40 degrees) |
| Base in orbit (structure view) | on the view axis at the structure, D_s structure heights out | the structure | 2 atan(frame half-height / D_s) |
| Surface (driving, base, flight) | hidden; the ground fills the view | | |

Between two levels the pose is tweened (position, direction and lens together, on the zoom path's own curve), so the sky moves through every intermediate frame with the world. The two kinds of move are then what the owner described:

- **System to planet** is a turn and a zoom from the same point. S is far enough that the turn is a few degrees (atan of the planet's offset over D); the zoom is the lens narrowing by the ratio of the frame half-heights, about 300 times on a phone. Every star in the planet's patch of sky stays in its place relative to the planet and spreads out from it; the stars from between them arrive dim.
- **Planet to following the ship** is a move: the camera travels from S to above the ship and turns from elevation 30 to 90, with the lens going from the synthetic value to the cockpit's. The sky turns through 60 degrees and, because the position changes by a system radius or more, the near shells shift against the far ones. The ship's own motion afterwards moves the camera with it, and the sky drifts by the shells' parallax.

A pan at the system level (the camera centre moving across the system) turns the sky camera to look at the new centre: the stars move by that angle, which from S is small (a half-system pan is atan(0.5 / D)), and not at all when nothing moves.

## Depth: the shells

Stars at infinity would not move when the camera translates, so the camera's position would mean nothing and a ship at cruise would see a fixed sky. The owner wants the position to matter, so stars have depth: K shells centred on the sun, radii R_1 < R_2 < ... < R_K in system radii, each with its own salt and its own grid. A pixel's ray from the camera is intersected with each shell; the hit point's direction from the sun is what the shell's grid is hashed on. The camera at S or above the ship is always inside every shell (R_1 > D), so each ray hits each shell once.

What the shells give:

- At the system level, with the camera at S and D a fraction of R_1, a pan or a turn moves every shell by nearly the same angle: the sky reads as one field.
- Following the ship, a move of d system radii shifts shell k by about atan(d / R_k): with R_1 = 4, a ship crossing a radius of the system sees the near stars drift 14 degrees, a third of the cockpit's screen, while the far shell at 25 moves 2 degrees. That is the stream behind a ship at cruise, slower than the ground, faster for the near stars.
- Transitions are consistent: the frame before a move and the frame after share every star, each at the position its shell's geometry gives.

Brightness does not follow the shell: a star's bin is from its hash, so a near shell is not a bright one. Shells differ in parallax only.

## Brightness and density across zoom

Each star has a magnitude m from its hash, and the octaves of plan 20 are the magnitude bands: octave k has four times the cells of octave k − 1, so its stars are two magnitudes dimmer as a class (m = 2k + u, u from the hash in [0, 2)), and the count of stars brighter than m doubles with each magnitude, as the real sky's roughly does.

The lens sets the limit: m_lim = m_0 + 2 log2(lens_0 / lens), with lens_0 the system level's. Halving the lens quarters the sky's area on screen, and the stars within two magnitudes of the old limit are four times as many per steradian, so the count per screen area holds. A star's drawn brightness is its bin, scaled by its arrival: it arrives over the last magnitude before the limit (an arrival threshold per star from its hash, as now), so new stars come in dim one by one, and a star more than a magnitude inside the limit is at its bin's full brightness. That is the normalization: the brightest stars in any view are at the top bin, and zooming in does not dim them, it brings the dim ones up to join them. Zooming out drops the dim ones first.

## The shader

One full-screen quad, as now. Uniforms: `camPos` (vec3, system radii, from the sun), `basis` (mat3, the sky camera's right, up and back), `fov` (radians), `shells[K]`, `mlim`, `resolution`, `seed`, `opacity`, `dpr`. The fragment builds the pixel's ray from its NDC, the lens and the basis; for each shell solves |camPos + t ray| = R_k for t > 0 and takes the hit's direction from the sun; maps it to a cube face and the tangent-angle cell grid; for each octave whose band is within the limit, hashes the 2 x 2 nearest cells for a star, projects it back through the camera to pixels and shades it by its pixel distance with the half-pixel smoothstep. The octave loop runs only over bands near the limit (about three), so the cost per pixel is K shells times three octaves times four cells.

The client computes the pose per frame from the level, the zoom path's progress and the ship's position, and the tween is on the pose, so the shader never knows about levels.

## Open

1. The projection table from the owner (planet orbit overhead) against this plan's planet level, which keeps the three-quarter view from S and makes the overhead the following view's. The two can both hold if the planet level's overhead is a tilt of S about the planet; the plan writes the simpler one.
2. K and the radii: three shells at 4, 10 and 25 system radii, or two.
3. D, the sky camera's distance at the system level: 5 system radii as now, or farther, which makes a system-level pan move the sky less.
4. H, the following camera's height, and whether the following sky camera tilts with the pilot elevation (60) or stays overhead.
5. Whether the base-in-orbit view takes its own pose (the table) or the planet level's with a narrower lens.
6. The cost on a phone GPU with K shells.

## Proposed

1. The plan's: planet three-quarter from S, overhead on following. Plan 20's projection table and the client's planet-level tilt change if taken.
2. Three shells, 4, 10, 25.
3. D = 5.
4. H = the cockpit's current distance; the following sky camera takes the pilot's elevation, so the cockpit's view and the sky agree.
5. Its own pose, D_s = 5 structure heights.
6. Measured on the fps bench with the world hidden; the shells are dropped to two if the phone frame exceeds 8 ms for the sky.

## Depends on

- Plan 20 for the levels, the projections and the zoom path.
- Plan 02 for the renderer and the fps bench.
- Plan 10 for the system's radius, which sets the sky's unit.

## Exit test

- A pan of half the system at the system level turns every star by atan(0.5 / D) within a pixel, and a frame with nothing moving leaves every star in place.
- A zoom from the system level to a planet keeps every star that was visible in the planet's patch, each at its position relative to the planet scaled by the lens ratio, and adds dimmer stars between them; the brightest stars' pixels read the same brightness before and after.
- Following the ship from the planet level, the sky turns continuously through the morph (sampled at four points, every star moving on an arc), and afterwards a ship moving d system radii shifts a shell-k star by atan(d / R_k) within a pixel, the near shell more than the far.
- Leaving the following view returns the sky to the frame it had before, star for star.
- The sky's frame cost on a phone is measured and under the budget in Proposed 6.
