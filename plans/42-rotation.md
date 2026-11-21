# Rotation in the editor

Pieces turn today about one axis only: a slope or corner has a low side (N, E, S or W), R and the picker's rotate button step it, and in the editor E and Q turn the placed piece under the pointer clockwise and back. Every piece's top faces up, so there is no slope on a wall and no slope on a ceiling. This plan gives pieces a full orientation (the 24 ways a cube can sit in its cell), fixes the keys for yaw, pitch and roll, and adds a touch control: a small preview of the piece that turns with a swipe.

This plan does not change the piece kinds, the profiles or the face-attach rule ([21-blocks-and-building.md](21-blocks-and-building.md)), and it keeps the controller mapping in [38-input.md](38-input.md) in step.

## Settled

- Rotations are quarter turns only. A piece occupies its whole cell (plan 21), so a turn that is not a multiple of 90 degrees would leave the grid.
- Q and E in the editor act on the placed piece under the pointer and on the pick over an empty cell; outside the editor they turn the camera (shipped in PR 43). This plan keeps that split for every rotation key.
- Keys are physical positions (`KeyboardEvent.code`), so the cluster sits in the same place on Dvorak and AZERTY (plan 38).
- Amended (the first build, yaw and pitch only): a piece stores `orient`, 0 to 23, 4 x tilt + yaw (`sim/orient.ts`): tilt is where the model's top went (up, E, S, W, N, down), yaw the upright model's low side, so the old `dir` is the yaw and the four upright orientations are the old dirs; state v25 gives every stored piece the orientation its dir names (`migrateOrient`). Pitch is on W and S, about the camera's right snapped to the grid (+x at the N view, turning a quarter with each compass view); roll on A and D, about the camera's forward snapped to the grid (the horizontal axis square to the pitch axis), D tipping the top to the screen's right; yaw on Q and E (R as E), as outside the editor Q and E turn the camera. The 24 orientations already hold every roll, so roll adds no stored state. Backquote resets the pick (Shift + Backquote drops the console while editing). Only armor's shape pieces tip (slope, corner and inner corner of Light, Heavy and Titanium armor): every functional block keeps its top up (thrusters, wheels, pads, solar, machines read "up"), so the sim refuses a tip for them (A <BLOCK> STAYS UPRIGHT) and a cube or a flat piece stores 0. The touch control is the current piece's tile in the build row (swipe across to yaw, up and down to pitch, a quarter per 32 px, the axis held from the first 12 px) and a pitch button (`3d_rotation`) and a roll button (`rotate_90_degrees_cw`) beside the rotate button. Proposed 1 to 5 are taken as written. The controller binding is not built.

## Prior art

| Game | Keys | Frame | Notes |
|---|---|---|---|
| Kerbal Space Program (VAB, SPH) | W/S pitch, A/D yaw, Q/E roll; Shift + key 5 degree steps; Space resets | F toggles absolute (world) and relative (part) axes in Rotate mode | The cluster the request names; players already know it from the flight keys, which use the same letters for the same axes |
| Space Engineers | Home/End pitch, Delete/Page Down yaw, Insert/Page Up roll | Relative to the view, snapped to the grid | Rotation only while the block is a ghost; a placed block must be ground down. Opt-in rotation hints draw the three axes on the ghost, the most cited help for "I can't remember the axes" |

What carries over: one key pair per axis, each pair undoing itself (press the other key of the pair to step back); axes taken from the view, not the world, and snapped to the grid's axes; the ghost showing the result before the tap; a visible hint of which key turns which way. What the game does better than both: turning a placed piece in place (Space Engineers cannot), which testers already use.

## The model: an orientation per piece

A piece gains `orient`, an integer 0 to 23 naming one of the cube's 24 rotations, applied to the piece's own model (the height field as drawn today, low side toward -x, top up) about the cell's centre. The existing `dir` maps onto the four orientations that keep the top up (N, E, S, W); a stored piece without `orient` reads as that, so no world needs a migration. The sim keeps a table of the 24 rotations as integer 3 x 3 matrices and a table of what yaw, pitch and roll do to each index, so a turn is a lookup.

What the 24 give that the four do not: a slope standing on a wall (a ramp up a hull side, a fin), a slope hung from a ceiling (a chamfered overhang, the underside of a nose), corners in every octant. A cube's orientation changes nothing visible and is kept only so a cube placed and later turned stays consistent.

Rendering: the piece's model is built as now and the group is rotated by the orientation's matrix; the thumbnail renderer does the same. Face attachment is unchanged: a piece still occupies its whole cell.

