# Evaluation fixes: six workstreams and the decisions they wait on

Written 2026-11-10, from an evaluation of the game at commit 337acde in four areas: the sim and economy, the client, the server, and code health. The four reports are held outside the repo; a builder's brief carries the one for its workstream. This plan merges their findings, says which were checked against the code, groups the work into six branches that can be built at the same time, and lists the product decisions that are not built until they are taken. It changes no rule of the game except where a finding is a defect.

Security findings are stated here as the rule the fix enforces. How each was found, and what was measured, stays in the reports.

## Settled

1. **Findings are merged across reports.** The same finding reported by more than one area is one row below. Ids are the report's own: `SIM-n`, `CLI-n`, `SRV-n` (the server report's F numbers) and `HEALTH-n`.
2. **The top findings were re-read in the code at 337acde.** Each row marked "checked" names the line that shows it. Three findings were corrected and seven dropped; the last section says which and why.
3. **Six workstreams, one branch each,** cut from `origin/main`. Files are divided so that two streams edit the same file only where the table under "Order and overlap" says so.
4. **No workstream edits `game/README.md`, `plans/00-index.md` or this plan.** Each writes what it built and what it did not verify in its PR body; workstream F folds those into the README and into a Built section here after the others merge.
5. **No workstream raises `RESET_EPOCH`, changes a balance number, removes content or changes the console's cheats,** except the numbers named under workstream D that close a defect. Those are the decisions at the end.
6. **A new test is a file, not a line in `package.json`.** Workstream A's runner finds tests by name (Proposed 1), so streams B to E add scripts without touching a shared file.

