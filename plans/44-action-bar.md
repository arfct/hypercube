# One action bar

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

The actions a player can take change from level to level and appear and disappear without explanation: Found is there in one orbit and gone in the next, a ship sometimes holds at a planet and sometimes sets down on a pad, Build extractor comes and goes, and a tap on a planet sometimes zooms the view and sometimes flies the ship there. This plan fixes one set of actions, shown in the same place at every level, each either available or greyed with the reason, and one meaning for a tap.

It builds on [43-view-states.md](43-view-states.md) (the view record and `primaryAction`) and replaces the contextual strip of [20-style-and-rendering.md](20-style-and-rendering.md) and [38-input.md](38-input.md).

## Why it reads as inconsistent now

| What a tester sees | The rule in the code today |
|---|---|
| Found is sometimes missing in orbit | Shown when the ship holds at a planet and has not already founded a structure in that planet's space (one per ship per planet), on a surface when no structure is in reach, and never in structure or ship view. A hidden button cannot say which of these it was |
| Sometimes the ship holds, sometimes it lands on a pad | On arriving in a planet's space the sim sets the ship down on a free pad of any structure in that space, without asking; with no structure or no free pad it holds. Nothing on screen says this will happen |
| Build extractor comes and goes | Shown only while holding at a planet that has no extractor. An extractor built this way is a flag on the planet, not a structure, so there is nothing to land on or build on. An extractor laid from the drawer is a piece on a base. Two things share one name |
| A tap sometimes selects, sometimes flies | A tap on your own ship selects it, with nothing drawn to show it; the next tap on a body then orders the ship there. Without that selection a tap zooms the view to the body. In the cockpit every tap orders the ship |

## Settled

- Every action the bar can show is shown at every level, in the same order, in the same place. An action that cannot be taken is greyed, never hidden.
- A greyed action says why: in its tooltip on a pointer device, and in a toast when tapped on a touch device (touch has no hover). The reason names the condition and what would meet it: `FLY INTO LIBRA'S SPACE TO FOUND A BASE`, `NEED 6 ORE, HAVE 2`, `YOU ALREADY HAVE A BASE IN LIBRA'S ORBIT`.
- The client's reasons are the server's refusals. Every action has one validator in the sim (`canFound`, `canBuildExtractor`, `canDescend`, ...) returning null or the reason; the server calls it before acting and the bar calls it to grey, so the bar never offers what the server will refuse and never greys what it would allow.

Landed (the PR "One action bar (plan 44)"):

- The validators are in `game/sim/world.ts` (`canGo`, `canDescend`, `canLaunch`, `canDock`, `canUndock`, `canEnter`, `canFound`, `canBuildExtractor`, `canScoop`, `canHaul`, `canMode`, `canPilot`, `canEdit`); the server's dispatch is `act()` beside them and refuses with their strings. `game/client/actions.js` builds the bar and the large button (`primaryAction`, which Enter also runs) from them; `game/scripts/actions-path.mjs`, run in CI, finds no disagreement over the exit test's situations.
- Arrival holds, at a planet and at the hub (a spawned ship is docked at the hub off the pads); Dock and Undock are messages and actions. Docked at the hub (`landed: hub`) stays as it was; Undock there returns to the hub's docking ring. Haul still unloads into the hub's pool on arrival; at the hub, Haul is greyed and Dock unloads.
- Build extractor is a message that lays an extractor piece on your base at the planet; the planet flag is gone, stored ones migrate on load, and the spill reads the piece. The hub takes no extractor (Proposed 4).
- A tap selects with a chartreuse ring at every level, the cockpit included; a second tap runs Go, or Enter for a base in reach, else steps in (Proposed 1). Go on a field sends the figure when the field is in its range on foot, else drives there. Found in orbit is one base per ship per planet; on a surface, anywhere no structure is.
- The controller paragraph landed with the PR "Controller: the D-pad walks the bottom row and its menus" (below, Controller). Warp is the large button and Go at the galaxy, not a twelfth bar action.

