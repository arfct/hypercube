# CLAUDE.md

This repo follows the Artifact Primer: https://github.com/arfct/ops/tree/main/primer

- Standards (style, commits, branches): https://github.com/arfct/ops/blob/main/primer/standards.md
- Work tracking: GitHub Issues in this repo — https://github.com/arfct/ops/blob/main/primer/issues.md
- Bugs: https://github.com/arfct/ops/blob/main/primer/bugs.md · Deployment: https://github.com/arfct/ops/blob/main/primer/deployment.md
- Agent conventions and boundaries: https://github.com/arfct/ops/blob/main/primer/agents.md

## This repo

exo*space is a multiplayer building game: the design page (`index.html`), the plans in `plans/`, and the game in `game/`. Rules for editing the page and the client's visual system are in [AGENTS.md](AGENTS.md). Merging to `main` publishes the page, the demos and `plans/*.md` to a public GitHub Pages site, so plans carry nothing private.

## Priorities

Priorities here follow the playtest cycle instead of the Primer's defaults. The `P0`–`P3` label descriptions match this list.

- `P0`: before the next playtest or server bounce.
- `P1`: next. It blocks play, or the session's next steps name it.
- `P2`: soon. Friction, legibility, open decisions.
- `P3`: later. Polish and long-range systems.