## Keys

| Action | Keys | Frame |
|---|---|---|
| Yaw (turn about the vertical) | E clockwise on screen, Q back | the world's up |
| Pitch (tip away from or toward the camera) | W away (forward, as a flight stick), S toward | the camera's right, snapped to the nearest grid axis |
| Roll (tilt left or right as seen) | A left, D right (the top moves to the screen's right) | the camera's forward, snapped to the nearest horizontal grid axis |
| Reset the pick's orientation | Backquote | |
| Old yaw key | R, kept as an alias of E | |

Every key acts on the placed piece under the pointer when there is one, else on the pick, as Q and E do now. Each turn animates over 120 ms and is undoable (Z). The axes are the camera's because a world-fixed pitch reads backwards half the time: after a quarter turn of the view, "tip toward me" would tip sideways. Snapping the camera's axes to the grid keeps a turn exact at any view angle; at the three-quarter view (azimuth 45) the camera's right falls between two grid axes, so the snap takes the one nearer the screen's horizontal, and the rule is the same at every azimuth.

Q and E keep yaw in the editor, the turn they make on the camera outside it, and A and D take roll. In the editor W, A, S and D are free: the flight keys are off while editing.

A hint: while the editor is open and a piece with sides is picked or hovered, three small arcs round the ghost show the yaw, pitch and roll axes with their key letters, in the dim lavender of the grid; they hide after the first turn of a session and return from Settings.

## Touch: the preview tile

A tile of 72 px (64 on phones) at the right end of the picker's control row shows the pick, or the placed piece last tapped, in the current view, lit like the ghost. Gestures on the tile:

| Gesture | Turn |
|---|---|
| A swipe left or right across the tile | Yaw, a quarter per 32 px of travel |
| A swipe up or down | Pitch, a quarter per 32 px |
| A swipe along the tile's edge (round its border, clockwise or back), or a two-finger twist anywhere on it | Roll, a quarter per 45 degrees of arc |
| A tap | Places nothing; flashes the orientation's axes |
| A long press | Resets the orientation |

The axis is chosen by the swipe's dominant direction in its first 12 px and held for the rest of the swipe, so a diagonal does not turn about two axes at once. The tile turns live with the finger, quarter by quarter, as the ghost does. A tap on a placed piece with the Edit tool on selects it into the tile (a chartreuse outline on the piece) so its orientation can be changed in place; tapping an empty cell or the drawer puts the pick back in the tile.

Why a tile and not gestures on the piece itself: a swipe on the scene already pans or lays a run, and a twist is the pinch's neighbour; the tile is the one place a swipe means only rotation.

## Controller

With the edit cursor of plan 38: hold LB and use the right stick, horizontal for yaw and vertical for pitch, a quarter per flick past 0.6; LB with the D-pad left and right for roll. Released, the right stick goes back to the camera.

## Open

1. Whether the pick's orientation persists across kinds (a slope's orientation kept when the pick changes to a corner) or resets per kind.
2. Whether recent-five entries carry the orientation (proposed: yes, a recent entry is the whole piece).
3. Whether a turned placed piece costs anything (proposed: no, as a yaw turn costs nothing now).
4. Pitch and roll frames at the overhead views (elevation 90): the camera's forward is straight down, so roll is about the vertical and duplicates yaw; the snap takes the screen's up direction as forward there.
5. A free (non-quarter) mode, as both games have: proposed never, because pieces fill cells.

## Proposed

1. Kept across kinds; Backquote resets.
2. Yes.
3. No.
4. At elevation 75 and above, roll is about the screen's up direction projected to the ground, snapped.
5. Never.

## Depends on

- Plan 21 for pieces, profiles and the face-attach rule; plan 38 for the key policy, the edit cursor and the controller.
- The sim's piece record and validation (`placePiece`, `turnPiece`) and the shared piece renderer.

## Exit test

- A slope turned with W from the pick lands standing on its side and is drawn and stored with the orientation the table names; the second tab sees the same.
- At azimuth 45 and at 135, W tips the ghost away from the camera both times, and the stored orientations differ by the yaw between the views.
- A placed slope under the pointer cycles through all four yaws with D and back with A, and through pitch and roll the same way, the camera never moving.
- On a phone, a horizontal swipe on the tile turns the pick a quarter per 32 px, a vertical one pitches, an arc rolls, and a diagonal swipe turns about one axis only.
- A world stored before this change loads with every piece drawn as before.
