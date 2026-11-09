# Input

Amended 2026-11-09: the picker's layout (the recent row, the drawer, Colour and Miter under the row) is replaced by the build and catalog window, [58-build-menu.md](58-build-menu.md). The picker rows of the tables below follow it; the drag that lays a run is Shift-drag since #175.

Amended 2026-11-03: there is no hub ([22-ships.md](22-ships.md), The ground start, has the table of what replaced each of its services). Mentions of the hub below are history.

One control scheme for three kinds of input: touch (a phone or a tablet), keyboard and mouse, and a game controller (the Gamepad API: Xbox, PlayStation, and the Backbone and Razer Kishi style controllers that clip on a phone, in a mobile browser too). The game has one inventory of actions, listed in the README's controls table, and every action has a mapping in each scheme or an explicit none with the fallback named. The tables below are by level of the zoom path (plan 20): system, planet, surface flight, surface driving, structure edit, ship edit. The README's table stays the icon and shortcut record; this plan is the record of what each input does where.

> Amended by [51-zoom-and-sight.md](51-zoom-and-sight.md): the wheel notch, the pinch and the zoom keys and buttons step one stop of a tier, not one level; the keys themselves are unchanged.

## Settled

- Keys are physical positions, `KeyboardEvent.code`, never `e.key`, so WASD, Q and E sit in the same place on Dvorak and AZERTY as on QWERTY; the shortcut tags read the layout's own letter through `navigator.keyboard.getLayoutMap()` where the browser has it (README, Keys). Every key in this plan is a code.
- Touch and the mouse are Pointer Events tracked by pointer id, no library (plan 12, model point 9): piloting is one finger or the mouse dragged on the view to boost along the drag; two fingers pan; a pinch or the wheel zooms; outside piloting one finger pans, a tap selects, orders or zooms; tap to navigate (plan 12, model point 10). No on-screen stick buttons.
- The chrome (since [44-action-bar.md](44-action-bar.md): the strip is the action bar, eleven actions in a fixed order, greyed with a reason; a tap selects and a second tap runs Go or Enter; View, zoom out and zoom in sit above the camera control, `[` and `]` step the levels): three menu buttons bottom left (View, Go, More), one camera control bottom centre (rotate, tilt, swipe), the strip of contextual order buttons bottom right, one large contextual button above the strip (Descend, Enter, Launch, Leave) that the Enter key also presses (plan 20).
- Building (plan 21): a tap attaches to the face it lands on, a drag lays a run, right-click or a two-finger tap deletes with any tool, the Delete tool for taps and drags, Undo in the strip; hover outlines the face a placement attaches to and the picked piece shows as a ghost in the cell; a tap flashes the same outline. The picker: the kinds in the drawer, the profile and the orientation as controls under the recent row; R rotates, Comma and Period step the profile (the miter), F flips where a kind has a flip.

Settled with the PR "[ and ] zoom everywhere; the miter steps on , and .": `[` and `]` are zoom out and in at every level, the editor included, as `-` and `=` are. They had stepped the miter while editing and zoomed elsewhere, so the same key did two things a level apart and zooming out of an editor took a different key than everywhere else. The miter moved to Comma and Period (`e.code`, so the physical keys under QWERTY's `,` and `.` on any layout, W and V on Dvorak; the shortcut tags read the layout's letters): a back and forward pair like the brackets, free in `KEYMAP` and the editor, and clear of W, A, S, D and Q, E, which plan 42 keeps for pitch, yaw and roll. The standalone builder steps the miter on the same keys.
- A game controller is detected through `navigator.getGamepads()` polled once a frame in the frame loop, with `gamepadconnected` and `gamepaddisconnected` for the toast; the standard mapping only. A CONTROLLER line in the telemetry names the pad while one is connected and reads IDLE until it is used. Left stick turns and thrusts, the right trigger thrusts, the left brakes, the bumpers step the zoom path, A is the large contextual button, B is Escape, Y, Select and Start open the View, Go and More menus (`client/gamepad.js`, `scripts/gamepad-path.mjs`). Since the PR "Controller: the D-pad walks the bottom row and its menus": the D-pad walks a chartreuse focus ring through the bottom row when both sticks are idle (left and right: the left buttons, then the right ones in their drawn order; up on a menu button opens its menu), A presses the lit button, and a greyed button shows its name and reason as its tip instead of running; in an open menu or the Settings dialog the D-pad moves through the rows, A chooses, B closes and the ring returns to the button that opened it; B with only the ring up clears it, and a stick, a touch or the mouse clears it too; a held direction repeats every 150 ms after 400 ms. There is no editor cursor yet, so the D-pad walks the row in edit too; when the cursor lands it takes the D-pad while editing and the row is reached by Start. The rest of the mapping below is next.
- On a phone the controller takes over from touch when any button is pressed or a stick moves, and touch resumes on a touch: the controller's state is `active` until a pointer lands on the view, which hands it back. Both are always listened to; the flag says which one the chrome draws prompts for.

