# The starfield

The sky is drawn as if by one camera, the sky camera, with a position, a direction and a lens. At the system and planet levels the sky camera sits at one point just outside the system, on the view axis, and only turns and zooms: pointed at the sun it sees the whole system; pointed at a planet with a narrower lens it sees the sky behind that planet spread across the screen, with the dimmer stars between the bright ones brought up. When the view follows the ship the sky camera is pinned at the same kind of point on the follow axis and turns to track the ship, so the ship's motion sweeps the sky behind it. Stars are at infinity: the camera's position moves nothing, only its turn and its lens do. The shader draws the sky from the sky camera's pose alone; nothing is faked by a parallax factor.

Taken: this plan replaced the sky rule in [20-style-and-rendering.md](20-style-and-rendering.md) (the pan-times-parallax composition) and the README's sky paragraph; `game/client/render/starfield.js` holds the pose, the mix and the shader, and [../demos/starfield.html](../demos/starfield.html) is the reference. It did not change the stars' look (bins, dot size, palette, octaves), only what the camera is and how a star's screen position and brightness follow from it.

## Settled

- Stars are a seeded field: every star's direction, brightness and arrival are a hash of (face, cell, octave, world seed). The same world shows the same sky to every player, at every zoom, on every device.
- Perceived density holds across zoom: the count of stars per screen area is the same at the system level and at a planet, so zooming in reveals stars that were below the threshold, not a thinner sky.
- A star's luminance is exponential in its hash: equal counts per halving over seven halvings, from a tenth of Eigengrau4 to full, so most stars are faint and one in seven is above half; the dot grows a little with it. The crisp one to two pixel dot, the fade at the surface, and the octave grids of plan 20 stand.
- The projection per level stands (plan 20): system three-quarter, planet overhead, following the ship the pilot elevation (perspective in the cockpit), surface overhead for driving and three-quarter for a base, with the sky hidden on a surface. The sky camera takes the rig's azimuth and elevation for its axis, so a tilt or a turn at any level carries it round the sun.
- Stars are at infinity. Depth was tried as shells and rejected (below).
- The following pose is pinned: a fixed point D out on the follow axis tracking the ship. The camera does not travel with the ship; the ship's motion turns it.
- D = 5 system radii, at every level, one pose rule for all of them: position D out on the view axis, pointed at the frame centre, lens 2 atan(frame half-height / distance).
- Between poses the pointing advances by the share of the lens change (the mixPose rule): the lens runs geometrically and the position and the pointing move by s = (1 - r) / (1 - r1), r the lens over the start lens and r1 the end lens over it, so the target stays in frame while zooming.
- Arrival over a ramp of 3 magnitudes, half the ramp added to the limit, so a longer ramp dims the arriving stars without thinning the sky.

## The sky camera

One camera, three quantities, a pose per level. The render camera (the orthographic one that draws the world, plan 20) is not the sky camera: an orthographic camera has no position along its axis and no lens, so the sky takes a perspective camera that would produce the same framing from a fixed point, and that point is what makes the sky consistent between levels.

