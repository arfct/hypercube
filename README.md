# Hypercube

A proposal for a drop-in co-op space game: a persistent 2D universe on a server the group runs, ships and bases built from mitered cubes, orders at the map and piloting when you zoom in. The engine is Landroid, the Android 14/15 easter egg.

The proposal is a single web page. GitHub Pages serves it from `main` of this repository.

| What | Where |
|---|---|
| Live page | https://arfct.github.io/hypercube/ (public URL, marked noindex) |
| Page source | [index.html](index.html) |
| How the design got here, decision by decision | [docs/decisions.md](docs/decisions.md) |
| What the design draws on, and whose it is | [docs/sources.md](docs/sources.md) |
| Block primitives (full, straight, convex, concave), drawn in FIG. 05 at https://arfct.github.io/hypercube/#pieces | From *Tea in Space: Block Builder*; see [docs/sources.md](docs/sources.md) |
| Rules for agents editing the page | [AGENTS.md](AGENTS.md) |
| Plans: foundations, world and play, building, economy, conflict, gaps; diagrams in `plans/img/` | [plans/00-index.md](plans/00-index.md), rendered at https://arfct.github.io/hypercube/plans/00-index.html |
| Lore: the setting, first pass (a proposal) | [lore/README.md](lore/README.md); the frame and the work in [plans/11-lore.md](plans/11-lore.md) |
| Playable demos | [demos/](demos/README.md); the resource chain at https://arfct.github.io/hypercube/demos/resources.html |

## Publishing is merging to main

`.github/workflows/pages.yml` syntax-checks the page script and publishes `index.html`, `demos/*.html` and the plans rendered to HTML (`scripts/build-plans.mjs`) on every push to `main`, so a merged PR is a publish. `docs/` and `sources/` are not served. `index.html` is a standalone document and renders the same opened locally.

The page started as a Claude artifact. That copy stopped at version 12 and is no longer updated.

The page has one embedded image, the sector map in FIG. 02, as a WebP data URI. Every other figure is drawn at load time by the canvas script at the bottom of the file.

## Contents

- `index.html`: the page, as served by GitHub Pages.
- `docs/decisions.md`: the design decisions in the order they were made, who made each, and what would reopen it.
- `docs/sources.md`: the documents and games the design draws on, with credit.
- `sources/bolo-reference.md`: the driving and builder numbers from Bolo.

## License

MIT; see [LICENSE](LICENSE). [NOTICE](NOTICE) lists the parts under other licenses.
