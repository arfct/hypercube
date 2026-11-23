# Editing the exo*space page

Rules for an agent changing `index.html`, which is the live page. Each rule comes from a correction the group made on 2026-10-25; [docs/decisions.md](docs/decisions.md) has the record.

## The page states the current proposal and nothing else

No references to earlier drafts, version numbers, chat messages, or who said what. History lives in `docs/decisions.md`. The page was stripped of all of it at the group's request, twice.

## Names appear only as document authors

Anywhere in the repo, a person is named only to credit a document or work they wrote ("Dan Sandler's Stardle"). Discussion is reported without speakers: write the point, not who said it, and not who supplied a file.

## Prose is condensed

The last full rewrite cut the page from 4,981 words to 2,785, at the group's request. A card is two to four sentences. A change that adds a system removes words elsewhere. The page's own rule applies to the design as well: anything added later pays by removing or simplifying something else.

## Merging to main publishes

GitHub Pages serves `index.html` at https://arfct.github.io/exo-space/, deployed by `.github/workflows/pages.yml` on every push to `main`. The site is public and marked noindex. The workflow publishes `index.html`, `demos/*.html` and `plans/*.md` rendered to HTML by `scripts/build-plans.mjs`; keep anything quoting private documents out of all three. Links in plans to `../docs/` and `../sources/` are rewritten to the GitHub URLs, which need repo access. Work goes on a branch and a PR; merging it publishes, so merge only when the change is meant to be seen. Check a draft locally first: `index.html` is a standalone document and opens directly in a browser.

The earlier Claude artifact (https://claude.ai/artifact/WGNSyraMCFXpMJ87DuNCBX) is frozen at version 12. Don't publish to it.

## Visual system

- Single dark theme by choice, in Landroid's palette: eigengrau `#16161D`, two fill shades `#1C1C26` and `#232330`, line colors lavender `#B7B7FF`, cyan `#6FE3E0`, peach `#FFC79A`, pink `#FFB7D5`, and chartreuse `#C6FF00` for flags and stars. All colors are tokens in `:root`.
- Type on the page (`index.html`) and the demos is IBM Plex Mono for headings and labels, IBM Plex Sans for body.
- The game client (`game/client`) is drawn entirely in arfct/system-ascii (plan 68): every border, window, menu, button, row and text region is cells of the jgs-extended face (jgs-vector with the phonemic script's letters, plan 71) in the Landroid theme, rendered by the system's HTML renderer (`renderDOM`; the Canvas renderer is deprecated). The default size is scale 1.25, labelled 100% in Settings; the other steps are 80%, 120% and 140%. Icons are Material Symbols Sharp drawn as cell blocks (`g.icon`), never swapped for jgs glyphs. Buttons and rows keep 44 px targets with the cells drawn inside them. Outside the system: the modal scrim (a flat CSS box), the Google and Apple sign-in buttons and the gate's brand images, the camera control and the touch stick (SVG with one-font-pixel strokes). No IBM Plex in the client once plan 68 lands.
- The away log and other console blocks follow Landroid's catalog format: uppercase `KEY:` lines, lavender on eigengrau, flicker on load, disabled under reduced motion.

## The renderer draws every block figure

The script at the end of `index.html` draws FIG. 01 (the hero station), FIG. 03 (the open ship), FIG. 04 (the bodies) and FIG. 05 (the top pieces). It is one `Iso()` function per canvas.

FIG. 06 and FIG. 07 in section 10 are inline SVG copied from `plans/img/` (`layers.svg`, `thrusters.svg`), which `plans/img/build.mjs` generates with the same projection and palette. Change the script, rerun it, and paste the SVG back into the page without its baked caption; the page's own `.cap` carries the caption.

- Projection is 2:1 dimetric: screen position is `(x − y, (x + y) / 2 − z)` scaled by tile width and height.
- Occlusion is painter's order. Every block is queued with a sort key of `x + y + z` and drawn back to front. Within a block, back faces are culled and the rest are drawn far to near, each filled with a background shade picked by its normal and then stroked, so nearer faces hide farther lines.
- Every piece is a height field over its cell, closed by walls up to wherever the surface meets each side. `topSurface(kind, dir, profile)` builds it: kind is `box`, `slope`, `corner` (outer) or `inner` (inverted corner); `dir` names the low side or sides (`E`, `SE`); profile is `straight`, `convex` or `concave`. Corners sweep the profile round a vertex, so a convex corner is a sphere octant and a straight one a quarter cone. Matching pieces meet without a seam.
- Edges are stroked where faces crease by more than 25° or where a front face meets a back face. Curves are sampled at equal angles in 8 steps and get faint contour hairlines every second step.
- `cube`, `box`, `slope`, `corner` and `inner` take an optional frame flag that draws dashed outlines with no fill, for frames and lifted roofs. `slope`, `corner` and `inner` take the profile last. `roof()` caps a footprint with edge slopes and corner pieces of one profile.
- `ship(x, y, z, scale, open)` builds the three-layer ship: foundation, interior rooms with back walls, roof. `open` lifts the roof by 2.4 cells and draws it as frames. Scale 0.5 is small grid against the station.
- `body(x, y, z, side, color, ring, phi)` draws a planet, moon or star as one cube standing on its point: the body diagonal vertical, bottom vertex on the ground plane at (x, y), side in cells, faces culled and sorted against `VIEW` and projected with the same `P()` as the blocks. `phi` (default 45°) turns it about the axis; at 45° two upper faces and one lower face show and the bottom vertex sits centred. The cube is the simplest of the seed's solids (decision 15) and the one the page draws. The optional ring is the midline cross-section scaled out, a hexagon round the cube, at the body's centre height, its back edges drawn behind the body. Bodies are never built from cells, and never share a figure with a grid at one scale: FIG. 01 and FIG. 03 have no bodies; FIG. 04 has only bodies. Orbits are faded circles (`C.ORBIT`, cyan at half alpha) sampled through `path()`.
- The hero's block count in the caption is computed by the script, not typed.

The design rules the renderer must keep: every piece occupies a whole cube cell; ships and bases are three layers of full cells; bodies are single solids standing on a vertex, drawn here as the cube; orbits are circles and a ring follows its body's midline.

## Checking a change

There is no build. After editing, extract the `<script>` block and run `node --check` on it and open the local file to look at FIG. 01, FIG. 03, FIG. 04 and FIG. 05. After the merge, poll https://arfct.github.io/exo-space/ until the change appears, then look again.
