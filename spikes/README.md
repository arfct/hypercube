# Spikes

Throwaways that end in a measurement or a decision record; plan 01 defines them. Each folder has a README with the question, what was built, how to run it, the result with the time it was taken, the answer, and what is not verified. Code here is kept as evidence and not promoted to the game without a rewrite.

| Id | Question | Status | Folder |
|---|---|---|---|
| S1 | Does the sim port to TypeScript without changing its output? | measured, on its own branch (PR #6) | `s1/` |
| S2 | What does one world cost, and does fast-forward work? | measured | [s2/](s2/README.md) |
| S3 | Which answer to the two clocks is playable? | written | [s3/](s3/README.md) |
| S4 | Does the line renderer hold 60 fps on a phone? | partial | [s4/](s4/README.md) |
| S5 | What is a sector on disk? | written | [s5/](s5/README.md) |
| S6 | Does one bundle ship to all five targets? | written | [s6/](s6/README.md) |
| S7 | Who is who on a group server? | written | [s7/](s7/README.md) |
| S8 | How much latency can piloting hide? | written | [s8/](s8/README.md) |

Status words: measured (the exit test has numbers), partial (some of the exit test has numbers), written (a plan with exact exit test and a stub, nothing measured).

Each spike that installs packages does so inside its own folder (`spikes/<id>/package.json`); `node_modules` and `.wrangler` are ignored at the repo root.
