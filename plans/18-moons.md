# Moons

Amended 2026-11-07: the home planet always has a moon, and its first moon holds Tungsten ore, Titanium ore and Silver ore for stage 3 of [36-tech-tree.md](36-tech-tree.md).

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

Plan 10 names moons as bodies ("planets, moons and stars are polyhedra") and plans 16 and 36 lean on them (two moon surface types; a terran crew's first trip off its planet is to its moon for Tungsten ore), but the generator makes none. This plan says which planets get moons and what a moon is, and settles where a ship can land from a planet's space: the planet, its moons and the pads of its orbital bases. It is a new plan rather than a section of plan 10 because it also changes the action bar (plan 44) and the zoom path (plan 51).

## Settled

### A moon is a body like a planet

- A moon is generated from the sector's seed with its planet, has a surface you can descend to, mine and found bases on, and a polyhedron that spins, exactly as a planet does. What differs: it goes round its planet instead of the star, it has no space of its own (it lies inside its planet's), and its surface is smaller.
- Ids and names follow the planet: the first moon of `p3` is `p3m1`, of `s4p2` is `s4p2m1`; Libra 3's moons are Libra 3a and Libra 3b, inner first.
- Moons are made by their own generator, seeded from the sector's seed and the planet's id (`<seed>:<planet id>:moons`), after the planets. The planets' draws are untouched, so a world that existed before moons gets the same moons a new world would, and nothing that exists moves: no planet, no orbit, no hub, no surface layout, no ship.

### Which planets, how big, where

