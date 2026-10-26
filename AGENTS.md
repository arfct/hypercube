# Editing the exo*space page

Rules for an agent changing `index.html`, which is the live page. Each rule comes from a correction the group made on 2026-10-25; [docs/decisions.md](docs/decisions.md) has the record.

## The page states the current proposal and nothing else

No references to earlier drafts, version numbers, chat messages, or who said what. History lives in `docs/decisions.md`. The page was stripped of all of it at the group's request, twice.

## Prose is condensed

The last full rewrite cut the page from 4,981 words to 2,785, at the group's request. A card is two to four sentences. A change that adds a system removes words elsewhere. The page's own rule applies to the design as well: anything added later pays by removing or simplifying something else.

## Merging to main publishes

GitHub Pages serves `index.html` at https://arfct.github.io/exo-space/, deployed by `.github/workflows/pages.yml` on every push to `main`. The site is public and marked noindex. The workflow publishes `index.html` alone; keep anything quoting private documents out of it. Work goes on a branch and a PR; merging it publishes, so merge only when the change is meant to be seen. Check a draft locally first: `index.html` is a standalone document and opens directly in a browser.

The earlier Claude artifact (https://claude.ai/artifact/WGNSyraMCFXpMJ87DuNCBX) is frozen at version 12. Don't publish to it.

## Visual system

- Single dark theme by choice, in Landroid's palette: eigengrau `#16161D`, two fill shades `#1C1C26` and `#232330`, line colors lavender `#B7B7FF`, cyan `#6FE3E0`, peach `#FFC79A`, pink `#FFB7D5`, and chartreuse `#C6FF00` for flags and stars. All colors are tokens in `:root`.
- Type is IBM Plex Mono for headings, labels and telemetry, IBM Plex Sans for body.
- The away log and other console blocks follow Landroid's catalog format: uppercase `KEY:` lines, lavender on eigengrau, flicker on load, disabled under reduced motion.

## The renderer draws every block figure

The script at the end of `index.html` draws FIG. 01 (the hero station) and FIG. 03 (the open ship). It is one `Iso()` function per canvas.

- Projection is 2:1 dimetric: screen position is `(x − y, (x + y) / 2 − z)` scaled by tile width and height.
- Occlusion is painter's order. Every block is queued with a sort key of `x + y + z` and drawn back to front, each face filled with a background shade and then stroked, so nearer faces hide farther lines.
- `cube`, `box` and `slope` take an optional frame flag that draws dashed outlines with no fill, for frames and lifted roofs.
- `ship(x, y, z, scale, open)` builds the three-layer ship: foundation, interior rooms with back walls, roof. `open` lifts the roof by 2.4 cells and draws it as frames. Scale 0.5 is small grid against the station.
- `planetCube(x, y, side)` builds a planet from cells with convex-mitered top edges. `star()` is one chartreuse cube.
- The hero's block count in the caption is computed by the script, not typed.

The design rules the renderer must keep: every piece occupies a whole cube cell; ships and bases are three layers of full cells; planets and stars are cubes; orbits are circles on the ground plane, which the projection turns into ellipses.

## Checking a change

There is no build. After editing, extract the `<script>` block and run `node --check` on it and open the local file to look at FIG. 01 and FIG. 03. After the merge, poll https://arfct.github.io/exo-space/ until the change appears, then look again.