Amended for phones: the bar shows two actions, not eleven. The bottom right holds the most relevant two that can run (the first is the large act) beside an overflow that lists every available action; disabled actions are hidden rather than greyed, and their reasons appear when the action is tried by key or from a selection. Edit and the zoom menu sit bottom left. The fixed order below is the order of relevance and of the overflow. `game/README.md` has the layout.

## The actions

In this order, left to right, after the View, Go and More menus:

| Action | Available when | Greyed reason, for example |
|---|---|---|
| Go | something is selected that the ship can travel to, and the ship is not there | `SELECT A PLANET, BASE OR FIELD`, `ALREADY AT LIBRA`, `IN THE LANE` |
| Descend / Launch (one slot) | holding at a planet (Descend) or on a surface (Launch); Descend becomes Land, onto the selected planet, moon or orbital base's pad in that space ([18-moons.md](18-moons.md)) | `FLY INTO A PLANET'S SPACE TO DESCEND`, `FLY INTO LIBRA 3'S SPACE TO LAND ON LIBRA 3A` |
| Dock / Undock (one slot) | in a planet's space or at the hub with a free pad on a base there (Dock), or on a pad (Undock) | `NO BASE WITH A FREE PAD HERE` |
| Enter | a base in reach | `NO BASE IN REACH` |
| Found base | holding or on a surface, with no base of yours in that place | `YOU ALREADY HAVE A BASE IN LIBRA'S ORBIT`, `A STRUCTURE IS HERE` |
| Build extractor | at a base of yours at a planet, the planet without an extractor, the pool holding the cost | `NEED A BASE AT LIBRA FIRST`, `NEED 6 ORE, HAVE 2` |
| Scoop | over a field on a surface, or near loose ore in space | `NO ORE HERE` |
| Haul | carrying cargo, in the hub's sector, not at the hub | `CARGO EMPTY` |
| Edit | in structure view at a base in reach, or at the ship level | `ENTER A BASE OR YOUR SHIP TO EDIT` |
| Drive / Fly (one slot) | on a surface | `ONLY ON A SURFACE` |
| Pilot | you have a ship, not in a lane | `IN THE LANE` |

The large button of plan 43 stays: it is the one available action that is most likely wanted now (Descend when holding, Enter near a base, Launch on a surface with nothing near, Leave in a building level, Warp at the galaxy), shown large; the same action is also in the bar.

On a phone the bar scrolls sideways as the strip does now; the order is fixed so the thumb learns it.

## Pads become a choice

