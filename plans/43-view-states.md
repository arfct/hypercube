# View states

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

Moving between zoom levels leaves the client in states it should never reach: an object's size stuck at another level's value, the editor still open after the ship has launched, the large button offering to enter something the ship is already on. This plan names the causes found in `game/client/main.js`, fixes the model the client uses for "what am I looking at", and sets the test that keeps it fixed.

It does not change the levels, their projections or the controls (plans 20, 38, 41); it changes how the client moves between them.

## What goes wrong, and why

| Reported | Cause in the code |
|---|---|
| Stuck in build mode after launching | The view is about ten independent variables (`focus` with its `from`, `cockpit`, `pilotOn`, `editing`, `surfaceZoom`, `galaxyZoom`, `elev`, `pan`, `wantDescent`, `wantWarp`), written from 66 call sites. The ship's situation changes on the server (a launch, an autopilot order that lifts off, a warp, a pad) and the client reconciles only three cases (`wantDescent`, a structure that no longer exists, a ship that no longer exists). Structure view on a surface stays open, with the Edit tool on, after the ship has left that surface by any path except the Launch row, which zooms out first. |
| ENTER <planet> on the planet's surface | The large button is right, the name is misleading: a founded base is named `<ship> <planet>` (`found()` in the sim), so near your own base on Libra the button reads ENTER GEIST LIBRA/ETA P/800 3. The label and the Enter key are also computed by two functions (`setEnterButton` and `enter`) that order their cases differently, so they can disagree. |
| An object's scale stuck | Not yet reproduced. Sizes are set per frame from the shown pose with depth-aware floors, but several objects are drawn only in some branches (`continue` past invisible ships, extractor and flag only when built, the ship grid only at the ship level) and keep the last transform they were given; a cache keyed without the level (`markKey`, `shipGrid.key`, `piecesKey`) can also hold a model built for another scale. Which object, from which level to which, is the first thing to capture. |

Reproduced since, and fixed ahead of the walk (PR "View fixes: the LEAVE walk, body sizes in the cockpit, one planet rule"):

| Report | Cause | Fix |
|---|---|---|
| At the hub, LEAVE from the ship level shows the hub, LEAVE again shows the ship, drawn giant | `setFocus` wrote a new `from` on every move into structure or ship view, including a step back, so LEAVE from structure view returned into the ship level it had come from | A step back restores the stored level with its own `from` |
| Toggling the cockpit and the planet level changes the planet's size, sometimes huge in the cockpit, worse after the wheel | The size caps that keep bodies apart at the map levels were computed in pixels from the camera's depth at the system's far edge, which in the cockpit is near or behind the camera, so the caps swung with the cockpit's distance and zoom | Caps in world cells from the orbit gaps and the elevation, independent of the camera; the cockpit zoom resets on entry |
| Unclear which planet the planet level (or leaving the cockpit with Z) goes to | Three rules: `planetFor` for the View menu, `selectedPlanet` for the label, and the focus from before the cockpit for leaving it | One rule, `selectedPlanet`, for all of them, ignoring a stale focus while following the ship: the labelled planet is the one you go to |

| Z at the galaxy toggles to a view with everything stacked in one place | The cockpit was a flag beside the focus, so Z at the galaxy put the cockpit camera at the ship while the galaxy kept drawing at sector scale; Z in structure view kept its grid under the cockpit | Entering the cockpit leaves the galaxy for the system and a building level for the level it was entered from; there is no cockpit in a lane |

`scripts/viewfix-path.mjs` replays the first three.

The common cause: the view is the product of many flags, the legal combinations are nowhere written down, and changes that come from the server do not pass through the code that keeps the flags consistent.

## The model

Two records, one derived from the other.

**Situation**, derived from the world state for your ship on every state message, never stored:

| Field | Values |
|---|---|
| `place` | `space`, `holding(planet)`, `surface(planet)`, `docked(structure)`, `pad(structure)`, `warp(from, to)`, `none` |
| `sector` | the ship's sector index |
| `near` | the structure in reach, or none |

**View**, the client's own:

| Field | Values |
|---|---|
| `level` | `galaxy`, `system`, `planet(p)`, `surface(p, zoom)`, `structure(s)`, `ship`, `cockpit` |
| `editing` | true only at `structure` and `ship` |
| `from` | the level to return to from `structure`, `ship` and `cockpit` |
| `camera` | azimuth, elevation, pan, galaxy zoom |

