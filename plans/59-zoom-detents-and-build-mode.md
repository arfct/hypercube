# Zoom detents and build mode

Written 2026-11-09, from issue #183's Zoom item and the 2026-11-08 playtest: too many functions were tied to the zoom level, and players could not find them when they needed them. Amends plan 51's stops (three fixed framings per tier become a continuous range with a detent at each end), plan 51's editor stops, plan 20's projection table (three-quarter only while building) and plan 44's bar (no button depends on the zoom), and drops plan 43's cockpit level. Plan 43's model (`step`, `reconcile`, `repair`, the walk) stays the one way the view changes.

## Settled

1. **No button depends on the zoom.** What the bar, the large button, the overflow and the build window offer comes from the ship's situation and the selection, never from the tier or the zoom shown. Edit is always on the bar; it is greyed with its reason only when there is nothing to build on (in a lane, no ship). Ship status (#200) is a row at every zoom.
2. **Zoom is continuous within a tier.** The wheel, the pinch and the zoom keys and buttons move the frame's half-height smoothly between the tier's wide and close framings (plan 51's table), not between three stops.
3. **A detent between tiers.** A zoom that reaches the end of a tier stops there. Only a zoom that starts at the end of a tier, moving outward from it, goes to the next tier: zooming out from the wide end steps out to the previous tier's close end, zooming in from the close end steps in to the next tier's wide end. The step is the one camera tween (`MORPH_MS`).
4. **The three-quarter view is build mode's.** Outside build mode every tier opens overhead, except the follow camera on a surface (Settled 7). Entering build mode is what tilts the camera to the three-quarter view (elevation 30, the dimetric tile) and shows the build grid; leaving it tilts back and hides the grid.
5. **The build window chooses what is built:** a switch in the window toggles between building the base and building the ship, shown when both are possible here.
6. **A base is founded from the build window**, not from the bar or the overflow: Place base leaves the action list.
7. **The follow camera on a surface** (amended 2026-11-09, after the cockpit's removal confused the next playtest). On a surface, at the surface and ship tiers outside build mode, the camera looks at your ship from 30 degrees (one tilt step below the cockpit's 60) through the 40 degree lens, north up. A tilt or a pan leaves it; driving (the keys, the stick, a boost drag, direct steering) snaps the elevation and the pan back. On a surface the ship tier's close end frames the vehicle itself, a piece and a half each way, rather than its whole grid and a margin. A turn is kept. Space and the base tier stay overhead. Z stays free.

## Proposed

1. **The view record's `stop` becomes `zoom`,** a number from 0 (the tier's wide end) to 1 (its close end). The half-height is geometric between the two ends, `wide * (close / wide) ** zoom`, so a notch looks the same size anywhere in the tier. Plan 51's mid stops are where a tier opens: the menu's rows, a landing and the approach set `zoom` to the old mid's place in the range. The ship tier after a base starts at the old mid as now (its `lo`).
2. **What counts as one zoom** (the detent's "starts at the end"):
   - Wheel: a run of wheel events with less than 250 ms between them. Each event moves `zoom` by `deltaY / 600` (a 100 px notch is a sixth of a tier); a trackpad's stream is one run until the fingers rest.
   - Pinch: one two-finger contact. The frame follows the fingers' spread one to one.
   - Zoom buttons, keys (`=`, `-`, `[`, `]`) and the pad's bumpers: each press is one zoom and moves a third of the tier, so three presses cross it, as the stops did. Holding a key repeats within the tier and stops at the end; a new press crosses.
   A run that ends at an end leaves the view there; the next run in the same direction steps tiers. A run that reverses inside a tier moves back within it.
3. **Build mode opens from any tier** with Edit (V, the bar's button) and frames its target: the base at the base tier, the ship at the ship tier, each at the old mid zoom, tilting to three-quarter as it zooms (one tween). Leaving it (Edit, Escape) returns to the tier, zoom and overhead view it was opened from. The view record keeps that return point as `back`.
4. **In build mode the zoom stays in the target's tier:** both ends are hard stops with no step to another tier, and the step out is Escape.
5. **The target switch** sits at the left of the window's head, `Base` and `Ship`, when both can be built: the ship always (not in a lane), a base when one in reach is editable (`canEdit`). Switching moves the camera to the other target's tier. Edit's default target is the base when there is one, else the ship.
6. **Founding.** When no base is in reach, the switch's Base side still shows. Choosing it lists one row in the window, `Place base here`, with `canFound`'s reason when it cannot run (founding costs nothing; the base starts as a frame); tapping it sends `found`, and the new base becomes the target.
7. **The camera control turns and tilts at every tier, in build mode or not** (amended 2026-11-09). Outside build mode a tier still opens overhead and the tilt stops at the ground; the view from below is build mode's, because only build mode hides the ground planes for it. The galaxy still does not turn.
8. **Taking the stick changes no tier or zoom.** Pilot, the keys, a boost drag and the pad fly the ship from the tier and zoom on screen; on a surface, driving returns the follow camera (Settled 7).
9. **A zoom moves the frame with every event.** A zoom that lands while the camera is moving retargets that move rather than restarting it; an in-tier zoom eases out over 120 ms. Restarting an ease-in-out on each event of a 60 Hz wheel or trackpad stream held the frame still until the stream stopped.

## What each rule changes in the code

- `view-state.js`: the `cockpit` field, `setCockpit`, `following` and the cockpit's legality rules go; `zoom` for `stop` with `ZOOM_STEP` and the detent in `nextIn` and `nextOut`; `editStop` goes (editing is legal at any zoom of a base or ship tier); `edit` takes a target and records `back`; the repair keeps `zoom` in its tier's range.
- `actions.js`: `barActions` and `primaryAction` stop reading `view.level` (Edit is never hidden; the trade and Edit ship acts follow the ship, not the tier); `found` leaves `ACTION_IDS` for the build window.
- `main.js`: `pilotPose`, `pilotPan`, Z and the zoom menu's cockpit row go, and `setPilot` no longer moves the view; `levelHalfH` interpolates; the wheel and pinch handlers run zoom runs with the detent; `levelElevation()` is overhead unless editing; `buildingMode()` is `editing`.
- `picker.js`, `buildmenu.js`: the Base/Ship switch and the Place base row.
- `scripts/view-walk.mjs`: invariant 4 becomes "a zoom run that moved within a tier is undone by one run back; a run from an end steps one tier"; invariant 3 becomes "editing only at a base or ship tier"; a new invariant that the bar is the same at every zoom of one situation; the cockpit event and its invariants go.

## Open

1. The wheel's scale (a sixth of a tier per notch) and the 250 ms run gap are first guesses for a phone playthrough. **Left for a playthrough by a person; nothing to build** (2026-11-10, plan 64). The exit test's headless driver for the wheel and pinch is `scripts/client-live.mjs`, which pinches and pans with touch events; the wheel run at the system tier is not driven.

## Order of work

1. This plan (its own PR).
2. Built: the continuous zoom and the detent (`view-state.js`: `zoom`, `midZoom`, `nextIn`/`nextOut` with `cross`; `main.js`: `levelHalfH`, `zoomRun`/`runZoom` for the wheel and the pinch; the walk's invariant 4).
3. Built: the cockpit's removal (`pilotPose`, `pilotPan`, `setCockpit`, Z and the zoom menu's Z tag go; taking the stick moves no view; a one-finger drag boosts only with the stick taken; the sky's pinned camera goes, `starfield.js` reads the world camera at every tier).
4. Built: build mode (overhead outside it, the three-quarter tilt on entry in the one morph, the return point `back`, the zoom held in the target's tier) and the bar without zoom ties (`found` leaves `ACTION_IDS`; Edit always shown, greyed only in a lane; the large button reads the selection and the ship; the overflow's Computer and Ship status rows at every zoom; the walk's invariant 9).
5. Built: the build window's target switch and Place base (`picker.js`: the `Base`/`Ship` radio pair at the left of the head and the one-row Base side, `Place base here` with `canFound`'s reason; `main.js`: `buildSwitch`, `chooseBuildSide`, `followFounded`; the README and the how-to card).

## Depends on

- Plan 51 for the tiers, the path and the framings; plan 43 for the view record and the walk; plan 58 for the build window; plan 54 for founding; issue #200 for ship status.

## Exit test

- `npm test` with the walk's amended invariants on three seeds of 2,000 steps.
- A headless driver: wheel runs at the system tier move the half-height continuously and stop at the end; the next run steps the tier; a pinch does the same.
- Screenshots at 1280 x 800 and 390 x 844: the base tier overhead, the same base in build mode at three-quarter with the grid, the window's Base/Ship switch, and Place base on a surface with no base.

## Amendment (2026-11-09): the surface zoom and ship build mode on a surface

1. **The surface tier zooms continuously to the vehicle.** On a surface the surface tier runs from 112 cells of half-height to the vehicle itself (`SURFACE_CLOSE_CELLS`, 1.25 cells: its 2 cell hull and a margin), geometric in between, and opens at the middle of that range (about 11.8 cells). The ship tier is off the zoom path there (`pathOf`), since stepping into it was a detent and it drew the vehicle as its north-aligned grid, which stopped it turning with its heading; the View menu's Ship row goes to the surface tier's close end. Build mode on the ship still frames the ship tier (`viewPath` adds it while editing). In space the ship tier stays the last tier.
2. **Ship build mode on a surface keeps the vehicle's world pose** (owner, 2026-11-09: "switching to ship build should not rotate the vehicle relative to the world, but instead focus the camera on the vehicle in the context of the world"). The ship's grid frame (`client/frame.js`: `gridFrame`, `cellToWorld`, `worldToCell`, `rayToCells`) carries a pivot and a turn: on a surface the pivot is the centre of the pieces' footprint at the ship's point and the turn is its heading, the pose its mark is drawn with in flight, and a piece is `SURFACE_SHIP_STEP` (a third) of a surface cell, the size the vehicle has always been drawn at, so entering or leaving build mode neither moves, turns nor resizes it. The pieces, the grid and layer outlines, the hover outline and subcell, the ghost, the picked box, the shots and the figure are placed through the frame, and picking walks the pointer's ray in the grid's own axes. The pivot is held while build mode is on, so a piece laid at the footprint's edge does not slide the vehicle under the pointer; the mark takes up the new footprint on leaving. A placed piece's side and the picker's thumbnails read the compass relative to the grid (`gridQuarter`), so "toward the camera" stays toward the camera on a turned grid. The camera centres on the vehicle at build mode's three-quarter elevation and the compass azimuth (the world does not turn), with the surface drawn round it. In space the frame is axis-aligned and centred on the grid, as before: heading 0, half a structure's cell.