| | Rule (from the moon generator's draws) |
|---|---|
| Count | by planet radius (300 to 2000): under 600, none (70%) or one; 600 to 1300, none, one or two (40, 40, 20%); 1300 and over, one or two (half each). The sector's outermost planet, the one nearest the hub, has at least one, so the first trip of plan 36 has somewhere to go. |
| Size | radius 0.15 to 0.3 of its planet's, at least 60 units |
| Orbit | a circle round the planet inside its space: one moon between 1.5 and 2.0 planet radii; two at 1.45 to 1.65 and 1.85 to 2.05. The largest moon on the outer orbit reaches 2.35 radii, inside the space's 2.5. |
| Period | one to two days of sim time (plan 13's clock, where the innermost planet takes two), the inner orbit the faster, each within 10% of its share of that range; the same direction as the planets |
| Phase | from the seed |
| Shape | a solid of 4 to 20 faces (plan 10's first two rows), from the seed; standing on a vertex, turning once a minute with its planet's sense of spin |
| Surface type | terran moon or exotic moon (plan 16), half each, except that a terran planet's first moon is a terran moon (plan 36's hand: Tungsten ore within reach of a terran home) |
| Richness | 1 to 15 from the seed, as a planet's |

### The surface

- 128 cells a side, a quarter of a planet's area, laid out by plan 16's generator with two sets of fields instead of four, so fewer fields and fewer universal kinds.
- The ores are plan 16's moon rows: a terran moon Tungsten ore and Zinc ore, an exotic moon Iron ore and Lithium ore, with the universal deposits but no Resin. Plan 46's materials table already carries these; nothing new is added to the catalog.
- No exotic lies on a moon: Isotope, Lattice and Culture stay trade and job goods (plans 33, 36, 49).
- Descent, liftoff, driving, flight, the figure, Scoop, Found, Build extractor and Enter work on a moon's surface as on a planet's. A base founded there has the moon as its body.

### Landing within a planet's space

A planet's space (2.5 radii, plan 16) is one place, and its moons are in it. A ship holding there, or sitting on a pad of a base there, can land on:

1. the planet's surface;
2. each moon's surface;
3. each orbital base in that space with a welded Computer and a free pad (plan 50), on the pad plan 23's bias picks.

Nothing else is a landing destination from there, and outside that space none of them is offered: Land on Libra 3a from open space, from another planet's space or from the hub is refused with `FLY INTO LIBRA 3'S SPACE TO LAND ON LIBRA 3A`. This is the same rule as plan 51's sight, which shows a ship its own place and its parents and nothing remote.

- **Land** replaces Descend in plan 44's Descend / Launch slot. It lands on the selection when the selection is one of the destinations above, else on the planet. The large button reads `LAND ON <NAME>` the same way. Landing on a base's pad is Dock at that base; Dock stays for any free pad (and the hub's) without choosing.
- From a surface the slot is Launch, back to the planet's space; landing somewhere else in that space is Launch, then Land.
- A moon's surface descends and lifts like a planet's: the point under the ship's bearing from the moon maps to the surface's longitude, and a liftoff sets the ship 1 to 1.5 moon radii from the moon, holding in the planet's space.
- **Go** to a moon goes to its planet's space and holds there; in that space Go is greyed with `ALREADY IN LIBRA 3'S SPACE: LAND`. A moon's gravity is not modelled; only the star's and the planets' pull a ship.

### Drawn

- In the line style of every body: lavender edges on the eigengrau fill, the spin of plan 20, the label only when selected or stood on. Each moon's orbit is a faded circle round its planet that fades out over one turn behind the moon, like a planet's orbit round the star.
- At the planet tier, moons are at their true size and place. At the system tier, where a planet is drawn at least 22 px (README, renderer), its moons' distances are scaled by the same factor as the planet so they sit outside it, each at least 3 px; they are hidden at the galaxy tier.
- A moon is selectable by a tap like a planet, labelled and shown in the telemetry (`TYPE: terran moon of Libra 3`).

### The zoom path

A moon has no tier of its own (plan 51). On a moon's surface the path is galaxy, system, the planet's orbit, the moon's surface, a base there, the ship; the zoom menu's Surface row names the moon. A liftoff from a moon returns the view to the planet's close stop.

### State

The world state's sectors gain `moons`: each a planet record with `parent` (its planet's id), `host` (a copy of its planet's orbit, speed and phase, so a moon's place is a function of the moon and the time alone) and `ground` (its surface type). The version goes to the next number with a migration that generates moons for every stored sector, refreshes every `host` from its planet on each load, and leaves planets, ships, bases and surfaces as they are. A planet whose Namer description happens to read "moon" stays a planet with plan 16's moon surface type, as now.

## Open

1. Whether a moon should have its own small space (arrival, holding and an orbital base round a moon) rather than sharing its planet's.
2. Whether Land from a surface should reach another destination in the same space in one action (Launch and Land together).
3. Whether a moon should ever carry an exotic, as a reason to visit a particular moon later in the climb.
4. The counts and the one-to-two-day periods, against a playthrough.

## Proposed

1. No: one space per planet keeps one hold, one orbital base per crew per planet (plan 16) and one rule for landing. Revisit if moons grow large enough to need their own orbit.
2. No for the first build; Launch then Land is two presses with the camera move of plan 51 between them.
3. No: exotics stay with other people (plan 36's R4 scarcity). A moon's draw is its two ores and its smaller, quicker surface.
4. Keep them until the playtest template's first-trip row (docs/playtest-template.md) has a time for the moon trip.

## Order of work

1. This plan (its own PR).
2. Built (the PR "Moons"; the zoom menu's Surface row still reads "Planetary surface" rather than the moon's name): moons in the generator and the state (the migration and its test), the moon surface, `canLand` and `land` in the sim with the server refusing with their reasons, the Land slot and large button, drawing and selection at the system and planet tiers, the zoom path on a moon's surface, the README; `npm test` covering the exit test's sim lines.

## Depends on

- Plan 10 for bodies and polyhedra; plan 16 for surfaces, descent and the moon types; plan 23 for pads and their bias; plan 36 for the first trip; plan 44 for the bar; plans 46 and 49 for which goods lie where; plan 50 for the Computer a pad needs; plan 51 for the path and sight; plan 13 for the clock the periods run on.

## Exit test

- `npm test`: the same seed gives the same moons (count, ids, radii, orbits, periods) twice and different moons for another seed; every moon lies inside its planet's space at every time sampled; a stored world from before moons loads with every planet, base and ship where it was and moons added.
- `npm test`: a ship holding in a planet's space lands on that planet's moon (on its surface, the surface 128 a side with only moon ores), founds a base there and scoops; Land on the same moon from another planet's space, from open space and from the hub is refused with the `FLY INTO ...` reason; an orbital base's pad in the space is a Land destination and the ship sets down on it.
- Screenshots: a planet with two moons at the planet tier; a ship on a moon's surface.