Settled by the owner on 2026-11-10, answering "Decisions for the owner" below (the numbers in brackets are that table's rows):

7. **The console's cheats stay on in production while the game is in development, and every use is told to the other players in the world** [1]. Built in B: a toast on every other player's screen and a line in the world's log, in the same words, for a player's cheat and for an agent's.
8. **A docked ship's Kit may draw on the base's stock** [2]. Kept, tested, and said in the inventory sheet. **A lab makes nothing until a recipe is set on it,** chosen by tapping the machine in build mode. Built in D; amends plan 46.
9. **Content with no use is marked "not in the game yet" or given a use, item by item** [3]. Methane and Culture are marked (`notYet`); the nine blocks the climb never buys are kept, since each does what its row says. The standalone builder is not decided.
10. **The climb's floor stays at 1.5 hours, and no balance number is retuned** [5].
11. **No backups for now** [6]. Worlds migrate in place; `RESET_EPOCH` was not raised.
12. **A newcomer joins the world's default crew, for now** [7].
13. **Touch drives by a one-finger drag from anywhere** [8], which amends plan 38. Built in E; orders by double-tap stay.

Still open: the length of stage 5 [4]. Nothing changes until it is taken.

## The merged findings

Priority is the highest any report gave. "Checked" means re-read in the code for this plan; "report" means taken from the report as measured there.

| Finding | Ids | Priority | Evidence | Goes to |
|---|---|---|---|---|
| The deploy is gated on 11 of the 40 scripts `npm test` runs (41 steps; the climb runs twice), and on none of `check-stages`, `check-research`, `build-faces --check` | SIM-4, SRV-4, HEALTH-1 | P1 | checked: `.github/workflows/pages.yml:55`, `:73`; `game/package.json` `test` | A |
| `npm test` runs the built copy of the sim and does not build it | HEALTH-8 | P2 | checked: `game/package.json` `test` starts at `sim-run.mjs` | A |
| The suite is one `&&` chain: the first failure hides the rest, steps run one at a time, and CI keeps a second list by hand | HEALTH-9 | P2 | checked: same line | A |
| The sim drift check misses a new or deleted file | HEALTH-15 | P2 | checked: `pages.yml:51` uses `git diff --exit-code` | A |
| The deploy job installs with scripts enabled while the deploy credential is in the job's environment; actions are pinned by tag | SRV-13 | P2 | checked: `pages.yml:83-91` | A |
| No Node version is pinned | HEALTH-21 | P3 | checked: no `engines`, no `.nvmrc` | A |
| A world's stored state is one value that grows with every face a crew has been on, and a failed save has no handler | SRV-1, SIM-5 | P0 | checked: `game/server/index.ts:214` (`void this.save()`), `:270-274`; `game/sim/fog.ts:3` | B (failure path), C (layout) |
| Sessions, the tick loop and world names | SRV-2 | P1 | checked: `game/server/index.ts:78-79`, `:89`, `:93`, `:281`, `:289` | B |
| Message size, rate and repeats on the socket | SRV-5 | P1 | checked: `game/server/index.ts:86-112` | B |
| Client-shaped values throw inside the message handler | SRV-6 | P1 | checked: `game/server/index.ts:91` | B |
| A signed-out session and its open socket | SRV-9 | P2 | report | B |
| Limits on the routes that take requests without a ship; cleanup of expired records | SRV-10, SRV-11 | P2 | report | B |
| Security headers on the game's pages; an Origin check on the socket and account routes | SRV-12, SRV-16 | P2, P3 | report | B |
| The world clock steps once per timer callback with no catch-up | SRV-15 | P2 | checked: `game/server/index.ts:195`, `:205-206` | B |
| Observability is log lines only: no tick time, stored size, save failure, socket count | SRV-14 | P2 | checked: `game/server/index.ts:60`, `:70`, `:202`, `:221` | B |
| A handle may collide with another player's agent ship name | SRV-17 | P3 | report | B |
| A migration creates a table no code reads | SRV-18 | P3 | checked: no `agent_token` in `game/server` or `game/sim` | B |
| Nothing automated starts the Worker; `game/server` is loaded by no test | HEALTH-3, SRV-4 | P2 | report | B |
| Comments in the server out of step: epochs 5 to 7 undescribed, "one payload" | SIM-12, SRV (plan section) | P3 | checked: `game/server/index.ts:37-42`, `:258` | B |
| The upgrade chain has no stored-state test; a state newer than the code is stamped as current | SRV-8, SIM-12 | P2 | checked: `game/sim/world.ts:1188` | C |
| A base's trade table can be cycled for a net gain once standing is high | SIM-1 | P1 | checked: `game/sim/npc.ts:38`, `:40`; `game/sim/trade.ts:16`, `:33`, `:54`, `:69` | D |
| An Alembic left running makes every composite it can, up to 10 of each, from metals the current stage needs | SIM-2 | P1 | checked: `game/sim/economy.ts:87-92`; `game/sim/catalog.ts:161`; the climb's workaround at `game/scripts/progression-path.mjs:478-483` | D |
| A base above Mk.1 burns the crew's Coal and Carbon while nobody plays, a docked ship's reserve included | SIM-3 | P1 | checked: `game/sim/economy.ts:141`, `:186`; `game/sim/world.ts:2016` | D |
| Fast-forward ignores plan 61's mass for an away scoop | SIM-17 | P3 | report (`game/sim/world.ts:2666-2667`) | D |
| Determinism has one assertion | SIM-16 | P3 | report | D |
| The climb is measured for three players only; the harness stalls with one or two | SIM-6 | P2 | checked: `game/scripts/progression-path.mjs:275` | D (measure), Decision 5 |
| Dead code in the sim | SIM-18 | P3 | checked: `game/sim/economy.ts:120` | D |
| A stale goal line | SIM-15 | P3 | report (`game/sim/goals.ts:49`) | D |
| The Kit's needs are symbols with no names; raw and refined share a symbol | CLI-12 | P2 | report | D (it owns `inventory.js`) |
| The planet arrival sound throws on every surface arrival and the error is swallowed | CLI-1 | P1 | checked: `game/client/main.js:167` calls `soundOnState` before `:172` assigns `state.sector`; `:326` reads it | E |
| On a phone the how-to is taller than the screen and cannot be scrolled | CLI-2 | P1 | checked: `game/client/index.html:103` | E |
| The how-to names keyboard keys to a touch player | CLI-3 | P1 | report | E (wording), Decision 8 (a stick) |
| The Zoom menu's orbit row looks available and refuses | CLI-5 | P2 | report; the reason string is `SIGHT_REFUSAL`, `game/sim/research.ts:127` | E |
| The build window ignores the text-size setting and has text under 10 px | CLI-6 | P2 | checked: 0 uses of `--font-scale` in `game/client/buildwin.css`, 11 in `index.html` | E |
| Phone telemetry is cut off | CLI-7 | P2 | report | E |
| Touch targets under 40 px | CLI-8 | P2 | report | E |
| No live regions; the canvas has no name | CLI-9 | P2 | checked: no `aria-live` in `index.html` or `main.js` | E |
| An unpaid frame gives no toast | CLI-11 | P2 | report | E |
| Cancelling orders with the stick leaves the old toast | CLI-13 | P3 | report | E |
| A wrong refusal text: `IN THE LANE` for a ship that is not in a lane | CLI-14 (corrected) | P3 | checked: `game/client/view-state.js:179`, `:193` | E |
| The landscape More menu starts above the screen | CLI-15 | P3 | report | E |
| The tilt key gives no feedback where it has no effect | CLI-16 (corrected), HEALTH-7 | P3 | checked: `game/client/main.js:3032`, `:1054` | E |
| `__dbg("galaxy")` throws | HEALTH-6 | P2 | checked: `galaxyZoom` appears only at `game/client/main.js:3449` | E |
| Frame time has no readout | CLI-4 | P1 as a gap | report: `__dbg('perf')` returns null | E |
| The browser client has no test in `npm test`; the browser drivers predate three UI rewrites | HEALTH-4 | P2 | report | E |
| `game/README.md` disagrees with the code in ten checked places | HEALTH-2, SIM-14, CLI-10, SRV (plan section) | P1 | checked: `game/README.md:25`, `:33`, `:194` | F |
| Six index rows disagree with their own plan | HEALTH-12 (corrected) | P2 | checked: plans 45, 50 and 36 against `plans/00-index.md:62`, `:67`, `:48` | F |
| Plans name scripts that do not exist; plan 36's exit test uses retired names; plan 90's privacy row predates accounts | HEALTH-12, SIM-15 | P3 | checked: `plans/17-drones-and-standing-orders.md:165`, `plans/40-threat.md:177`, `plans/49-npc-bases.md:135`, `plans/90-gaps.md:25` | F |
| Open items in plans 55 to 63 never closed | HEALTH-13 | P2 | report | F |
| Of 17 open issues, three can close and seven need their body cut | HEALTH-14 | P2 | checked: the comments on #188 and #200 | F |

## Proposed

1. **Tests are found by name.** `game/scripts/run-tests.mjs` runs every `scripts/check-*.mjs` and `scripts/*-path.mjs`, in parallel, prints a table of name, result and seconds, and exits non-zero if any failed. One small file, `scripts/tests.config.mjs`, holds only the exceptions: arguments (`sim-run.mjs ci`, the climb's seeds), the `slow` tier (the two climbs) and the scripts excluded because they drive a browser by hand. A script named `*-live.mjs` needs a running Worker and is the `live` tier. `npm test` is the fast and slow tiers; `npm run test:live` starts `wrangler dev` on a spare port and runs the live tier.
2. **CI calls the same commands a person does.** `game-check` runs `npm run check` and the fast tier; a `climb` job runs the slow tier beside it; a `live` job runs `npm run test:live`. `deploy-worker` needs all three and `check`.
3. **Stored state is split by surface.** The world value holds everything except `surfaces`; each surface is its own key, written only when it changed since the last save. The split and the join are pure functions in the sim so a Node test can run them. The wire format and the state version do not change. On load, a world stored as one value is split and written once; nothing is wiped.
4. **A lab makes a composite only when something wants it.** A recipe runs when the composite is a fuel a thruster in reach burns, when a placed frame in reach needs it, or when the player has switched that recipe on for that machine. The reserve of 10 stays as the cap. Pause stays as it is.
5. **A Generator never burns a docked ship's fuel reserve, and a base Core with nothing to run draws nothing while no crew ship is online.** The reserve is the one trade and unload already keep (`reserveOf`).
6. **A discount never makes a pair of rows at one base profitable.** For every pair of rows that turn A into B and B into A, the product of the two rates stays under 1 at every standing from 0 to 10. The check runs over every generated base table.

## Workstreams

### A. `eval-ci-runner`: the test runner and the deploy gate

Covers: SIM-4, SRV-4 (first half), HEALTH-1, HEALTH-8, HEALTH-9, HEALTH-15, HEALTH-21, SRV-13.

Files: `.github/workflows/pages.yml`, `game/package.json`, `game/scripts/run-tests.mjs` (new), `game/scripts/tests.config.mjs` (new), `game/scripts/lib/check.mjs` (new, the shared `check` helper; existing scripts are not rewritten to use it here), `.nvmrc` (new).

The fix:

- Proposed 1 and 2. `pretest` runs `npm run build:sim`.
- The drift check becomes: rebuild, then fail if `git status --porcelain -- client/sim` prints anything, and fail if a `client/sim/*.js` has no `sim/*.ts`.
- The deploy job installs with `--ignore-scripts`, carries the deploy credential only on the steps that call wrangler, and every action is pinned by commit. Whether `wrangler deploy` works after an install without scripts is unverified; `game-check` proves it with `wrangler deploy --dry-run` before the rule is relied on.
- `engines.node` in `game/package.json` and `.nvmrc`, both the version CI uses.

Tests that prove it:

- `node scripts/run-tests.mjs --self-test`: given one passing and one failing fixture script it reports both, in a table, and exits 1.
- On the PR, the `game-check`, `climb` and `live` jobs all appear and pass; the `live` job passes with no live scripts until B and E add theirs.
- The count the runner prints equals the count of matching files less the exclusions in the config.

Depends on: nothing. Merges first.

### B. `eval-server-hardening`: who may hold a world open, what a message may be, and what a failed save does

Covers: SRV-2, SRV-5, SRV-6, SRV-9, SRV-10, SRV-11, SRV-12, SRV-14, SRV-15, SRV-16, SRV-17, SRV-18, the failure path of SRV-1 and SIM-5, HEALTH-3, the server comments of SIM-12.

Files: `game/server/index.ts`, `game/server/store.ts` (new), `game/server/account.ts`, `game/server/oauth.ts`, `game/server/mcp.ts`, `game/server/agent-world.ts`, `game/sim/inbound.ts` (new) and its export line in `game/sim/index.ts`, `game/migrations/0004_*.sql` (new), `game/scripts/server-live.mjs` (new), `game/scripts/inbound-path.mjs` (new).

The rules the fix enforces:

1. A world starts, ticks and sends state only for a connection with a verified session and a ship, or for an agent's lease. A connection without one gets what the sign-in gate needs to draw and nothing more, and never counts as input.
2. A world's name is checked by the same rule on every route that reaches a world.
3. Every inbound message is checked for size before it is parsed and for the type of each field before the sim sees it. The check is one pure function per message type in `sim/inbound.ts`, used by the socket and by the agent tools. A message that fails is answered `BAD MESSAGE` and changes nothing. The handler never throws on input.
4. Every connection has a message budget; `hello` is accepted once per connection. Every world has a connection cap.
5. Every route that sends mail, creates a record without a session, or accepts a body has a rate limit and a size limit kept in shared storage, not in one isolate's memory. An agent's budget is per account, not per world.
6. Expired codes, tokens and unused registrations are deleted on a schedule. A replayed refresh token revokes the grant it belonged to.
7. A session that ends closes its sockets.
8. The socket upgrade and the account routes accept only the game's own Origin. The game's pages carry a content security policy, `x-content-type-options`, `referrer-policy` and a frame rule.
9. A handle may not take the form of an agent ship's name.
10. A failed save is caught, logged with the size of what it tried to write, retried on the next interval, and told to the connected players as a log line. The save moves into `server/store.ts` behind two functions, `loadWorld` and `saveWorld`, so workstream C changes the layout in one file.
11. The tick steps by the wall-clock time that has passed, capped at a few steps per callback.
12. One structured log line a minute per ticking world: stored bytes, connections, slowest tick, messages handled, saves failed.
13. The unused table is dropped by a migration. The comments beside `RESET_EPOCH` describe every epoch to the current one, and the broadcast's comment matches what it does.

Tests that prove it:

- `scripts/inbound-path.mjs` (fast tier): a seeded run of random messages of every shape through the boundary check and `act()`; nothing throws, no value in the state is non-finite, no other player's ship or closed base changes.
- `scripts/server-live.mjs` (live tier): starts the Worker locally with the dev code log, signs two accounts in over HTTP and asserts each rule above from the outside: a connection without a session starts no tick and receives no state stream; a bad world name is refused on the socket route; an oversized or malformed message is refused and the next valid one works; a budget is enforced and recovers; a signed-out session's socket closes; the Origin rule; the headers; the handle rule; the OAuth flow (register, authorize, token, refresh rotation, a wrong verifier refused, a replay revoking the grant); `/mcp` refusing without a token; and, with `CONSOLE_CHEATS=off`, each cheat refused on the socket and through the agent tool.
- A save that the store refuses (a test double that rejects) produces the log line and the player's line, and the next save succeeds.

Depends on: A for the `live` job (B can be built before A merges; its live script runs in CI once A is in). Not on C, D or E.

### C. `eval-world-storage`: state stored by surface, and a test of the upgrade chain

Covers: the layout half of SRV-1 and SIM-5, SRV-8 (the fixture test), SIM-12 (the newer-state guard).

Files: `game/server/store.ts`, `game/sim/storage.ts` (new) and its export line in `game/sim/index.ts`, `game/sim/migrate.ts` (new: `upgradeState` and its helpers moved out of `world.ts` with no change, as the first commit), `game/sim/world.ts` (only the lines the move removes and the guard), `game/scripts/fixtures/world-v23.json` and `world-v24.json` (new), `game/scripts/upgrade-path.mjs` (new), `game/scripts/store-path.mjs` (new).

The fix:

- Proposed 3. `splitState(state)` returns the world value and one value per surface key; `joinState` is its inverse. `saveWorld` writes the world value and the surfaces whose serialized form changed since the last save; `loadWorld` reads them back, and on finding a world stored as one value it splits it, writes the new keys and removes `surfaces` from the old one in one transaction.
- The platform's limit per stored value (2 MB for a SQLite-backed object, read from Cloudflare's limits page; the local runtime does not enforce it, so it is not reproduced here and is unverified in production) is a constant in the test, not in the server.
- `upgradeState` refuses a state whose `v` is above the code's and logs it; the world stays unloaded instead of being stamped and saved.
- Fog stays a bitset per crew per face. Whether to run-length encode it is left open (Open 1): the split alone bounds a value by one face's crews, not by faces seen.

Tests that prove it:

- `scripts/store-path.mjs` (fast tier): against an in-memory store that rejects any value over the limit, a world with every face of the home sector seen by one crew saves and loads back equal; a second save after one ship moves writes one surface key and the world value, not all of them; a world stored in the old layout loads, is rewritten in the new one, and loads again equal; the largest single value is printed and asserted under the limit.
- `scripts/upgrade-path.mjs` (fast tier): each fixture (a v23 world with a founded base built by the sim at the commit that set epoch 7, and a v24 world) loads through `upgradeState`, a three-day `fastForward`, 600 steps and a split and join, with no throw and no non-finite number; the v23 base keeps every piece's world position (plan 60, Settled 10); a state with `v` one above the code's is refused.
- The move to `sim/migrate.ts` leaves `npm test` unchanged and the built `client/sim` differing only by the new file and the removed lines.

Depends on: B (it creates `server/store.ts`). Shares `game/sim/world.ts` and the built `game/client/sim` with D; see the overlap table.

### D. `eval-sim-economy`: the trade loop, the unattended lab, away fuel

Covers: SIM-1, SIM-2, SIM-3, SIM-6 (the harness and the measurement), SIM-15 (the goal line), SIM-16, SIM-17, SIM-18, CLI-12.

Files: `game/sim/trade.ts`, `game/sim/npc.ts`, `game/sim/economy.ts`, `game/sim/inventory.ts`, `game/sim/catalog.ts` (the recipe defaults only), `game/sim/goals.ts`, `game/sim/world.ts` (the grid's fuel list, the away scoop, a `recipe` message), `game/client/inventory.js`, `game/scripts/check-trade.mjs`, `lab-path.mjs`, `away-path.mjs`, `determinism-path.mjs` (all new), `game/scripts/progression-path.mjs`, and the rebuilt `game/client/sim`.

The fix:

- **Trade** (Proposed 6): the standing discount cannot take a row's price below the point where a pair of rows at the same base returns more than it took. `check-trade.mjs` searches every base's table, on 20 world seeds and at each standing 0 to 10, for a cycle with a net gain and fails on one.
- **Labs** (Proposed 4): `planBatch` skips a recipe nothing wants. A piece keeps the recipes switched on for it; a `recipe` message sets one, validated like `pause`. The machine's row in the inventory sheet shows each recipe with its state (wanted by a frame, fuel, switched on, off) and a tap switches it. The same sheet names each tile of a machine's needs on hover and on tap, and marks raw against refined (CLI-12).
- **Away fuel** (Proposed 5): the grid's fuel list takes from a docked ship only what is over its reserve; a Core with no consumer wanting Power and no crew ship online draws nothing. A Core with a machine mid-batch draws as now.
- **Fast-forward** uses the same scoop rate and mass as live play for an away scoop.
- **The climb harness**: the bot unloads at the base when its cargo is nearly full instead of standing idle, and no longer pauses the labs (the fix above makes that unnecessary, and the climb then proves it). It is run with one and with two players and the times are written into plan 36 as measurements; no bound is set for them (Decision 5).
- The assignment at `economy.ts:120` that sets a value to itself goes; the goal line for the Flight engine Mk2 drops the Mk.2 base. `weldTierReason` stays: the client still calls it at three sites.

Tests that prove it:

- `check-trade.mjs` fails on `origin/main` and passes on the branch.
- `lab-path.mjs`: a Mk.2 base with one Alembic and a pool of stage 2 metals, left for 30 minutes with no frame placed, keeps its Lead, Aluminum, Copper and Carbon and holds only fuel composites; with a frame placed that needs Steel, Steel is made up to the need; with a recipe switched on, up to the reserve.
- `away-path.mjs`: a Mk.2, a Mk.3 and a Mk.5 base on Generators with a docked ship, fast-forwarded a day with nobody online, keep their Coal and Carbon and the ship keeps its reserve; the same base with a machine mid-batch finishes the batch and then stops drawing.
- `determinism-path.mjs`: a seeded run of two rovers founding, scooping and hauling is byte-identical run twice, and identical to a run whose state passes through `JSON.parse(JSON.stringify())` every tick.
- `npm run climb` on all six seeds inside the 1.5 to 3 hour bound, reported beside the same seeds on `origin/main`.

Depends on: nothing to start. Shares `game/sim/world.ts` and the built `game/client/sim` with C.

### E. `eval-client-fixes`: the sound order, the phone, the readouts

Covers: CLI-1, CLI-2, CLI-3 (wording), CLI-4 (the readout), CLI-5, CLI-6, CLI-7, CLI-8, CLI-9, CLI-11, CLI-13, CLI-14, CLI-15, CLI-16, HEALTH-4, HEALTH-6, the tilt branch of HEALTH-7.

Files: `game/client/main.js`, `game/client/index.html`, `game/client/buildwin.css`, `game/client/view-state.js`, the how-to's module, `game/scripts/client-live.mjs` (new), the hand-run browser drivers under `game/scripts` (repaired or deleted, and listed in `tests.config.mjs` only if A has merged; otherwise named in the PR body for A's exclusion list).

The fix:

- `state.sector` is assigned before `soundOnState` runs, and `soundOnState` reads the sector from the state it is given, not from the module's variable.
- The how-to sits in a box of `max-height: calc(100dvh - 20px)` that scrolls, with a close button, as the settings box does. On a coarse pointer it names the bar's buttons and the gestures (double-tap to move, double-tap and hold to queue, pinch to zoom) in place of keys.
- The Zoom menu's orbit row is greyed with `NEEDS A SENSOR` on it, as the galaxy and system rows are.
- Every size in `buildwin.css` goes through `--font-scale`, with a floor of 11 px.
- Under 480 px the two telemetry blocks stack, so the body's name and an ore's name are never cut.
- Every touch target is at least 44 px: the checklist's close and text row, the inventory's amount buttons.
- The toast and the log are `aria-live="polite"`; the canvas has `role="img"` and a label that names the view.
- Laying a frame the pool cannot pay for toasts the shortfall once, with where the material comes from. Taking the stick with orders queued toasts `ORDERS CANCELLED`.
- The zoom's fallback reason for a ship that is not warping is the real reason, not `IN THE LANE`.
- The More menu's height in landscape stays inside the screen.
- The tilt key toasts why when tilt has no effect; the comparison that can never be true at `main.js:1054` is corrected.
- `__dbg("galaxy")` returns the view's zoom. `__dbg("perf")` returns the frame time over the last 120 frames and the renderer's draw calls and triangles.
- `scripts/client-live.mjs`: one signed-in browser driver built on `coop-tabs.mjs`. The drivers that cannot pass since the hub, guests and the cockpit went are deleted; the ones still useful are repaired to sign in.

Tests that prove it:

- `client-live.mjs` (live tier), at 1280 x 800 and at 390 x 844 with touch: signs in, reaches a state message, drives from a pad onto the surface and asserts no console error (the sound order), opens each sheet and menu and reads `__dbg("viewRecord").violations` as empty, asserts the how-to's box is inside the viewport and scrolls, that no target on the phone is under 44 px, that the orbit row is greyed without a Sensor, that a build window label's computed size follows the text-size setting, and that `__dbg("galaxy")` and `__dbg("perf")` return objects.
- One screenshot per changed view at both sizes, looked at, in the PR.
- Not verified by this stream and said so in its PR: sound as heard, frame rate on a real phone, iOS Safari's safe areas.

Depends on: A for the `live` job, B for nothing. No file shared with B, C or D.

### F. `eval-docs-records`: the README, the index, the plans' open items, the issues

Covers: HEALTH-2 (the corrections, not the split), SIM-14, CLI-10, HEALTH-12, HEALTH-13, HEALTH-14, SIM-15 (plan 36), the README and plan mismatches the server report lists.

Files: `game/README.md`, `plans/00-index.md`, `plans/03-server-and-state.md`, `plans/17-drones-and-standing-orders.md`, `plans/36-tech-tree.md`, `plans/40-threat.md`, `plans/44-action-bar.md`, `plans/49-npc-bases.md`, `plans/53-agents.md`, `plans/55` to `plans/63` (Open sections only), `plans/90-gaps.md`, this plan (a Built section).

The fix:

- **README**, each against the code: no hub (every mention outside history), warp needs a Warp core and Quintessence, `CHECKLIST n/23`, the 34 blocks by their catalog names, research in place of weld-once, the climb's 1.5 to 3 hour bound, five Core tiers, the state's version, the production setup as done, `npm run check` and `npm test` as A leaves them, the standalone builder's link, the cockpit and Found, the "Verified on" blocks dated before the hub went (deleted). A Deploy line records the `CONSOLE_CHEATS` setting and where it is decided. The as-built notes from the PR bodies of A to E go in.
- **Index**: rows 20 (one perspective camera), 34 (no blueprint chains; plan 56), 44 (ten actions; plan 59 moved Found), 45 (no guests), 50 (five tiers, Mk.2 to Mk.5), 52 (23 steps) are corrected to what their plans say now, and plan 44's own line with them.
- **Plans**: 63's Open 1 moves to Settled (the queue count is in the telemetry); 36's exit test takes the current thruster names; 17, 40 and 49 name scripts that exist or say the script is not written; 03 and 53 get a dated line pointing at plan 45 and at where an agent's ship is set down; 90's privacy row reads from plan 45. Each remaining Open item in plans 55 to 62 is marked "not in v1" or gets an issue.
- **Issues**: the commands below, each run only after the builder has checked the claim in the code or on screen.

```sh
gh issue close 200 --comment "Done in #218 (plan 59): the bar and its overflow no longer depend on the zoom, so the ship status row is there at every tier. Checked in plan 64's evaluation."
gh issue close 188 --comment "Split into #207 (an unstuck button) and #208 (drop cargo on a surface for another ship to scoop). Nothing is left here that those two do not hold."
# After one screenshot of the figure beside the rover at the ship tier:
gh issue close 181 --comment "Fixed by #225 (figures are one block tall). Screenshot attached."
gh issue edit 190 --title "Tech tree: a pass by hand over the mineral list" --add-label user-action
gh issue comment 190 --body "Items 1 to 4 landed in #168. What is left is the pass over the mineral list, which needs a person."
gh issue edit 191 --title "Item icons by refinement tier"
gh issue comment 191 --body "The catalog (#168, #217) and cargo colours on the blocks (#229, plan 62) are done. What is left: icons by refinement tier (plan 58, Open 1). Plan 64 adds names on the machine tiles."
gh issue edit 192 --title "Compass, descent target, Home as a flight, crew on the map"
gh issue comment 192 --body "The path on the ground and Follow landed in #231 (plan 63); orders cross faces (plan 55). What is left is the title."
gh issue edit 183 --title "UI modes: the three-mode model, the action menu split, the M key, roll"
gh issue comment 183 --body "Zoom (#218), the selection tool (#217) and F10 are done. What is left is the title; pinch and trackpads are still untested."
gh issue edit 184 --title "Machine feedback: progress bar, inspect, recipe display, disassembly"
gh issue comment 184 --body "The rename moved to #203; the animation and tone landed in #229 (plan 62). Plan 64 adds a recipe row per machine in the inventory sheet. What is left is the title."
gh issue edit 187 --title "Thruster and wheel looks, Wheels as a requirement, the Cockpit tier"
gh issue comment 187 --body "Fuel and names are done (#168, #204); plan 61 makes Wheels carry load. What is left is the title."
gh issue edit 178 --title "Highlight the landing face on the body"
gh issue comment 178 --body "The rule is explained and mostly fixed in #216. What is left is the highlight."
gh issue comment 177 --body "Listed as Decision 2 in plans/64-evaluation-fixes.md, with the two options. Nothing changes until it is taken."
```

The list above is as planned. As built (2026-11-10), the commands were not run by the builder: the checked list, with issue 177 closed by Settled 8 and issue 184's comment naming the recipe picker, went to the owner to run.

Issues #189, #194, #202, #205, #207 and #208 stay as they are. F opens one `user-action` issue that links the decisions below, and one issue for the later phase.

Tests that prove it: `npm run check` (the catalog, stage and research tables still match); a grep of `game/README.md` for `the hub`, `cockpit`, `GOALS `, `Chemistry Lab` and `still owed` finds only history; every script a plan names exists or is marked unwritten; `gh issue list --state open` reads 16 (17, less the three closed, plus the two F opens).

Depends on: A to E merged. Runs last.

## Built

2026-11-10, on one branch, `eval-integration`: workstreams A to E were built on a branch each, merged in the order A, B with C, D, E with one merge commit each, and F was written on the merged tree. Numbers are from an M4 laptop.

**A, the runner and the deploy gate.** `scripts/run-tests.mjs` finds every `check-*.mjs` and `*-path.mjs`, runs them in parallel and reports every one; `scripts/tests.config.mjs` holds the exceptions; `npm test` builds the sim first. `scripts/sim-drift.mjs` catches a built sim file that differs, is new, is missing or has no source. CI has three jobs for the game, `game-check`, `climb` and `live`, calling the commands a person runs, and the Worker deploys only after all of them; the deploy credential is on the wrangler steps alone, the install runs no package scripts, and every action is pinned to a commit. `scripts/lib/worker.mjs` starts a local Worker for the live tier.

**B, the server's rules.** Every inbound message is checked for size and field types before the sim sees it. Only a signed-in player who has joined a ship holds a world open. Messages, connections, request bodies, sign-in mail, registrations and an agent's calls are limited, the shared counts in a D1 table. Sessions behind open sockets are read again, and a session that ends closes its sockets. The socket route passes only the game's own Origin; pages carry a content security policy. A daily cron and an admin route delete what has run out. The tick steps by wall-clock time. A refused save is caught, logged, told once and retried. Each cheat is told to the world (Settled 7). `scripts/server-live.mjs` asserts each rule from outside against a local Worker: 107 assertions.

**C, storage.** A world is a world value plus one value per surface, written only when changed, in one transaction; a world stored as one value is split in place on load. The migrations moved to `sim/migrate.ts`; two stored worlds (v23 and v24) go through the chain, a fast-forward, play and a save in `scripts/upgrade-path.mjs`; a stored state newer than the code is refused untouched. In the live test a world grown to 3.6 MB stored with its largest single value at 66 KB and came back after a restart with no save refused.

**D, the economy.** No cycle of trade rows at any base kind returns more than it takes (`scripts/check-trade.mjs`, in `npm run check`). Labs are opt-in per machine with a recipe picker (Settled 8). Generators leave a docked ship its fuel reserve; a base whose crew is all offline draws nothing for its Core while idle. The away scoop uses the ship's mass. `notYet` marks Methane and Culture (Settled 9). `scripts/determinism-path.mjs` proves a saved and reloaded world steps the same as one that ran on. The climb's bot sets its labs' recipes and clears a full hold.

**E, the client.** The first state on a surface no longer throws in the sound; the how-to scrolls, closes and names gestures on touch; the zoom menu gives each shut row's reason; touch targets are 44 px; the telemetry stacks under 480 px; the toast and log are announced to screen readers. Touch drives by a one-finger drag (Settled 13). The client stops, instead of retrying, on the server's final closes: signed out, too many tabs, a full world. `scripts/client-live.mjs` signs in a headless Chrome at 1280 x 800 and at 390 x 844 with touch events and checks these; `scripts/net-path.mjs` tests the closes. The 15 browser drivers that predated the sign-in gate are deleted.

**Found when the branches met.** The lab's `recipe` message (D) was not in the inbound boundary (B), so the server answered it `BAD MESSAGE`; it is in, and `scripts/inbound-path.mjs` now reads the message union and the client's sends and fails on a type the boundary lacks. The client's question after a socket that never opened (E) was answered 426 by the server (B) even when the world was full; a plain GET is now answered 503 by a full world, without loading it. The Computer's panel read RUNNING for a lab with no recipe set; it reads NO RECIPE SET. The live agent test named its world from the clock, so its terrain changed each run; the world is named. The runner refuses a config line that names no script.

**F, the records.** The game's README is corrected against the code and gains Tests, The server's rules and Storage; the index rows 20, 34, 44, 45, 50, 52 and 64; plans 03, 17, 36, 40, 44, 46, 48, 49, 53, 55 to 63 and 90 as section F lists.

Measured on the merged tree:

| What | Result |
|---|---|
| `npm run check`, `npm run check:drift`, `npm run test:self` | pass |
| `npm test` | 58 runs (56 fast, 2 slow), all pass, 107 s |
| `npm run test:live` | 3 runs (`server-live`, `client-live`, `mcp-path` live), all pass, 222 s |
| `scripts/inbound-path.mjs` | 60,000 fuzzed messages, none throws |
| `npm run climb`, three players | ci 1h58m03s, b 1h45m54s, d 2h19m07s, climb 1h59m05s, a 1h49m53s, c 1h44m22s: all within 1.5 to 3 h |

One and two players are in plan 36 (measurements, no bound).

Differs from the plan:

- One branch and one review, not six PRs to `main`; F was written on it rather than on a branch of its own.
- E deleted the old browser drivers rather than repairing any, and built touch driving, which Decision 8's "meanwhile" did not have.
- C added the guard against a newer state; B added the cheat broadcast; neither was in the workstream as written.
- The README is corrected, not split; the split stays in "Later".
- The issue commands in F were not run by the builder. They were checked against the code, updated for the decisions taken (issue 177 closes; one decision is left for the `user-action` issue), and handed to the owner as a list.

Not verified:

- The three CI jobs on GitHub: no PR was opened from the branch, so `game-check`, `climb` and `live` have run only as their commands on a laptop, and the `live` job's use of the runner's Chrome is untried.
- The deployed Worker: the D1 migration for the limits, the cron trigger, the limits across more than one isolate, and the split of a stored production world have run only locally.
- A real phone: touch is driven by touch events in headless Chrome at 390 x 844.
- The climb for one and two players on seeds climb, a and c.
- Frame rate: `__dbg("perf")` reads it; no headed run was made.

## Order and overlap

| Order | Stream | May start | Merges after |
|---|---|---|---|
| 1 | A | now | nothing |
| 2 | B, D, E | now, beside A | A, in any order |
| 3 | C | once B's `server/store.ts` is on its branch | B |
| 4 | F | once A to E are merged | all |

| File | Streams | How they stay apart |
|---|---|---|
| `game/sim/world.ts` | C, D | C's first commit moves the migrations to `sim/migrate.ts` and touches nothing else there; D edits the grid's fuel list, the away scoop and the message switch. Whichever merges second rebases. |
| `game/client/sim/*.js` (built) | B, C, D | Never resolved by hand: take `origin/main`'s copy and run `npm run build:sim`. |
| `game/sim/index.ts` | B, C | One export line each. |
| `game/server/store.ts` | B, C | B creates it with the old layout; C changes only it. |
| `game/scripts/tests.config.mjs` | A, E | E adds its exclusions after A merges, or names them for A. |
| `game/README.md`, `plans/*` | F only | Settled 4. |

## Decisions for the owner

As asked on 2026-11-10. Seven of the eight were taken the same day and are Settled 7 to 13; row 4 is open. The table is kept as it was put, so the options read as they did when the decisions were made.

| # | Decision | Options, and what differs | Meanwhile |
|---|---|---|---|
| 1 | The console's cheats in production. They are on in the deployed configuration by a recorded decision (#195; the README's Console section), and an agent that asks for no scope is granted the console with play. | (a) Stay on for everyone: any playtester can rescue a stuck ship, and any player can change a shared world. (b) Off in production, on locally: no rescue without a deploy. (c) A flag per world, set by its first crew: a private playtest world keeps them, the shared home world does not. (d) On for a list of accounts: rescue stays, without the rest. Separately: an agent's default grant stays `play console`, or becomes `play` with the console asked for by name. | Nothing changes. B's live test proves the `off` switch refuses every cheat on both paths, so any option is a configuration change. F records the setting in the README's Deploy section. |
| 2 | #177: a docked ship's Kit draws from the base's pool. | (a) Keep it and say so in the machine's status line: one pool while docked, as plan 32 has it. (b) Limit the Kit to the ship's cargo: what the playtest expected, and a second rule for one machine. | Unchanged. D's fuel rule (Proposed 5) concerns what a Generator burns, not what a machine refines. |
| 3 | Content with no use. The scripted climb never learns nine blocks (Battery, Ion thruster, Extractor, Drill, Heavy armor, Refinery, Heat Shield, Titanium armor, Large battery); Methane and Culture appear in no cost, recipe or fuel; Plastic has one use. The standalone builder is a second copy of the editor that nothing in the game links to. | (a) Give each a use (Methane as a second route to Propellant, the Drill and Extractor a place in stage 3): more to do, more to balance. (b) Remove them from the catalog and the picker: a smaller game that the climb fully covers. (c) Leave them as options and lower their prices. For the builder: delete it, or extract one editor both use. | Nothing is removed or repriced. The list is in this row; F's README says which blocks the climb does not use. |
| 4 | The length of stage 5. It is the longest stage on four of six seeds (27.6 to 38.8 minutes of a climb of 1h44m to 2h05m), and much of it is stage 1 ore for the Warp core. | (a) Keep: the last stage is the long one by design. (b) Lower the Warp core's Copper and Iron and move the cost to stage 4 and 5 materials. (c) Let the Extractor supply Copper, which also gives it a use (Decision 3). | Unchanged. D reports the six-seed table again after its fixes. |
| 5 | Balance numbers that are not defects: the mass floors (a five-Cargo ship sits at the 0.80 speed floor empty, so Wheels and cargo stop trading off early; `SPEED_FLOOR`, `WHEEL_LOAD_KG`), what jobs pay and where the board is, the pace of Data, and a time bound for one and for two players. | Per number: keep, or change and rerun the climb. For the bound: none, or one set from D's measurement. | D measures the solo and duo climbs and writes the times into plan 36. No number changes. |
| 6 | Resets and backups. Worlds have been wiped by raising `RESET_EPOCH` four times in three days; plan 03's daily snapshot is not built; the upgrade chain still carries steps for worlds no server can hold. | (a) Keep resets and no backup while the game is in playtest. (b) No reset without an export: an admin export route or a snapshot to object storage before each raise. (c) No more resets: every change migrates, and the epoch is frozen. With (a) or (b), also: delete the migration steps below the epoch's version at each raise, or keep them. | C migrates in place and does not raise the epoch; it moves the old steps without deleting them and adds the fixture test, which holds under any option. |
| 7 | A newcomer joins the world's default crew, so on a world whose crew has climbed they start with every block learned (plan 57 says "for now"). | (a) Keep one crew per world. (b) A newcomer founds a crew unless invited, and plan 57's Open items (who may make a crew, where its planet lies) get answers. | Unchanged. |
| 8 | Driving by hand on a phone. Touch has orders (double-tap) and no stick. | (a) Orders only, said plainly in the how-to. (b) A touch stick, which amends plan 38. | E takes (a)'s wording. No stick. |

