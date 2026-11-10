# The base's area, parking and zoom on the vehicle

Written 2026-11-09, from the playtest of plan 59's follow camera. Amends plan 59 (the zoom path), plan 54 (a base's reach) and plan 44 (Dock).

## Settled

1. **Zooming in always goes to the vehicle.** On a surface the zoom path runs surface, then ship; it passes through the base tier only when the vehicle is parked at that base.
2. **A base's functions work only inside its area:** cargo transfer, hauling to it, and editing it.
3. **The area is a circle** round the base, and its radius grows with each tier of the base's Computer.
4. **The perimeter is drawn on the ground while the vehicle is inside it.**
5. **Dock is Park on a surface.** In space it stays Dock.
6. **The perimeter is a true circle** (2026-11-09), not a stepped outline of cells.
7. **The base's grid starts large enough for the top tier** (2026-11-09): a surface base's grid is 28 x 28 cells (the diameter of Mk.5's radius, 14), centred where the old 12 x 12 footprint's centre was, still 3 layers. Orbital bases keep 12 x 12 (`STRUCTURE_CELLS`); the surface grid is its own constant, `SURFACE_BASE_CELLS`, read through `gridCells(s)`.
8. **Building only inside the area:** a cell is buildable when the circle of the Computer's built-tier radius (6, 8, 10, 12, 14) touches it even slightly, that is when the nearest point of the cell's square is within the radius of the grid's centre (`<=`, so a tangent cell counts). Placement outside is refused by the sim with OUTSIDE THE BASE'S AREA, so the server refuses it; each upgrade opens a ring of cells (140, 232, 360, 492 and 664 cells at Mk.1 to Mk.5). Pieces already outside the area stay and work; only new placement is refused.
9. **One circle:** the area that gates reach (transfer, haul, Enter, Edit) and the drawn perimeter use the same centre (the grid's) and radius.
10. **Existing worlds are migrated, not wiped:** on load (state v24) each stored surface base's corner moves 8 cells out (`s.x`, `s.y` minus 8) and every piece 8 cells in, so nothing moves in the world.
11. **Founding** keeps bases apart by the 28 x 28 grid: the spacing is 60 cells, centre to centre (more than the grid's diagonal, 39.6, so neither grids nor areas overlap). The site must be clear of range only where Mk.5's circle reaches; the rock under the whole grid is cleared.
12. **Framing:** the base tier and build mode on a surface base frame the current radius's circle (the radius and a margin), not the whole 28 x 28 grid; in build mode the grid shown is the outline of the cells the area touches, and the ghost on a cell outside it dims and a tap there is refused at once.

## Proposed

1. **The area replaces the surface reach.** `nearStructure` on a surface becomes: on the base's face, within the radius of the centre of its grid (Settled 7). Every surface gate reads it (transfer, haul and unload, Enter, Edit, the build window's Base side, the view's base). Space structures keep their rule (the ship holding in that planet's space).
2. **The radius by the Computer's built tier**, in surface cells from the footprint's centre: Mk.1 6, Mk.2 8, Mk.3 10, Mk.4 12, Mk.5 14 (halved from the first proposal, 2026-11-09). A base with no Computer (a frame just founded) has Mk.1's. (Superseded by Settled 7: the grid is 28 x 28 and the circle bounds what can be built.) Before plan 60 the reach is a square 12 cells beyond the footprint, 18 to 25 cells from the centre. The radius lives in `sim/constants.ts` as `BASE_RADIUS_CELLS` and is read by `baseRadius(s)`.
3. **The perimeter** is a dashed circle on the ground in the base's colour line (lavender), drawn at the surface, base and ship tiers while the vehicle is inside it and in build mode on the base. It hides when the vehicle leaves.
4. **Parked** means on one of the base's pads (`ship.pad`). On a surface the act reads `Park` (icon `local_parking`) and, while parked, `Drive off`; the refusal texts say PARK. In space they stay `Dock` and `Undock`.
5. **The zoom path on a surface:** galaxy, system, planet, surface, ship; with the vehicle parked, surface, base, ship. Build mode on the base still frames the base tier from anywhere inside the area, and leaving returns to where it was opened.
6. **Founding** keeps its rule (the new footprint may not overlap another base's; Settled 11 makes overlap impossible). Areas could overlap only with bases placed by hand; inside two, the nearer centre's base is the one the acts mean.

## Open

1. The radii are first guesses for a playthrough.

## Built

2026-11-09, branch `follow-close`: Settled 1 to 12 and Proposed 1 to 6, with these readings.

- `nearStructure` on a surface: on the base's face and within `baseRadius(s)` of `baseCentre(s)`, or standing on one of its pads (a pad an older grid left outside the area still counts). `nearbyStructures` sorts by distance, so the nearer base wins where areas overlap.
- Parked means standing on the pad: an order that drives the vehicle off its pad's cell now leaves the pad (before, an order kept `ship.pad` set while it drove away).
- Go to a base with no free pad, and Haul, end at `baseDoor`: the clear cell nearest the area's south point whose centre is inside the area (`atPerimeter` is now the area itself).
- The Base row of the zoom menu reads PARK TO VIEW THE BASE on a surface when unparked; build mode on the base is legal anywhere in the area and Escape returns to where it opened.
- The scripted climb (`progression-path`) builds blocks row by row inside the area and pads from the last row up, so parked rovers keep open ground; it reaches warp in 2h07m on seed ci (2h09m before).

## Exit test

- `npm test`, with `actions-path` and `view-walk` amended and `area-path` added: Edit and transfer refused outside the circle and allowed inside; the radius at each tier; the base tier on the path only when parked; Park on a surface and Dock in space; a cell outside Mk.1's circle refused, then allowed after a Computer upgrade; a cell the circle only touches allowed; a migrated v23 base keeping every piece's world position; a haul ending inside the area.
- Screenshots at 1280 x 800 and 390 x 844: the perimeter round a Mk.1 base with the vehicle inside, the same after a Mk.2 upgrade, Park on the bar, the build-mode grid limited to the area.
