# The game UI in system-ascii

Written 2026-11-12. Supersedes plan 24's "Not moved" rule ([24-jgs-ui.md](24-jgs-ui.md), Settled: what moved into the game): menus, Settings, the gate, the picker, the build window and the map labels no longer stay HTML in IBM Plex Mono. Plan 24 keeps the model (cells, roles, components as functions, protection, buttons and touch) and the font measurements; this plan says what draws it and in what order the client converts.

## Summary

Every border, window, menu and component in the game client is drawn in [arfct/system-ascii](https://github.com/arfct/system-ascii) in its style: frames, dividers, rows, chips and text on the jgs cell grid, in the Landroid theme. The renderer is the system's HTML renderer, `renderDOM` (system-ascii PR #4): it draws a `Grid` as positioned elements laid out in device pixels, and its controls are real `<button>` elements, so focus, keyboard, controller, typed input, scrolling and accessibility are the browser's. The Canvas renderer is deprecated, and the text regions already drawn through it (the consoles, the away log, the toast, the tips, the How to play sheet, the inventory and trade text) move to `renderDOM` first. The face stays jgs-vector. Material Symbols stay as the icons, drawn as cell blocks. Button and row sizes stay at 44 px; what changes is what is drawn inside them. The work is two system-ascii PRs and then six exo-space PRs, each of which leaves the game shippable, ending with IBM Plex Mono gone from `game/client`.

## Settled

Decided 2026-11-12, after a review of system-ascii against this client (an inventory of 45 UI surfaces, the components and icons they need, and a PR order).

1. **The whole client UI converts.** All borders, windows, menus and components in `game/client` (and the standalone builder, `build.html`) are drawn in the system-ascii style. This reverses plan 24's rule that the menus, Settings, the gate, the picker, the drawer and the map labels stay HTML in Plex Mono. The exceptions are the ones listed under Proposed (scrim, sign-in brand buttons and images, the camera control and the touch stick).
2. **`renderDOM` is the renderer; the Canvas renderer is deprecated for now.** Measured in headless Chrome on system-ascii PR #4's branch (`node scripts/parity.mjs`): `renderDOM` matches the Canvas renderer pixel for pixel (0 differing device pixels on `examples/hud.js`) in jgs7, jgs5 and jgs9 at devicePixelRatio 1, 1.5, 2 and 3 × scale 1 and 2. In jgs-vector the frame's vertical stroke has no break (no device row without ink) in any of 30 combinations of devicePixelRatio 1, 1.25, 1.5, 2, 2.625, 3 × scale 1, 1.25, 1.5, 1.75, 2; in 12 of them one or two rows are thin (under half the mean ink) where antialiased cells meet. One machine, one Chrome build; Safari, WKWebView and Firefox are unmeasured. Components stay functions that write cells into a grid (checkable as text with `Grid.toString()`); `renderDOM` makes each target the chip itself, a native button with `aria-pressed`, `aria-disabled` and a reason, activation on `click`, keyed by id so focus survives a re-render. The existing Canvas regions (`client/ascii.js`) move to `renderDOM`; `render` stays in the package only until nothing imports it.
3. **The face stays jgs-vector.** The system supports both the bitmap faces (jgs5, jgs7, jgs9) and the vector face; the client uses the vector face through `renderDOM`'s `jgs-vector-cell` alias (the same woff2 with ascent and descent overrides so the glyph sits on the 15-font-pixel line).
4. **The base font size is 100 percent.** Today's default scale, 1.25, is labelled 100% in Settings, and the other steps are relative to it: the scales 1, 1.25, 1.5 and 1.75 are labelled 80%, 100%, 120% and 140%. The scales themselves, their storage (`exo.fontScale`) and the default do not change, so a player's saved size is kept; only the label does. At 100% a cell is 8.75 × 18.75 CSS px, 44 columns on a 390 px phone (arithmetic from the 7 × 15 font-pixel cell).
5. **Material Symbols stay,** drawn as cell blocks through `g.icon(x, y, w, h, name, fg, { font, weight, label })`: the ligature centred and clipped to its cells, in the cell's role colour. No icon is replaced by a jgs glyph, the radio and checkbox marks included. The icon's stroke matches the text's: its `wght` (and `GRAD`) is set per rendered size and scale from a stroke-width fit measured in system-ascii's spec, replacing today's fixed weight 100, with `opsz` at the icon's size clamped to 20 to 48.
6. **Button and row sizes stay** unless a surface cannot be drawn otherwise: 44 px buttons, icon buttons and menu rows keep their size, and the chips, frames and text are drawn on the cell grid inside them. `renderDOM`'s targets take a hit size in CSS px that need not be whole cells, which is what lets a 44 px row hold a 2.35-row cell grid.
7. **system-ascii's plans 01 to 03 keep their unbuilt items marked not built** (the build-time atlas, dirty cells, native renderers); the mirror and the components this plan needs are built, the rest waits for a consumer.
8. **Icon-only buttons are an icon alone in a frame** (system-ascii `iconButton`): the box drawn in box-drawing cells, the whole box the target, the label as the button's accessible name and tip. Sizes stay close to today's: `.ib` 44 × 44 with a 22 px icon, row icons 20 px, the Settings stepper 32 × 32, the bar's `--b` up to 56 px with the icon at 0.72 of the side; the box is the nearest whole number of cells and the hit rect keeps its 44 px minimum. The bar buttons, the goals close, the stepper, the inventory and build-window heads and every close button use it. A window's close sits on its title bar (system-ascii's panel `close`): the frame draws the close icon on its top stroke two cells left of the top-right corner and the app's own button is laid transparent over those cells, its hit grown to 44 × 44 CSS px inside the window and short of every other target (`client/ui/close.js`); the build window, the inventory, Settings and the trade dialog (both through `hostWindow`, which moves any button reading Close there) and the how-to sheet do this; the invite sheet's OK and Not now are answers, not a close, and the colour popover has none, and the how-to's close, scrolled past its title bar, stays pinned at the box's top right as a plain 44 px icon button. A menu with a close starts its first target on the fourth row so the close's hit has room below it. The build window's category tabs are system-ascii's `lg` size, the base toolbar's button at the bar's `--b` (56 CSS px on a desktop, 45.5 on a 390 px phone).
9. **The flicker cascades line by line:** each row of a region starts the 900 ms step pattern a fixed delay after the row above (system-ascii `rowDelay`, Proposed 60 ms), so a ten-row panel takes 1,440 ms. Reduced motion draws at rest.

## The surfaces

The client's UI, grouped by kind, with the system-ascii pieces each kind is drawn from and the exo-space PR that converts it (Order of work, below). Files are under `game/client/`.

| Surface type | Surfaces (selector, file) | Drawn with | PR |
|---|---|---|---|
| Text on the world | Catalog and ship consoles (`#catalog`, `#ship`), away log (`#awaylog`), toast (`#toast`), crew and chat lines (`#crew`, `coop.js`), goals text (`#goalsText`, `goals.js`) | `textRegion` (from `ascii.js` into the library), halo, `motion` (flicker), the hidden text mirror | EX-1 |
| Tip | `#tip` (`main.js`) | `tooltip` (a `panel` grid); placement stays in the client | EX-1 |
| Hybrids with Canvas text today | How to play body (`goals.js`), inventory text (`inventory.js`), trade text (`trade.js`) | `textRegion` now; their HTML boxes convert with their window in EX-3 and EX-4 | EX-1 |
| Menus | Menu shell (`.menu`), View (`#viewMenu`), Go (`#goMenu`), More (`#menu`), Computer sheet (`#computerMenu`, `coop.js`, `drones.js`), Jobs (`#jobsMenu`, `jobs.js`), recipe picker (`#recipeMenu`, `recipes.js`); row kinds `.row`, `.sub`, `.on`, `.grey` with `.why`, `.kv`, `.sep`, `.empty`, `.zrow`, `kbd` | `windowFrame`, `row` with its states, `divider`, `kv`, `heading`, `note`, `key`, `g.icon`, `scrollRegion`, `nextTarget` | EX-2 |
| Dialogs | How to play (`#howto`), Settings (`#settings`, `agent-access.js`), trade sheet (`#trade`), invite (`.pop.invite`, `coop.js`), halt (`#halt`), away (`#away`) | `modal` (Tab trap, Escape, focus return), `windowFrame`, `row`, `slider` (a `meter` over a native range), stepper (two buttons and a value), `g.icon` radio and check marks; the scrim a CSS box | EX-3 |
| Inventory and build UI | Inventory sheet (`#inventory`), build window (`#buildWin`, `picker.js`, `buildwin.css`) and its row kinds, build row (`#picker`), modifiers (`#pickctl`), colour popover (`.pop`), symbol tile (`.itile`) | `windowFrame`, `tabs`, `segmented`, `row`, `meter`, `toolbar`, slots holding the rendered thumbnails as `<img>`, the item tile as a cell block, the colour chip | EX-4 |
| Text entry | Sign-in gate (`#gate`, `account.js`), debug console (`#console`, `console.js`), chat input (`#chatInput`), the Computer's rename and invite-link fields | `field`: a frame drawn by the grid around a slot holding a native `<input>` set in the jgs-vector face at the cell size | EX-5 |
| Bar and buttons | Base bar left (`#menus`) and right (`#strip`), global `button` style, `.ib`, `kbd`, the focus ring (`.padfocus`), goals close (`#goalsClose`) | `toolbar`, `button`, `key`, `g.icon`, the focus outline one font pixel outside the chip | EX-6 |
| Labels on the world | World labels (`#labels .lbl`, `render/labels.js`), pings (`coop.js`) | One-row grids with a halo (Open 1) | EX-6 |
| Marks on the world | Camera control (`#cam`, `camctl.js`), touch stick (`#dragStick`) | Stay SVG and CSS; strokes one font pixel wide, sizes in whole cells | EX-6 |
| Standalone builder | `build.html`, `build.js`: `#status` and `#hint` as HTML text, a 4-button bar, a 4-row menu, the build UI | `textRegion`, `toolbar`, `windowFrame`, the EX-4 build layouts | EX-6 |

## Proposed

Defaults from the review that were not contested; each holds until a PR shows it wrong.

- **Two greys go.** `buildwin.css`'s `--bw-line #3A3A4D` and `--bw-muted #9B9BB2` are off the palette: dividers take the frame's role and muted text takes `dim`. A small visible change to the build window.
- **The colour spheres become a two-cell chip** (`██`) in the colour, in the modifier and the popover. The radial gradient was the UI's only non-flat element.
- **The modal scrim stays a flat CSS box** (`rgba(22,22,29,.7)`), not cells: a shade-glyph scrim over a moving world would shimmer.
- **Google and Apple sign-in buttons and the gate's logo and wordmark stay outside the system.** Google's button is its own iframe and both brands set their own button rules; the marks are images.
- **The camera control and the touch stick stay SVG and CSS,** with strokes of one font pixel and sizes in whole cells: diagonals and circles are not cells.
- **Driver scripts keep working through the controls layer.** Each target keeps today's id, classes, role, `aria-*` and `data-*`; text that is not a control is in the hidden mirror, so `textContent` reads as before. `client-live.mjs`, `coop-tabs.mjs`, `zoom-capture.mjs` and `lag-probe.mjs` query the DOM and must pass unchanged, and the `window.__dbg` hooks that read rows read the same elements.

## Open

1. **World labels and pings.** They move at sub-pixel positions every frame and are collision-hidden. **Proposed:** each label a one-row `renderDOM` grid drawn when its text changes and moved by a `transform` snapped to whole device pixels, its halo the renderer's own; label draw time per frame measured before and after in EX-6. If that costs more than today's HTML labels, labels keep plain DOM text in `jgs-vector-cell` with a one-font-pixel `-webkit-text-stroke` halo and `paint-order: stroke`.
2. **A 44 px row against the cell grid.** At 100% a cell row is 18.75 CSS px, so 44 px is 2.35 rows, and a window's frame is whole cells. **Proposed:** a row's text and chips sit on one cell row centred in its 44 px target; the window's body is a scroll region inset one cell inside the frame, and the frame's height rounds the body up to whole rows, the remainder below the last row. Fine pointers keep today's row heights.
3. **Scrolling.** Menus, Settings, the build window, the inventory, trade and How to play scroll. **Proposed:** native overflow scrolling of the body inside the frame, with the frame, head and foot fixed; no snapping to rows; the native scrollbar hidden and a one-column scrollbar (`│` track, `█` thumb) drawn in the frame from `scrollTop`; `dragScroll` for the mouse as plan 24 describes.
4. **Row states in cells.** **Proposed** (the review's table): rest `accent` on `panel`; hover and focus a `ghost` background across the row; selected or on, `flag` text with `▌` in `flag` in the first column (today's 2 px chartreuse inset bar); greyed `ghostText`, still focusable and pressable, the reason as a second line or in the tip; the focus ring a one-font-pixel outline. State roles (`focus`, `hover`, `selected`, `error`) are names in `spec/tokens.json`, no new colours.
5. **The debug console's log.** It needs text selection and a long scrollback. **Proposed:** the frame and prompt drawn by the grid; the log stays DOM text in `jgs-vector-cell`, selectable, with no frame glyphs inside it.
6. **Thumbnails.** The build window's rendered block images are 44 to 56 px today. **Proposed:** they stay `<img>` at today's size in a slot (decision 6), and the slot is the nearest whole-cell block that contains them.
7. **Item symbols.** Plan 37's symbols are not in jgs; today `ascii.js` hides the cells and paints a coloured square after the Canvas render. **Proposed:** the tile is a two-cell block with the item's colour as its background and the symbol drawn through the renderer's fallback font (Noto Sans Symbols, weight 600), the only cells that are not the jgs face.
8. **Thin joints in jgs-vector.** 12 of 30 measured combinations have one or two thin rows in a vertical stroke, among them devicePixelRatio 2 and 3 at 1.25 (the 100% step). **Proposed:** accept them, since no combination breaks; reopen if they show on a phone at 100%, with whole device pixels per font pixel (a `snap` option, which changes the size steps per screen) as the fix.
9. **Safari and WKWebView.** The vector face's line placement relies on `ascent-override` and `descent-override`, with a baseline measured at load as the fallback; neither is checked outside Chrome. **Proposed:** run the parity script's frame in Safari on a Mac and look at the menus on an iPhone before EX-6 removes Plex Mono; until then EX-2 to EX-5 ship with Plex Mono still loaded for the surfaces not yet converted.
10. **The pin.** **Proposed:** exo-space pins only merged commits of system-ascii's `main` (`github:arfct/system-ascii#<sha>`), never a PR branch, so EX-1 waits for PR #4 and EX-2 for the components PR.
11. **Removing the Canvas renderer.** **Proposed:** system-ascii keeps `render` until EX-1 lands and nothing imports it; deleting it is a system-ascii decision of its own after that.

## Order of work

Each exo-space PR runs `cd game && npm run check && npm test`, leaves the game shippable, and updates the README's text-regions and HUD lines for what it converted. New pure layout functions live in `game/client/ui/` and return a `Grid`; `game/scripts/ui-path.mjs` (picked up by `scripts/run-tests.mjs` as a `*-path.mjs`) snapshots each layout's `toString()` at 44 and 64 columns and checks hit rects and drawable glyphs.

**system-ascii**

1. **PR #4, "Cleanup and an HTML renderer"** (open). The review's cleanup (role resolver, `ready()`, targets with a reason, `click` activation, keyed targets, `Grid.motion`, `divider` and `dividerV`), `renderDOM` with `web/dom.css`, `g.icon`, the parity script, the Canvas renderer marked deprecated.
2. **The components PR.** `row` with states, `kv`, `heading`, `note`, `key`, `field` and slots, `check`, `segmented`, `tabs`, `slider`, `windowFrame`, `tooltip`, `toolbar`, `scrollRegion`, `modal`, `nextTarget` (from `client/padnav.js`), `textRegion` (from `client/ascii.js`), `fit(face, scale, px)`, state roles; fixtures modelled on the More menu, Settings and the build window, with text snapshots and hit-rect checks; the preview shows them.

**exo-space**

1. **EX-1. Pin bump; text regions to `renderDOM`.** Bump `game/package.json` to the merged PR #4; `ascii.js` draws its regions (consoles, away log, toast, tip, crew, goals, How to play body, inventory and trade text) with `renderDOM` and shrinks to theme, scale and item tiles; `build-client.mjs` copies `dom.css` and `targets.css`; the Settings size labels read 80%, 100%, 120%, 140%; `ui-path.mjs` added.
2. **EX-2. Menus.** A window host (`client/ui/host.js`: frame, body scroll region, controls layer, mirror) and the menu layouts (`client/ui/menus.js`): the shell, View, Go, More, Computer, Jobs and the recipe picker, every row kind.
3. **EX-3. Dialogs.** Settings (with the Tab trap it lacks today), How to play, trade, invite, halt and away, on the CSS scrim.
4. **EX-4. Inventory and the build UI.** The inventory sheet, the build window with its tabs and row kinds, the build row, the modifiers and the colour popover; `buildwin.css` reduced to slot sizing; the two greys gone.
5. **EX-5. Text entry.** The gate's fields, the chat input, the debug console, the rename and invite-link fields; Google's and Apple's buttons and the brand images stay.
6. **EX-6. Bar, labels, the builder page; IBM Plex Mono removed.** Both halves of the base bar, the button styles, `kbd`, the focus ring, world labels and pings, the camera control and touch stick restyled, `build.html` and `build.js`; the IBM Plex Mono link, `--font-scale` in CSS and the dead rules (`#btnEnterOld`, `.sraw`, `.smat`) deleted.

## Depends on

- [24-jgs-ui.md](24-jgs-ui.md): the cell model, tokens, protection, buttons and touch, and the font measurements.
- [38-input.md](38-input.md): the controller's D-pad focus walk and the per-scheme rules the controls layer keeps.
- [44-action-bar.md](44-action-bar.md): the bar's actions, greyed with the server's reason, focusable and pressable.
- [58-build-menu.md](58-build-menu.md): the build window's layout, tabs, rows and All switch, which EX-4 redraws without changing.
- system-ascii PR #4 and the components PR.

## Exit test

Each line is a command or a capture that can be rerun.

- `cd game && npm run check && npm test` passes on every exo-space PR.
- `node scripts/ui-path.mjs` (in `npm test`): every layout's `toString()` matches its checked-in snapshot at 44 and 64 columns; every glyph a layout emits is drawable in jgs-vector; no two hit rects overlap, and every target is at least 44 × 44 CSS px under a coarse pointer at the 100% and 140% steps.
- `scripts/client-live.mjs`, `scripts/coop-tabs.mjs`, `scripts/zoom-capture.mjs` and `scripts/lag-probe.mjs` pass with no change to the scripts.
- Screenshots at 390 × 844 and 1280 × 800 (`scripts/shot.mjs`) of each converted surface: the six menus, each dialog, the inventory (stacked and two columns), the seven build tabs with All on and off, the gate, and every level of the zoom path with the bar and labels.
- `rg -n "IBM Plex" game/client` returns nothing after EX-6.
- A controller drive after EX-2 and EX-4: `window.__dbg("padFocus")` after D-pad down three times in a menu reports the third row; the D-pad walks the build window's tabs, rows and shape grid.
