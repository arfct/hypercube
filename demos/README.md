# Demos

Playable sketches that test one piece of the design. They are not the proposal, and where a demo and the page disagree, the page is current. Each demo is a single HTML file, served by Pages beside the page.

## `resources.html`: the resource chain on a planet

Live at https://arfct.github.io/exo-space/demos/resources.html. Generated in Google AI Studio and committed unchanged on 2026-10-25.

You fly a lander with planet gravity (arrow keys or WASD, Space to deploy; touch buttons on phones), buy structures at Storage, and drop them on the surface. The starter base is two T1 Extractors, a T2 Extractor, an Attractor, a Refiner and Storage, in that order along the surface.

How the chain works in the code:

| Piece | Behaviour |
|---|---|
| T1 Extractor | Throws one ore every 3.2 s, up and to a random side. |
| T2 Extractor | Throws one ore every 1.8 s, 1.4 times as fast. |
| Attractor | Accelerates every airborne ore within 380 units toward its own position, harder the closer it is (`(1 − d / 380) × 260`). Ore that comes within 16 units is absorbed. |
| Refiner | No behaviour of its own. Ore an Attractor absorbs pays 1 credit, 2 if a Refiner stands within 0.12 rad of the Attractor, and 6 if Storage also stands within 0.12 rad of that Refiner. A beam is drawn between them. |
| Storage | Required within 0.15 rad to buy a structure. |

The Attractor does not match the intended design. It is a point of attraction beside the Extractors, so their ore arcs overhead toward it and appears to drop into the Refiner next door. In the code, ore only ever enters the Attractor; the Refiner and Storage add a credit bonus for standing nearby, and no ore moves through them. The page's own definition, "pulls loose ore in its radius into adjacent Storage", is also unreviewed (see [decisions.md](../docs/decisions.md), "Proposed by the page, not decided").

## `starfield.html`: the sky camera of plan 39

Live at https://arfct.github.io/exo-space/demos/starfield.html. Written for [plans/39-starfield.md](../plans/39-starfield.md); standalone WebGL 2, no dependencies.

One sky camera with a pose per view: System and Planet keep the camera at S on the three-quarter axis, D system radii from the sun, and only turn and zoom; Follow ship puts it above the ship looking down with the cockpit's 40 degree lens; a tap on a planet or the ship, or the buttons, tween the pose. Stars sit on one to three shells (4, 10 and 25 radii) and the octaves are magnitude bands with the limit set by the lens, so the count per screen area holds across zoom and the bright stars stay bright. The sun, orbits, planets and ship are drawn through the same camera, so the world and the sky can be checked against each other: a pan turns the sky by the camera's turn, a zoom spreads it about the target, a move of the ship drifts the near shell against the far. Toggles: Stars infinity (the default and the plan's choice: the camera's position moves nothing, only its turn) or shells (the depth that was tried and dropped, kept for comparison); Follow pinned (the default: the camera sits at a fixed point D out on the follow axis and turns to track the ship as the system camera tracks a planet, with the planet level's kind of lens, so the ship's motion moves the sky) or riding (the camera travels with the ship close above it with the cockpit's lens: a translation, so the sky stays put). Sliders: shells (how many), D, density (the system level's limit magnitude), follow tilt (90 overhead, down to 30, which is the system axis and so no turn), ramp (the magnitudes over which a star comes up to its brightness, on a smoothstep; half the ramp is added to the limit so a longer ramp dims rather than removes). The HUD's SKY line reads the sky's turn rate in degrees and screens a second. The HUD's MOVE line reports what the last move did to the sky: the camera's turn in degrees, the near shell's parallax, the lens ratio. `?seed=` picks the field.