## Later, sketched only

Not needed by a P0 or P1 fix, so not in a workstream. Each is one or more PRs with no behaviour change, guarded by E's live driver.

- **`main.js` in parts** (HEALTH-10): the debug handler to `client/debug.js`, loaded only locally or with `?dbg=1` (HEALTH-19); telemetry text as a pure function with a test; input; the scene per level; menus and sheets. For `world.ts` after C's move: orders and the autopilot, then the validators.
- **`checkJs` on the client** (HEALTH-5, HEALTH-7): a client `tsconfig.json`, strict off, taken to zero errors and added to `npm run check`.
- **The README split** (HEALTH-2): play, run, test and deploy in the README; as-built rules in each plan's Built section; the block list, checklist count and action list generated from the sim by a check script. A Status column in the index (HEALTH-12).
- **Broadcast deltas** (SRV-7): sectors, pieces and fog sent when they change; ships and counters each tick.
- **Housekeeping**: a linter (HEALTH-20), unused exports (HEALTH-18), `npm run check` not writing tracked files (HEALTH-22), dependency updates (HEALTH-23), a bundle size budget (HEALTH-24), a reduced-motion switch in Settings (CLI-17), a snapshot to object storage if Decision 6 takes (b).

## Open

1. Whether fog at rest is run-length encoded. Proposed: not yet; the server's minute line prints the largest stored value, and the question reopens if one face with many crews comes near the limit.
2. The length of stage 5 (Decision 4).
3. Whether the standalone builder stays (Decision 3's last line).

Closed as built: the live tier runs on every PR and on `main`; the limits are counted in a D1 table.

## Findings corrected or dropped

| Finding | What changed | Why |
|---|---|---|
| CLI-16, "`T` does nothing; it may be Trade" | Corrected | `T` is the tilt toggle (`game/client/main.js:3032`). The defect is that it says nothing where tilt has no effect; merged with the branch HEALTH-7 found at `:1054`. |
| CLI-14, "`IN THE LANE` on the surface, source not found" | Corrected | The report listed four sites; `game/client/view-state.js:179` and `:193` return the same text as a fallback for any ship that is not warping. That is the likely source and is fixed there. |
| HEALTH-12, nine index rows wrong | Corrected to six | Rows 15, 40 and 42 say what their plans settle, which is the index's job; that those plans are not built belongs in a Status column (later). |
| SIM-4, "41 entries" | Merged | 41 steps, 40 scripts: the climb runs with two seeds. |
| SIM-5 and SRV-1, bytes of fog per face | Not used | The two reports give different sizes because faces differ in size; this plan cites neither and C measures the largest stored value. |
| SIM-10, Data stalls the leader | Dropped | The report's own fix is "no change for three players"; it is folded into D's solo measurement. |
| SIM-13, SIM-11, SIM-7, SIM-8, SIM-9 | Moved to decisions | Design or balance, not defects. |
| SRV-3, HEALTH-17, cheats on in production | Moved to Decision 1 | A recorded decision, not a defect. |
| SRV-19, the workflow's name and the committed ids | Dropped | The ids are identifiers, not credentials; the name is cosmetic. |
| SRV-4's note that `mass-path` failed | Dropped | It failed only in the evaluator's copy, which had no `plans/` folder. |
| CLI-4, frame rate | Kept as a readout only | The report measured the headless compositor, not the game; E adds `__dbg("perf")` and the numbers wait for a headed run. |
| The follow desync check (server report) | No action | Not reproduced in two runs. |

## Depends on

Plan 03 (the server and its state), plan 33 and 49 (trade tables), plan 46 (the lab's batch rule, which Proposed 4 amends), plan 48 (Power dispatch, which Proposed 5 amends), plan 36 (the climb and its bound), plan 45 (accounts), plan 53 (agents), plan 54 (fog), plan 60 (the v24 migration the fixture test replays).

## Exit test

- A to E merged, each with its tests in the tier named above, and `main`'s CI showing `game-check`, `climb` and `live` green before `deploy-worker` runs.
- `npm test` on `main` runs every `check-*.mjs` and `*-path.mjs` not excluded by name, and a failing script anywhere in the list fails the run and still reports the rest.
- `npm run climb` passes on all six seeds, with the table in D's PR.
- A world stored before C loads after it with every base, piece and seen cell where it was.
- F merged: the README's checked claims match the code, the index rows match their plans, the issue commands have run, and this plan has a Built section that says, per stream, what landed and what was not verified.
