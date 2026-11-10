# The base's area, parking and zoom on the vehicle

Written 2026-11-09, from the playtest of plan 59's follow camera. Amends plan 59 (the zoom path), plan 54 (a base's reach) and plan 44 (Dock).

## Settled

1. **Zooming in always goes to the vehicle.** On a surface the zoom path runs surface, then ship; it passes through the base tier only when the vehicle is parked at that base.
2. **A base's functions work only inside its area:** cargo transfer, hauling to it, and editing it.
3. **The area is a circle** round the base, and its radius grows with each tier of the base's Computer.
4. **The perimeter is drawn on the ground while the vehicle is inside it.**
5. **Dock is Park on a surface.** In space it stays Dock.

## Proposed

1. **The area replaces the surface reach.** `nearStructure` on a surface becomes: on the base's face, within the radius of the centre of its 12 x 12 footprint. Every surface gate reads it (transfer, haul and unload, Enter, Edit, the build window's Base side, the view's base). Space structures keep their rule (the ship holding in that planet's space).
2. **The radius by the Computer's built tier**, in surface cells from the footprint's centre: Mk.1 12, Mk.2 16, Mk.3 20, Mk.4 24, Mk.5 28. A base with no Computer (a frame just founded) has Mk.1's. The footprint's corners are 8.5 cells out, so Mk.1 covers it with a 3.5 cell margin. Today's reach is a square 12 cells beyond the footprint, 18 to 25 cells from the centre; Mk.1 is smaller than that. The radius lives in `sim/constants.ts` as `BASE_RADIUS_CELLS` and is read by `baseRadius(s)`.
3. **The perimeter** is a dashed circle on the ground in the base's colour line (lavender), drawn at the surface, base and ship tiers while the vehicle is inside it and in build mode on the base. It hides when the vehicle leaves.
4. **Parked** means on one of the base's pads (`ship.pad`). On a surface the act reads `Park` (icon `local_parking`) and, while parked, `Drive off`; the refusal texts say PARK. In space they stay `Dock` and `Undock`.
5. **The zoom path on a surface:** galaxy, system, planet, surface, ship; with the vehicle parked, surface, base, ship. Build mode on the base still frames the base tier from anywhere inside the area, and leaving returns to where it was opened.
6. **Founding** keeps its rule (the new footprint may not overlap another base's). Areas may overlap; inside two, the nearer centre's base is the one the acts mean.

## Open

1. The radii are first guesses for a playthrough.

## Exit test

- `npm test`, with `actions-path` and `view-walk` amended: Edit and transfer refused outside the circle and allowed inside; the radius at each tier; the base tier on the path only when parked.
- Screenshots at 1280 x 800 and 390 x 844: the perimeter round a Mk.1 base with the vehicle inside, the same after a Mk.2 upgrade, Park on the bar.
