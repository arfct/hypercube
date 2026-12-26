# Hypercube

A proposal for a drop-in co-op space game: a persistent 2D universe on a server the group runs, ships and bases built from mitered cubes, orders at the map and piloting when you zoom in. The engine is Landroid, the Android 14/15 easter egg.

The proposal is a single web page. GitHub Pages serves it from `main` of this repository.

| What | Where |
|---|---|
| Live page | https://arfct.github.io/hypercube/ (public URL, marked noindex) |
| Page source | [index.html](index.html) |
| How the design got here, decision by decision | [docs/decisions.md](docs/decisions.md) |
| Source documents and what each contributed | [docs/sources.md](docs/sources.md) |
| Block primitives (full, straight, convex, concave), drawn in FIG. 05 at https://arfct.github.io/hypercube/#pieces | [Tea in Space: Block Builder](https://docs.google.com/document/d/14Ca5wjXMt2FyBUo9cQOt3fjwZh6N6KkquL6_vwRd0qk/edit) (Google Doc, unchanged by this repo) |
| Rules for agents editing the page | [AGENTS.md](AGENTS.md) |
| Plans: foundations, world and play, building, economy, conflict, gaps; diagrams in `plans/img/` | [plans/00-index.md](plans/00-index.md), rendered at https://arfct.github.io/hypercube/plans/00-index.html |
| Lore: the setting, first pass (a proposal) | [lore/README.md](lore/README.md); the frame and the work in [plans/11-lore.md](plans/11-lore.md) |
| Playable demos | [demos/](demos/README.md); the resource chain at https://arfct.github.io/hypercube/demos/resources.html |

## Publishing is merging to main

`.github/workflows/pages.yml` syntax-checks the page script and publishes `index.html`, `demos/*.html` and the plans rendered to HTML (`scripts/build-plans.mjs`) on every push to `main`, so a merged PR is a publish. `docs/` and `sources/` are not served: they quote private documents. `index.html` is a standalone document and renders the same opened locally.

The page started as a Claude artifact, https://claude.ai/artifact/WGNSyraMCFXpMJ87DuNCBX. That copy stopped at version 12 and is no longer updated.

The page has one embedded image, the sector map in FIG. 02, as a WebP data URI. Every other figure is drawn at load time by the canvas script at the bottom of the file.

## Contents

- `index.html`: the page, as served by GitHub Pages.
- `docs/decisions.md`: the design decisions in the order they were made, who made each, and what would reopen it.
- `docs/sources.md`: Dan Sandler's four documents, the Block Builder doc, the notebook sketch, and the outside games the design borrows from.
- `sources/notebook-sketch.webp`: a photographed notebook page on ships, extractors, refiners and reactors. Transcribed in `docs/sources.md`.
- `sources/hypercube-research.md`: the research companion written for the first draft. Its notes on Dan's documents and on the Landroid code still hold. Its design sections describe the daily-turn draft, which was retired.
