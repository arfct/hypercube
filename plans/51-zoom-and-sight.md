# Zoom and sight

Amended 2026-11-07: a ship held by the home planet's gravity well has no system tier on its path until its crew welds a Thruster Mk3 ([36-tech-tree.md](36-tech-tree.md), Reach).

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

The zoom path was a ladder of levels, one tween per rung, with gaps between the rungs: the planet level framed three radii, the next step down was a surface or a base, and the ship level and the cockpit framed only a few cells round the ship. Any planet, base or system could be looked at from anywhere by selecting it. This plan replaces the ladder with a continuum of framings in five tiers, settles what the player may look at (where the ship is, and that place's parents), adds a base tier for any base, and makes a landing a camera move that keeps the ship in frame.

It keeps plan 43's model: the view record, `step`, `reconcile` and `repair` in `game/client/view-state.js` stay the one way the view changes, and the view walk in `npm test` checks the new rules. It amends plan 20's zoom path, plan 41's continuous pinch at the galaxy, plan 43's legality list and plan 44's level stack.

## Settled

### Tiers and stops

Five tiers, outermost first. Each has three stops: wide, mid and close. The wheel (one notch), the pinch (past the ratio) and the zoom buttons step one stop; past a tier's last stop they step into the next tier's first, and out of a tier's first into the previous tier's last. The zoom menu's rows jump to a tier's mid stop. Every step is the one camera tween (`MORPH_MS`, interruptible from the pose on screen).

| Tier | Focus kind | Wide | Mid | Close | Open when |
|---|---|---|---|---|---|
| Galaxy | `galaxy` | 2.5 times the neighbours' frame, within the disc | the frame that holds every lane neighbour (as built, plan 41) | 0.6 times that, at least 1.5 lane units | always |
| System | `system` | 1.6 times the system frame | the system frame (as built: 0.8 of the extent) | 0.4 times it, centred on your ship (on its planet when at one) | always |
| Planet | `planet`, then `surface` | 6 radii | 3 radii (as built) | 1.5 radii, centred on your ship | your ship is in that planet's space (2.5 radii) or on its surface |
| (the surface, under the planet tier) | `surface` | 112 surface cells | 56 | 28 | your ship is on that surface |
| Base | `structure` | 2.5 times the base frame | the base frame (as built: 7.5 of its cells) | 0.75 times it | your ship is on one of its pads, docked at it (the hub), or in its reach |
| Ship | `ship` | 16 cells round the ship (its neighbourhood) | 4 cells (the old cockpit framing) | the ship's own grid (as built) | you have a ship not in a lane |

Sizes are frame half-heights in world cells (on a surface, in that surface's cells), widened on narrow screens as now. The surface's three stops belong to the planet tier: on a surface the planet tier runs orbit wide, mid, close, then surface wide, mid, close. When a base comes before the ship on the path, the ship tier starts at its mid stop, since the base's close stop is already tighter than the ship's wide one.

The path is derived from the ship's situation only, never from the selection: galaxy, system, the planet when the ship is in its space or on it, its surface when on it, the base when the ship is at one, then the ship. Examples: in open space, galaxy, system, ship; holding at Libra, galaxy, system, Libra orbit, ship; on a pad at a surface base on Libra, galaxy, system, Libra orbit, Libra surface, the base, ship; docked at the hub, galaxy, system, the hub, ship. Without a ship the path is galaxy and system; in a lane, galaxy and system. A moon has no tier: on a moon's surface the path is galaxy, system, its planet's orbit, the moon's surface ([18-moons.md](18-moons.md)).

The cockpit (plan 43's level over the map) takes the ship tier's three stops: it opens at wide, the wheel and pinch step it to mid and close, and zooming out of its wide stop leaves it for the level beneath at that level's close stop. The old cockpit framing (4 cells) is its mid stop; the old continuous cockpit zoom is replaced by the stops.

The editor opens only at stops that frame what is built: a base at mid or close, the ship at close. Edit at a wider stop steps in to the first stop it can run at; zooming out of an editing stop closes the editor. The lattice and the view from below follow the same stops.

### Sight: no remote viewing

You see your ship's location and its parents: its base or planet, its system, the galaxy. A view of another planet, another base or another system is refused with `NOT HERE`: a tap on a distant planet, a selected base elsewhere, Enter on a base out of reach. Selection is unchanged (a distant planet can still be selected, labelled and sent to with Go); only the camera stays home. The zoom menu greys a tier that is not on the path with its reason (`NOT AT A PLANET`, `NOT ON A SURFACE`, `NOT AT A BASE`).

Later widenings, named here so they land in this rule rather than beside it: scanners (plans 36, 40) widen the system and galaxy maps (what is drawn on them, not where the camera may go), and Mk.3 and higher base Cores (plan 50) add cameras and remote control, which open a remote base's tier from anywhere. Neither is built.

### The base tier

The base tier is one tier for every base: an orbit base, a surface base, the hub and a free base not orbiting a planet. Its parent on the path is the surface (a surface base), the planet (an orbit base) or the system (the hub, a free base). This replaces plan 44's Orbit base and Surface base rows with one Base row.

### Landing as a camera move

Landing on a pad (Dock, Land on an orbital base, or an order that ends docked: Haul and Return end at the hub) and descending to a surface (Descend, Land on the planet or a moon) is one camera move that starts when the act is committed, not at touchdown, from whatever tier the view is on, the system and the galaxy included:

0. Approach: as soon as the client sends the act, or the ship's state shows a haul or return order given elsewhere, the view record steps to the deepest tier on the path that holds the ship and its destination (the base when it is in reach, else the planet whose space the destination is in, else the system; `approachView` in `view-state.js`, legal by construction and repaired anyway), and the camera eases over the morph's time (`MORPH_MS`) to the box round the ship as drawn and the destination (the base as drawn, or the body's drawn disc) and follows it while the ship closes, keeping both in frame.
1. Frame the ship and its target together at touchdown: the camera eases to the box round the ship as drawn and the pad (or the landing point), and follows it while the ship moves to hover over the pad (700 ms, plan 12's pad animation).
2. Ease in as it sets down: over the descent (600 ms) the camera moves to the target's mid stop, the base for a pad or the hub, the surface for a descent.

Dock and Land are instant in the sim, so their approach lasts until the next state shows the touchdown; a haul or return approaches for the whole flight. The approach ends, with the camera eased back to the view record's own pose, when the order is cancelled or replaced, when an instant act is refused (the server's error, or no touchdown within 2.5 s), when the player takes the stick, and on any view event of the player's (a zoom, a level, the cockpit, Edit, Escape). The view record moves to the target in `reconcile` (a landing row in plan 43's table, which also counts docking at the hub off the pads): from the planet, base or ship tier always, and from any tier while an approach is framing it. Reduced motion cuts: the record steps at commit and the view cuts to the target's stop at touchdown, with no camera move between. Launching from a surface returns the view to the planet's close stop; undocking leaves the view where it is when the base is still in reach.

Every tween also gets plan 39's pointing rule: the centre advances by the share of the half-height change done, not by time, so the point zoomed to never leaves the screen mid-tween. This is what keeps the ship in frame in phase 2 and in every other zoom.

### Plan 43's model, extended

- The view record becomes `{ kind, id, cockpit, editing, stop }`: `stop` (0 wide, 1 mid, 2 close) replaces the surface zoom, and `from` goes, since the way out is the path.
- `pathOf(ctx)` gives the tiers on the path with their first stop; `nextIn` and `nextOut` walk it.
- Legality adds: the focus is on the path (else `NOT HERE`); the stop is within its tier's stops; the editor only at its stops. The repair moves an off-path focus to the deepest tier on the path above it, at that tier's close stop.
- The walk's invariants, extended: (1) the view is legal, which now includes being on the path; (2) the large button does what it says; (3) the editor only at its stops; (4) the zoom is reversible: a zoom in that moved is undone by one zoom out, and zooming in from the galaxy reaches the ship's close stop; (5) the zoom pair is greyed exactly when the step changes nothing; (6) a focus off the path is refused with `NOT HERE` and changes nothing; (7) after a landing from the planet, base or ship tier, or from any tier during an approach, the view is at the landing's target; (8) the approach's view for every destination the ship could dock or land at is legal.

## Open

1. The stop sizes: the ship's wide stop at 16 cells and the others above are first guesses.
2. Whether the zoom button's caption shows the stop (a dot per stop) or only the tier.
3. Whether Escape steps one stop or one tier.

## Proposed

1. Keep them until a phone playthrough; they are constants in `main.js` beside the tier table.
2. Only the tier; the View menu marks the current tier, and the stop shows in its tip (`Planet orbit, close`).
3. One step of the path: Escape (and LEAVE) goes to the previous tier's close stop.

## Order of work

1. This plan (its own PR).
2. Built (the PR "Zoom tiers and stops, sight from the ship's path"): the tiers, the stops, the path and sight in `view-state.js`, the walk's new invariants, `main.js`'s framings, wheel, pinch, buttons and zoom menu, the README's zoom paragraph and plan 43's Settled.
3. Built (the PR "Landing keeps the ship in frame"): the landing move in `main.js` (`startLanding`, `landingPose`, `stepLanding`; phase 1 for the pad's 700 ms move or 600 ms on a surface, phase 2 over the pad's 600 ms drop or 700 ms on a surface) and the tween's pointing rule in `camera.js`.
4. Built (the PR "Docking and landing zoom to show the destination"): the approach (`destinationOf`, `approachView`, `reconcile`'s follow in `view-state.js`; `startApproach`, `approachPose`, `stepApproach`, `watchApproach` in `main.js`), the hub's off-pad dock as a landing, and the walk's invariant 8.

## Depends on

- Plan 43 for the view record, its repair and the walk; plan 20 for the projection per level; plan 41 for the galaxy; plan 44 for the zoom menu and the controls; plan 12 for the pad animation; plan 50 for the Cores that will add cameras.

## Exit test

- `node scripts/view-walk.mjs` on three seeds of 2,000 steps reports no invariant failure, with the eight invariants above.
- Screenshots: the ship tier's wide stop in open space shows the ship with room round it; the base tier at the hub; a tap on a distant planet toasts `NOT HERE` with the view unchanged; a pad landing mid-way shows the ship and the pad in one frame; a return to the hub ordered at the system tier shows the ship and the hub in one frame mid-flight.
