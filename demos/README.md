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