`cockpit` becomes a level, not a flag beside one, so "the cockpit over structure view" cannot be represented. `pilotOn` stays separate (it is the stick, not the view) but taking it forces the level to `cockpit`.

### Legality

A view is legal for a situation when:

1. `structure(s)`: `s` exists, is in the shown sector, and the ship is near it or the structure is the focused one on the same planet or the same planet's space. Editing additionally needs the ship near it.
2. `ship`: you have a ship that is not in a warp.
3. `surface(p)`: `p` is in the shown sector.
4. `cockpit`: you have a ship that is not in a warp.
5. `editing`: the level is `structure` or `ship`.
6. Everything else is legal in any situation.

### Reconcile

`reconcile(situation, previousSituation, view) -> view` is one pure function, run after every state message and after every local action. If the view is legal it returns it unchanged; if not, it moves to the nearest legal level by a table, and it follows the ship when the situation changed by the ship's own act:

| Situation change | View was | Becomes |
|---|---|---|
| `surface(p)` to `holding(p)` or `space` | `structure` on `p`, `surface(p)` | `planet(p)`, editing off |
| `holding(p)` to `surface(p)` | `planet(p)` | `surface(p)` |
| anything to `warp` | any but `galaxy` | `galaxy` |
| `warp` to `space` in sector k | `galaxy` | `system` of k |
| `docked(s)` to `space` | `ship` or `structure(s)` | `system`, editing off |
| a structure removed | `structure(s)` | its planet, or `system` |
| the ship removed | `ship`, `cockpit` | `system` |

The current special cases (`wantDescent`, `wantWarp`, the two checks at the end of `afterState`) become rows of this table.

### One function for the main act

`primaryAction(situation, view) -> { label, icon, enabled, run }` replaces `setEnterButton` and `enter()`; the large button shows its label and the Enter key runs it, so they cannot disagree. Labels name the kind of thing entered: ENTER BASE <name>, DESCEND TO <planet>, LAUNCH, LEAVE, EDIT SHIP, WARP TO <sector>.

Base names stop carrying the planet: a base founded on a surface is `<SHIP>.0`, then `<SHIP>.1` for the ship's next (`GEIST.0`, `GEIST.1`), the first number free. Bases already named `<SHIP> BASE` keep their names.

### One way to change the view

`go(event)` is the only writer of the view: events are `zoomIn(point)`, `zoomOut`, `pick(level)`, `pilot(on)`, `edit(on)`, `escape`, `primary`, `serverState`. Each event computes the next view and then runs `reconcile`, so a local action cannot leave an illegal view either. `setFocus`, `setCockpit`, `setEditing` and the zoom variables become internals of `go`.

### Transforms

Every drawn object takes its position, scale and visibility from the shown pose in every frame it is visible, and becomes invisible, not frozen, in every frame it is not. Caches of built models are keyed by what changes the model (pieces, roof, level) and never by a size; sizes are always applied per frame. An audit lists each `scale.setScalar` site and the branch that can skip it.

## Testing: a walk through the states

`scripts/view-walk.mjs`, run against a local worker, takes a seed and walks 2,000 random steps through the events above plus the server's (an autopilot go, a descent, a launch by order, a warp, docking at the hub, a base founded and removed). After every step it checks:

1. The view is legal for the situation (the legality list above).
2. The large button's label matches `primaryAction` and Enter does what it says.
3. No Edit tool, grid or ghost is visible outside `structure` and `ship`.
4. Every visible body, ship and structure has a screen size between its floor and its cap.
5. The level shown in the View menu is the level drawn.

A failure prints the seed, the step and the last ten events, so it can be replayed. `reconcile` and `primaryAction` are pure and get table tests in Node besides.

## Order of work

1. The walk and the invariants, run against main as it stands, to count failures by kind and to catch the stuck-scale case with its steps.
2. `primaryAction` and the base names: small, and removes the ENTER <planet> report.
3. `reconcile` on every state message: removes the stuck build mode and the other server-driven cases.
4. `go(event)` as the only writer; `cockpit` as a level.
5. The transforms audit, guided by what the walk caught in step 1.

Each step is one PR, with the walk's failure count before and after in its body.

> Amended by [51-zoom-and-sight.md](51-zoom-and-sight.md): the record's surface zoom becomes a stop (wide, mid, close) at every tier, `from` gives way to the path derived from the ship's situation, legality requires the focus to be on that path (`NOT HERE`), a base tier replaces the two base levels, landing is a reconcile row with a two-phase camera move, and the walk checks seven invariants.