## The three schemes

| Scheme | What it has | What it lacks |
|---|---|---|
| Touch | Direct pointing, multi-touch (pan, pinch, two-finger tap), the whole screen | Hover, a right button, modifier keys, analog thrust by a stick (the drag's length stands in), a hand free for a second control while the other drags |
| Keyboard and mouse | Hover, a right button, the wheel, a key per action, two hands | Analog input: thrust and turn are on or off |
| Controller | Two analog sticks, two analog triggers, four face buttons, two bumpers, a D-pad, Start and Select; play from the sofa or on a phone in a clip | A pointer: nothing can be tapped, so every pointing act needs a cursor |

## Controller buttons

The standard mapping (`gamepad.mapping === "standard"`), the indices `client/gamepad.js` exports as `BTN`:

| Index | Standard name | Xbox | PlayStation | Here |
|---|---|---|---|---|
| 0 | A | A | Cross | Confirm, place, the large contextual button |
| 1 | B | B | Circle | Cancel, leave, Escape; the delete mode in edit |
| 2 | X | X | Square | Mode (drive or fly) on a surface; Scoop elsewhere; Edit on and off in structure view |
| 3 | Y | Y | Triangle | View menu; the drawer while editing |
| 4 | LB | LB | L1 | Zoom path out; in edit, profile back |
| 5 | RB | RB | R1 | Zoom path in; in edit, profile forward |
| 6 | LT | LT | L2 | Brake, analog |
| 7 | RT | RT | R2 | Thrust, analog |
| 8 | Select | View | Share | Go menu |
| 9 | Start | Menu | Options | More menu |
| 10 | LS | left stick click | L3 | Damping toggle |
| 11 | RS | right stick click | R3 | Pilot (take or release the stick) |
| 12 to 15 | D-pad up, down, left, right | | | The focus ring: left and right through the bottom row (sticks idle), up opens the lit menu button's menu, A presses, a greyed button tips its reason; in a menu or Settings, the rows (B closes). Edit, once the cursor lands: the cursor cell by cell |
| axes 0, 1 | Left stick | | | Turn (x) and thrust (y forward) in flight and driving; the cursor in edit |
| axes 2, 3 | Right stick | | | Camera: azimuth and elevation follow the deflection at 120 degrees a second while held; the release snaps to the nearest quarter turn and stop, as the camera control's drag does |

Glyph prompts: while the controller is active, the large contextual button shows the face button's glyph (an A in a circle, drawn as text in the page's palette, the PlayStation shape when the pad id says so) at its left where the icon sits, and the menus show B at their foot. Nothing else gains a prompt. The bottom row is reachable through the D-pad's focus ring (amended: the strip was first meant as a touch and mouse surface only).

## Per level

Columns: what the action is bound to in each scheme. "none" names the fallback. Rows that do not apply at a level are left out of its table; the inventory is the union.

### System