| Level | Position | Pointed at | Lens |
|---|---|---|---|
| System | S, on the view axis (azimuth 45, elevation 30) at D system radii from the sun | the frame centre (the sun, or where a pan put it) | 2 atan(frame half-height / D) |
| Planet | S turned about the sun to the level's elevation (overhead) | the planet | 2 atan(frame half-height / distance from S to the planet) |
| Planet, turned or tilted | S turned about the sun to the new azimuth and elevation | the planet | as above |
| Following the ship | pinned: S on the follow axis (the view azimuth, the pilot elevation 60), D from the sun; it does not travel with the ship | the ship | 2 atan(the cockpit's frame half-height / distance from S to the ship) |
| Base in orbit (structure view) | S, as at the planet level | the structure | 2 atan(frame half-height / distance from S to the structure) |
| Surface (driving, base, flight) | hidden; the ground fills the view | | |

Between two levels the pose is tweened on the zoom path's own curve: the lens geometrically, and the position and the pointing by the share of the lens change done so far (the mixPose rule in Settled), so the sky moves through every intermediate frame with the target in it. The two kinds of move:

- **System to planet** is a turn and a zoom from the same point. S is far enough that the turn is a few degrees (atan of the planet's offset over D); the zoom is the lens narrowing by the ratio of the frame half-heights, about 300 times on a phone. Every star in the planet's patch of sky stays in its place relative to the planet and spreads out from it; the stars from between them arrive dim.
- **Into following the ship** is a turn of S round the sun to the follow axis (elevation 30 or 90 to 60, over the pilot morph) and of the pointing to the ship, with the lens narrowing to the cockpit's. Afterwards the ship's own motion turns the camera, which sweeps the sky behind the ship by atan(distance moved / distance from S); a ship at cruise crosses a few screens of the cockpit's narrow lens a second, and a ship at rest leaves every star in place.

A pan at the system level (the camera centre moving across the system) turns the sky camera to look at the new centre: the stars move by that angle, which from S is small (a half-system pan is atan(0.5 / D)), and not at all when nothing moves.

## Depth: none

Stars are at infinity. Depth was tried in the demo as shells around the sun (stars hashed on the direction of the ray's hit on each shell, so the camera's position gave parallax): with the camera moving from S to above the ship the near shell swung 24 degrees on top of the 60 degree turn, and the sky read as a thing the camera flew through rather than a backdrop. With stars at infinity the move was closer to right. So the camera's position is not an input to the sky; a translation of the camera, following a ship at cruise included, leaves every star in place, and the sky moves only when the view turns (a rotate, a tilt, the turn toward a planet or the ship, the pilot morph) or the lens changes. The demo keeps the shells behind a toggle for comparison.

## Brightness and density across zoom

Each star has a magnitude m from its hash, and the octaves of plan 20 are the magnitude bands: octave k has four times the cells of octave k − 1, so its stars are two magnitudes dimmer as a class (m = 2k + u, u from the hash in [0, 2)), and the count of stars brighter than m doubles with each magnitude, as the real sky's roughly does.

The lens sets the limit: m_lim = m_0 + ramp / 2 + 2 log2(lens_0 / lens), with lens_0 the system level's lens on this screen, m_0 = 3 and the ramp 3 magnitudes. Halving the lens quarters the sky's area on screen, and the stars within two magnitudes of the old limit are four times as many per steradian, so the count per screen area holds. A star's drawn brightness is its bin, scaled by its arrival, a smoothstep over the ramp of magnitudes before the limit: new stars come in dim one by one, and a star past the ramp is at its bin's full brightness. Half the ramp is added to the limit so that a longer ramp keeps the count: the stars in the ramp are dim, not gone. That is the normalization: the brightest stars in any view are at the top bin, and zooming in does not dim them, it brings the dim ones up to join them. Zooming out drops the dim ones first.

## The shader

One full-screen quad, as now. Uniforms: `basis` (mat3, the sky camera's right, up and back; the up hint is the world's up, blended near overhead to the ground direction away from the view azimuth, so the view neither rolls at 90 nor turns with the ship's bearing), `fov` (radians), `mlim`, `ramp`, `resolution`, `seed`, `opacity`, `dpr`. The fragment builds the pixel's ray from its NDC, the lens and the basis; maps the ray's direction to a cube face and the tangent-angle cell grid; for each octave k while 2k < m_lim (at most 13), hashes the 2 x 2 nearest cells for a star with its magnitude 2k + 2u, projects it back through the camera to pixels and shades it by its pixel distance with the half-pixel smoothstep.

The client computes the pose per frame from the rig's settled pose (its centre, azimuth, elevation and half-height), and the tween is on the pose, driven by the rig's own tween progress, so the shader never knows about levels.

## Open

1. The cost on a phone GPU.

## Proposed

1. Measured on the fps bench with the world hidden; the octave count is capped if the phone frame exceeds 8 ms for the sky. At the cockpit's lens on a desktop (0.13 degrees) ten octaves run.

## Depends on

- Plan 20 for the levels, the projections and the zoom path.
- Plan 02 for the renderer and the fps bench.
- Plan 10 for the system's radius, which sets the sky's unit.

## Exit test

- A pan of half the system at the system level turns every star by atan(0.5 / D) within a pixel, and a frame with nothing moving leaves every star in place.
- A zoom from the system level to a planet keeps every star that was visible in the planet's patch, each at its position relative to the planet scaled by the lens ratio, and adds dimmer stars between them; the brightest stars' pixels read the same brightness before and after.
- Following the ship from the planet level, the sky turns continuously through the morph (sampled at four points, every star moving on an arc), and afterwards a ship moving in a straight line turns every star by atan(the distance moved / the distance from S), and a ship at rest leaves every star in place.
- Leaving the following view returns the sky to the frame it had before, star for star.
- The sky's frame cost on a phone is measured and under the budget in Proposed 6.