## Settled

Landed (the PR "View record with automatic repair, and the view walk (plan 43)"):

- The view record and its rules live in `game/client/view-state.js`, pure, so the client and a Node script run the same code: `situationOf`, `selectedPlanet`, `levelOf`, `levelTarget`, `nextIn`, `nextOut`, `violations` (the legality list), `step(ctx, event)`, `reconcile(ctx, previousSituation)` and `repair(ctx)`.
- The record is `{ kind, id, from, cockpit, editing, zoom }`: the focus kinds as they were (galaxy, system, planet, surface, structure, ship), the cockpit as a level over the focus it returns to (so it cannot sit over the galaxy or a building level, a violation the repair removes), the editor, and the surface zoom.
- One entry point: `go(event)` in `main.js` runs `step`, then `repair`, then `applyView`, which writes the variables and moves the camera once with the standard morph. `setFocus`, `setCockpit`, zoom in and out, the zoom menu, Escape and Edit all go through it. Every state message ends in `reconcile` with the situation before it (the table above), then the repair.
- Legality as settled: a structure view is legal when the structure exists in the shown sector (a selected base elsewhere in the sector can be viewed); editing it needs the ship in reach; the ship level and the cockpit need a ship not in a lane; a planet or surface level needs the planet in the shown sector; the editor only at structure and ship; the surface zoom only on the surface.
- The repair drops the least it can, in order: the editor, the cockpit, then the level (a gone or foreign structure returns to the first map level on its way back, else the system; the ship level in a lane goes to the galaxy).
- Entering a building level that is already on the way back is a step back to it, so the way back never loops (the walk found ship, base, ship chains). A hub selected in another sector no longer opens the home hub's structure view from there (the walk found it).
- Open 1: a launch from structure view goes to the planet level, by any path (the table's first row). Open 2: a warp started from the ship level goes to the galaxy and arrives at the system level. Open 3: bases are named `<SHIP> BASE`, numbered from the second (`GEIST BASE 2`); stored bases named `<ship> <planet>` or `<ship> <planet> ORBIT` are renamed on load (state v7).
- `scripts/view-walk.mjs` runs in `npm test` and CI: three seeds of 2,000 steps through the view events and the server's (arrival, descent, launch, dock and undock, docking at the hub, a base founded and removed, a warp and its arrival, the ship lost and respawned), with the reconcile after every step as the client runs it. Its five invariants, as built: (1) the view is legal; (2) the large button's action does what its label says when run (LEAVE moves out, EDIT SHIP reaches the ship level, ENTER reaches that base, a server action is accepted) and on a surface never names the planet; (3) the editor only at structure and ship; (4) the way back is sound (map levels carry none, a building level's chain is short and never returns into itself or the cockpit); (5) the zoom pair is greyed exactly when zooming that way changes nothing. A failure prints the seed, the step and the last ten events; `node scripts/view-walk.mjs <seed> --steps N` replays one.
- Plan 51 as built: the record is `{ kind, id, cockpit, editing, stop }`; `pathOf`, `shipPlanet`, `shipBase`, `editStop`, `tierOut` and `landed` join the module; the walk checks seven invariants (legal and on the path, the large button, the editor at its stops, a reversible zoom that reaches the ship from the galaxy, the zoom pair, `NOT HERE` for a remote focus, a landing's target), and an eighth since the approach (the approach's view legal for every destination; a landing during an approach ends at its target from any tier).
- Not covered by the walk: on-screen sizes (invariant 4 as first written) need the renderer; `scripts/viewfix-path.mjs` keeps checking them in a browser. The transforms audit (order of work, step 5) is not done.

## Open

None of the three first questions remain; see Settled.

## Depends on

- Plan 44 for the action bar, the meaning of a tap, docking at a pad and the one kind of extractor.

- Plan 20 for the levels and their projections; plan 41 for the galaxy and the warp; plan 16 for descent, liftoff and founding; plan 38 for the inputs that raise the events.

## Exit test

- `scripts/view-walk.mjs` on three seeds, 2,000 steps each, reports no invariant failure.
- Launching from a base's structure view, by the Launch row, by Enter, or by an autopilot order from the Go menu, lands the view at the planet level with the editor closed.
- On a surface, the large button never names the planet the ship is on.