| Action | Touch | Keyboard and mouse | Controller |
|---|---|---|---|
| Tap-to-navigate (select the ship, then the target) | Tap the ship, tap a planet or the hub | Click the ship, click the target | none; the Go menu (Select) lists the destinations, the D-pad chooses, A sends |
| Zoom path in | Tap a planet or the hub; pinch out | Wheel in; + ; click a planet | RB (the body nearest the screen centre) |
| Zoom path out | Pinch in | Wheel out; - ; Escape | LB |
| Pan | One finger | Mouse drag | Right stick in the cockpit only; at the map the camera follows the focus |
| View menu | Tap View | + and - step; tap View | Y, D-pad rows, A chooses, B closes |
| Go menu | Tap Go | Tap Go | Select |
| More menu | Tap More | Tap More | Start |
| Rotate (quarter turn) | Camera control's side wedges; swipe | Q, E | Right stick flicked left or right |
| Tilt | Camera control's top and bottom wedges; swipe | T | Right stick flicked up or down |
| Pilot | Tap Pilot; drag on the view | W, A, D or the arrows; Pilot | Left stick or RT; RS toggles |
| Steering (Turn or Direct) | More, Settings | More, Settings | Start, D-pad, A |
| Settings | More, Settings | More, Settings; Escape closes | Start, D-pad, A; B closes |
| Cockpit without the stick | View menu, Ship | Z | View menu, Ship (Y, then D-pad, A) |
| Goals panel (plan 52), at every level | Tap it for every step; its close button; More, Goals | J shows and hides; More, Goals | Start, D-pad, A |
| How to play (plan 52), at every level | More, How to play; a tap closes | H opens and closes; Escape closes | Start, D-pad, A; B closes |
| Damping | Settings, Damping | F | LS |
| Return ship to hub | Autopilot, Home base | Autopilot, Home base | Start, D-pad, A |
| Log | More, Show away log | L | Start, D-pad, A |
| Inventory sheet (plan 32) | The `inventory_2` button bottom left; More, Inventory | I (KeyI) | The focus ring's `inventory_2` button, A; the sheet's own rows are not on the ring yet |
| Name gate | The field and the button | Type, Enter | none; the gate needs the keyboard (a phone's on-screen one, a pad's is not offered) |

### Planet

As the system table, plus:

| Action | Touch | Keyboard and mouse | Controller |
|---|---|---|---|
| Descend (holding in the planet's space) | The large button | Enter | A |
| Build extractor | Strip, Build | Strip, Build | none; Start, D-pad, A once the More menu lists it (next) |
| Scoop loose ore | Strip, Scoop; tap a chunk with the ship selected | Strip, Scoop | X |
| Found an orbit base | Strip, Found | Strip, Found | none; More menu row (next) |
| Enter a structure | The large button | Enter | A |
| Haul | Strip, Haul | Strip, Haul | Go menu, Home base (Select, A) |

### Surface, flight (the autopilot or the stick in flight mode)

| Action | Touch | Keyboard and mouse | Controller |
|---|---|---|---|
| Thrust | Drag on the view: length is thrust | W, up, space: on or off, damping stops the ship when released | Left stick forward or RT, analog |
| Turn | Drag direction: the heading snaps to it | A, D, the arrows | Left stick x, analog turn rate |
| Steering: Direct (the Settings dialog) | Drag direction: the ship turns toward it at its rate and thrusts within 45 degrees | The arrows or WASD as a screen vector, diagonals allowed; down brakes | Left stick as a screen vector, its deflection the strength; RT thrusts ahead, LT brakes |
| Brake | Release (damping) | Down arrow, S in Turn steering; in Direct they are the down direction | LT, analog |
| Damping | Settings, Damping | F | LS |
| Mode (drive or fly) | More, Fly or Drive | M | X |
| Collect (the figure mines the nearest field; amended, plan 16) | Collect in the bar | C | none |
| Figure send (tap a deposit within range) | Tap the field with nothing selected | Click the field | none; the field nearest the ship is the Scoop order's target, the figure's trip needs a pointer (cursor next) |
| Launch | The large button | Enter | A |
| Enter a structure (near one) | The large button | Enter | A |
| Found | Strip, Found | Strip, Found | none (next: More row) |
| Zoom path out (to the planet) | Pinch in | Wheel out; - | LB |
| Pan and zoom the cockpit | Two fingers; pinch | Mouse drag; wheel | Right stick; none for the zoom (the cockpit frames the ship) |
| Tap-to-navigate | Tap a field or a structure while piloting | Click | none; Go menu |

### Surface, driving

As surface flight, in Bolo's units (plan 16): W accelerates 0.25 units a tick to the flats' cap, the down arrow brakes, the turn takes ten ticks at half rate then one brad a tick. The stick's analog turn scales the brad rate; the analog thrust scales the acceleration; LT is the brake. The camera is the overhead cockpit; the right stick pans it. Rock stops the ship; there is no action for it.

| Action | Touch | Keyboard and mouse | Controller |
|---|---|---|---|
| Steering: Direct | Drag direction, the ship turning at a brad a tick toward it and driving within 45 degrees | The arrows or WASD as a screen vector; down brakes | Left stick as a screen vector; LT brakes |

### Structure edit (the Edit tool on, in structure view)

| Action | Touch | Keyboard and mouse | Controller |
|---|---|---|---|
| Edit on and off | Strip, Edit | V | X |
| Pick a kind | The drawer (`apps`), tap a kind | The drawer; click | Y opens the drawer, the D-pad moves a lit item across its rows (layers, colours, kinds, objects), A picks, B closes; the View menu is a More row while editing |
| Profile (miter) | The profile thumbnails under the row | , and . ([ and ] stay zoom) | LB and RB (drawer closed) |
| Orientation | The rotate button | R; F flips where a kind has a flip | D-pad right rotates; D-pad left flips (next) |
| Recent | Tap one of the five | Click | none; the drawer, the profile and the orientation give the same piece in three presses |
| Place | Tap a cell or a face; drag for a run | Click; drag | A on the cursor cell; hold A and move for a run |
| Delete | Two-finger tap; the Delete tool then tap | Right-click; X then click | B on the cursor cell (B is the delete act, not a mode, so there is no mode to leave) |
| Undo | Strip, Undo | Z | Select |
| Layer | The drawer's layer slabs | 1, 2, 3 | D-pad up and down move the cursor's layer; the drawer's slabs too |
| Colour | The drawer's colours | The drawer | The drawer (Y, D-pad, A) |
| Drawer | The `apps` button | The `apps` button; Escape closes | Y; B closes |
| Roof off | Strip, Roof off | O | Start, D-pad, A (a More row, next) |
| Rotate, tilt, below | Camera control | Q, E, T, B | Right stick; below is a tilt past the ground, one more flick down |
| Turn a placed piece | none yet (the pick's rotate button turns the next piece) | E clockwise, Q back, with the pointer over the piece; over an empty cell they turn the pick | none yet |
| Leave | The large button | Enter; Escape leaves edit first | A leaves; B leaves edit first |
| The cursor | none; the finger is the cursor | none; the pointer is the cursor | A lit cell outline, chartreuse like the hover, on the picked layer; the D-pad moves it a cell, the left stick glides it (one cell per 150 ms past 0.5), it wraps at the grid's edge, and the ghost piece sits in it as it does under the pointer |

### Ship edit

The ship level (plan 20) does not exist yet; when it does, its table is the structure edit table with the small grid, the ship's cargo as the pool and no Found. The cursor's step is a subcell.

## Steering modes and the Settings dialog

Two steering modes, one choice for keys, touch and the controller alike, kept in localStorage (`exo.steering`, Turn by default) and switched in the Settings dialog:

- **Turn**: left and right turn the ship, up (W, the stick forward, RT) thrusts along its heading, down (LT) brakes; a drag snaps the heading to the drag. The sim's own interface.
- **Direct**: the input is a direction to thrust in, in screen space relative to the camera's azimuth (up is the top of the screen in every compass view and in the cockpit): the arrows or WASD, two at once for a diagonal; the left stick, its deflection the strength; the drag's direction, its length the strength. The ship turns toward the wanted heading at its own turn rate and thrusts once it faces within 45 degrees of it, so it moves like a ship and not a puck. Releasing everything coasts; the down arrow and LT brake. The mapping is a client layer (`client/steer.js`): each 50 ms the wanted heading is compared with the ship's and an ordinary pilot message (turn proportional to the angle left, thrust inside the cone) goes to the sim, which is unchanged.

The Settings dialog (`settings`, the last row of More) is a modal in the menus' style: Steering as two radio rows, Damping as its toggle (also on F), Controller as a line with the connected pad's name or none, and Close; Escape and a tap outside close it, and the stick keys are ignored while it is open. The controller reaches it through Start, the D-pad and A once the menus take the D-pad (next); B closes.

## What each scheme cannot do well, and the fallback

- Touch has no hover, so nothing lights before a tap: the tap flashes the outline for 180 ms (plan 21), which is how touch sees it. Touch has no right button: the two-finger tap deletes. Touch has one hand on the view while piloting: every order while piloting is a tap on the target (tap-to-navigate) or a menu, never a held button beside the drag; Scoop held over a field is the exception, since the ship is stopped.
- The keyboard has no analog: thrust is on or off, so damping (on by default) makes the release a brake, and the turn rate is the sim's constant. The mouse has the wheel and the right button, so it is the richest scheme at the map; it has one pointer, so two-finger acts (pinch, two-finger tap) have a key or a button (+, -, right-click).
- The controller has no pointer: the cursor cell in edit (above) replaces the tap, the Go menu replaces tap-to-navigate, and the body nearest the screen centre is what the bumpers zoom to; the bottom row is reached by the D-pad's focus ring. The name gate needs a keyboard. Text in menus is navigated by the D-pad with a lit row.
- A phone with a clip-on controller is both: the controller flies and edits, the thumb reaches the screen for anything that needs pointing (a field for the figure, a tap-to-navigate target), and the active flag flips to whichever was used last, so the prompts follow the hand.

## Detection and the frame loop

- `navigator.getGamepads()` returns a snapshot; it is read once a frame in `draw()` before the state check, so a pad connected before the socket is up still shows its line. The first connected pad with a standard mapping is the one read; a second pad is ignored.
- `gamepadconnected` fires only after a button is pressed in most browsers, and Safari on iOS needs a press too; the poll makes the line appear on the first press whatever the event does. The toast says CONTROLLER: <name>, the name being the id up to its first parenthesis, upper-cased, 24 characters at most.
- The deadzone is 0.15 on every axis, rescaled so the edge of the deadzone is 0; triggers read as `buttons[6].value` and `buttons[7].value`, pressed past 0.1.
- The stick message is the pilot message with `turn` and `thrust` as floats, which the sim already clamps to [-1, 1]; it is sent at most every 50 ms while the stick moves and at rest once on release, with the 500 ms keepalive the keys use.
- A press edge is one call per button per press; held buttons repeat nothing except the D-pad in edit and the menus (a step every 150 ms after 400 ms held, next).
- Remapping is deferred: the standard mapping covers the four families named; a pad without `mapping === "standard"` is listed in the telemetry as UNMAPPED and ignored.

## Fullscreen and install

The page is installable as a fullscreen web app (manifest display fullscreen, standalone fallback) so that on a phone no browser chrome takes space from the view and no browser gesture competes with the game's. A More row toggles document fullscreen where the browser allows it (Android Chrome, desktop) and hides once the page runs installed; iOS has no document fullscreen, so there the install (Add to Home Screen) is the fullscreen. A second More row offers the browser's install prompt when it is available.

## Open

1. Whether the cursor in edit is on the picked layer only or free in three axes (the D-pad up and down change the layer; a face attach needs the cursor to point at a block).
2. Whether B in edit is the delete act (proposed) or a delete mode toggle like X on the keyboard.
3. Whether the right stick's quarter turns should be a free turn that snaps on release, as the camera control's swipe does.
4. Which of the next items (the cursor, the More rows for Build, Found and Roof off, the drawer by D-pad, the glyph prompts) land before the ship level.
5. Haptics: `gamepad.vibrationActuator` on a collision with rock or a weld landing.

## Proposed

1. On the picked layer, with a block under the cursor attaching on top as a tap on its top face would, and D-pad up and down as the layer. Three-axis cursors are slow with a D-pad.
2. The act. A mode needs a mode indicator and a way out; the act needs neither.
3. Flicks. The swipe is a touch idiom; a stick flick that snaps a quarter reads as the wedge.
4. The cursor and the glyph prompts first, then the More rows, then the drawer by D-pad.
5. Not yet; nothing in the game vibrates.

## Depends on

- Plan 44 for the action bar, the meaning of a tap, docking at a pad and the one kind of extractor.

- Plan 42 for the full orientation of a piece and the rotation keys and touch tile.

- Plan 12 for the piloting input and tap to navigate.
- Plan 14 for the figure's acts (send, weld, delete as a shot).
- Plan 20 for the chrome, the camera control and the zoom path.
- Plan 21 for the builder gestures and the picker.

## Exit test

- Every action in the README's controls table has a mapping in all three columns above or an explicit none with the fallback named (diff the table's action column against this plan's rows).
- A controller plugged into a phone drives the ship from the hub to a planet, descends, edits a frame on a founded structure with the cursor and lifts off, in a playthrough log (`scripts/gamepad-path.mjs` run against the deployed URL in a mobile browser, and a real pad in a real phone's browser, the log pasted into the README's What works).
- `scripts/gamepad-path.mjs` headless: a scripted pad (navigator.getGamepads overridden in the page) brings the CONTROLLER line, a stick deflection turns and thrusts the ship, the triggers thrust and brake, the bumpers step the path, A presses the large button, B leaves, a touch hands the input back.
