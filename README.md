# exo*space

A proposal for a drop-in co-op space game: a persistent 2D universe on a server the group runs, ships and bases built from mitered cubes, orders at the map and piloting when you zoom in. The engine is Landroid, the Android 14/15 easter egg.

The proposal is a single web page. Its source is in this repository and its live copy is a Claude artifact.

| What | Where |
|---|---|
| Live page | https://claude.ai/artifact/WGNSyraMCFXpMJ87DuNCBX (shared with anyone who has the link) |
| Page source | [index.html](index.html) |
| How the design got here, decision by decision | [docs/decisions.md](docs/decisions.md) |
| Source documents and what each contributed | [docs/sources.md](docs/sources.md) |
| Rules for agents editing the page | [AGENTS.md](AGENTS.md) |

## The page source is an artifact fragment, not a standalone document

`index.html` has no `<!doctype>`, `<html>`, `<head>` or `<body>`. The artifact publish step wraps it in a skeleton with a charset and viewport meta. Opened directly in a browser it renders in quirks mode, so check layout on the live page, not on the local file.

The page has one embedded image, the sector map in FIG. 02, as a WebP data URI. Every other figure is drawn at load time by the canvas script at the bottom of the file.

## Contents

- `index.html`: the page, as published in version 12 of the artifact on 2026-10-25.
- `docs/decisions.md`: the design decisions in the order they were made, who made each, and what would reopen it.
- `docs/sources.md`: Dan Sandler's four documents, the Block Builder doc, the notebook sketch, and the outside games the design borrows from.
- `sources/notebook-sketch.webp`: a photographed notebook page on ships, extractors, refiners and reactors. Transcribed in `docs/sources.md`.
- `sources/exo-space-research.md`: the research companion written for the first draft. Its notes on Dan's documents and on the Landroid code still hold. Its design sections describe the daily-turn draft, which was retired.