Arriving in a planet's space holds, always. Setting down on a pad is the Dock action (and the large button's when a free pad is there), and Undock lifts off it back to holding. The automatic set-down on arrival goes. The pad bias of plan 23 (your last pad, away from another player's) still picks which pad.

Amended (Go to a base): Go with a base as its target is the exception. It ends docked on a free pad of that base the ship may take; with none, it ends at the base's perimeter, within 1 cell of its footprint (`PERIMETER_CELLS`). From another face of the base's body it crosses in flight (plan 55); from elsewhere it flies to the body's space and descends beside the base (an orbital base: docks from its space). `ALREADY AT` applies only at the perimeter with no pad free, and `DOCKED AT` on its pad.

## One extractor

An extractor is one thing: a piece on a base. Build extractor in the bar places it on your base at that planet (on a free foundation cell nearest the planet's fields), at the cost from the pool; the drawer's Extractor places one where you tap. The planet-flag extractor goes; stored ones become a piece on a base founded for them at load. Because it is a piece on a base, the base is what you land on, dock at and build on.

## A tap

A tap selects, at every level, the cockpit included: the body, base, field or ship under it gets a chartreuse ring, the telemetry describes it, and Go and the other actions act on it. A tap on empty space clears the selection. A second tap on the selected thing does the large button's action for it when that action is Go or Enter (so two taps on a planet flies there, two taps on a base in reach enters it), and otherwise steps the view in, as now. Zooming the view is the wheel, the pinch, the View menu and the second tap; flying is Go, never a first tap.

Your own ship is selected like anything else; selecting it no longer arms the next tap.

## Levels and zoom

> Amended by [51-zoom-and-sight.md](51-zoom-and-sight.md): Orbit base and Surface base are one Base tier; every tier has three stops the zoom buttons step through, and the zoom menu's rows jump to a tier's mid stop; a row not on your ship's path is greyed with `NOT HERE`'s family of reasons.

A follow-up settled with the bar: the levels are one stack, outermost first, and zoom steps along it.

| Level | Focus kind | Edit mode | Reached by zoom in from |
|---|---|---|---|
| Galaxy (overhead, no rotation) | `galaxy` | no | |
| Solar system | `system` | no | Galaxy |
| Planetary orbit | `planet` | no | Solar system, at the selected planet (plan 43's `selectedPlanet`) |
| Orbit base | `structure`, a space base (the hub counts) | yes | Planetary orbit, when the base is selected or in reach and the surface is not open |
| Planetary surface | `surface` | no | Planetary orbit, when the ship is on that planet or a surface base on it is selected |
| Surface base | `structure`, a surface base | yes | Planetary surface, when the base is selected or in reach |
| Ship | `ship` | yes | any level whose next step is not open |

- Zoom out from a base returns to its parent level; from Ship, to the level it was entered from.
- The controls: zoom out and zoom in (`zoom_out`, `zoom_in`) either side of the View button above the camera control; the View button names the level and opens the stack as a menu, the bases indented, each greyed with its reason when not open. Keys: `-` and `=` (and the keypad's), and `[` and `]` by key position, which steps the profile instead while editing.
- At the ends the buttons are greyed with the reason (ALREADY AT THE GALAXY, ALREADY AT YOUR SHIP), as the bar's actions are. The galaxy greys the camera control's rotate wedges.
- Every step between adjacent levels is the one camera morph (`MORPH_MS`, the rig's easing), the bases and Ship included.
- The bar follows the selection: Go acts on it, Enter enters the selected base (or names it out of reach), and the labels name the target.

## Controller

The bar is reachable with the D-pad (plan 38's cursor walks the bar when the stick is idle and the cursor is not in the scene), A runs the focused action, and a greyed action shows its reason in the toast when A is pressed on it.

Built: the D-pad walks a chartreuse focus ring through the bottom row when both sticks are idle (left and right: the left buttons, then the right ones in their drawn order; up on a menu button opens its menu), A presses the lit button, and a greyed button shows its name and reason as its tip instead of running; in an open menu or the Settings dialog the D-pad moves through the rows, A chooses, B closes and the ring returns to the button that opened it; B with only the ring up clears it, and a stick, a touch or the mouse clears it too; a held direction repeats every 150 ms after 400 ms. The reason shows in the tip above the button rather than the toast, since the tip is where touch and mouse read it.

## Open

1. Whether the second tap's step in should be dropped, so a tap only ever selects and only the large button and Go act.
2. Whether Dock should also happen when the player flies onto a pad by hand (proposed: no; a pad is docked by the action only).
3. Whether the bar shows every action at the galaxy level, where nearly all are greyed (proposed: yes, for the fixed order; Warp joins the bar there).
4. What the hub counts as for Found and Build extractor (proposed: the hub is a base that no one owns; no extractor at the hub).

## Proposed

1. Keep the second tap; it is what the cockpit's tap-to-navigate became.
2. No.
3. Yes.
4. As stated.

## Depends on

- Plan 43 for the view record, the situation and `primaryAction`.
- Plans 16, 21 and 23 for founding, pieces, pads and the extractor; plan 31 for the extractor's mining.
- Plan 38 for the inputs and the controller cursor.

## Exit test

- At every level, the bar shows the same ten actions in the same order (eleven until plan 59 moved Found to the build window); for each greyed action the tooltip (pointer) and the toast (touch) give a reason, and that reason is the string the server returns if the action is sent anyway.
- A scripted pass over the situations (in space, holding with and without a base, on a pad, on a surface near and away from a base, in structure view, at the ship level, in a lane, at the galaxy) finds no action enabled that the server refuses, and none greyed that it would allow.
- Arriving in a planet's space with a free pad holds; Dock sets down on the pad; Undock returns to holding.
- A first tap on a planet never moves the ship.
