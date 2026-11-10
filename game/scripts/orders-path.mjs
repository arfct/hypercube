// Autopilot orders (plan 63): a plain order replaces the queue and a queued one appends; the cap;
// each order completing and the next starting; Harvest rock driving into reach and waiting for the
// builder; the adjacent rock harvested right after another; Follow tracking a moving ship and
// ending when it leaves; Go to a base after a Move; the stick emptying the queue; a queued order
// refused at its start skipped; the client's rules (client/orders.js); the same run twice alike.
// Usage: node scripts/orders-path.mjs [seed]
import * as S from "../client/sim/index.js";
import { orderForHit, isRockSecondTap, appends, orderLegs, legPath, HOLD_MS } from "../client/orders.js";

const seed = process.argv[2] ?? "orders";
let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };
const U = S.CELL_UNITS, cell = (v) => Math.floor(v / U);
const run = (state, s, until) => { let n = Math.round(s / S.DT); for (; n > 0 && !until(); n--) S.step(state, S.DT); return n > 0; };
const order = (state, ship, o, queue = false) => S.act(state, ship, { type: "order", ...o, ...(queue ? { queue: true } : {}) });

// A rover on the home surface, a pair of adjacent rocks it can see, and free cells round them.
function setup() {
  const state = S.createWorld(seed, 0), a = S.spawnShip(state, "ALPHA");
  const p = S.planetById(state, a.surface), face = S.faceOf(a, p), L = S.layoutOf(state, p, face), G = S.groundAt(state, p, face);
  const blocked = () => S.shipBlockedAt(state, a, p, face), from = [cell(a.x), cell(a.y)];
  let pair = null;
  for (let r = 6; r < 60 && !pair; r++) for (let dy = -r; dy <= r && !pair; dy++) for (let dx = -r; dx <= r && !pair; dx++) {
    const x = from[0] + dx, y = from[1] + dy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || G(x, y) !== S.ROCK || G(x + 1, y) !== S.ROCK) continue;
    if (S.surfaceWaypoint(L.side, blocked(), from, [x, y - 1]) && !blocked()(x, y - 1)) pair = [[x, y], [x + 1, y]];
  }
  // Reveal round the pair, so the crew has seen it (the sim reveals round ships; here the test stands in for a drive past).
  const free = (x, y) => x >= 0 && y >= 0 && x < L.side && y < L.side && !blocked()(x, y) && !!S.surfaceWaypoint(L.side, blocked(), from, [x, y]);
  const freeNear = (x0, y0, rmin) => { for (let r = rmin; r < rmin + 30; r++) for (const [dx, dy] of [[r, 0], [0, r], [-r, 0], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) if (free(x0 + dx, y0 + dy)) return [x0 + dx, y0 + dy]; return null; };
  return { state, a, p, face, L, G, pair, freeNear, from };
}
const seen = (w, x, y) => S.seenBy(w.state, w.a, w.p, w.face, x, y);
function reveal(w, x, y) { const at = { x: w.a.x, y: w.a.y }; w.a.x = (x + 0.5) * U; w.a.y = (y - 1 + 0.5) * U; S.step(w.state, S.DT); w.a.x = at.x; w.a.y = at.y; w.a.speed = 0; }

// ---- the queue: replace, append, the cap ----
{
  const w = setup(), { state, a, pair, freeNear, from } = w;
  check(`a pair of adjacent rocks at ${JSON.stringify(pair)}`, !!pair);
  reveal(w, ...pair[0]);
  check("the pair is seen", seen(w, ...pair[0]) && seen(w, ...pair[1]));
  const m1 = freeNear(from[0], from[1], 6), m2 = freeNear(pair[0][0], pair[0][1] - 1, 3), m3 = freeNear(from[0], from[1], 10);
  check("free cells to move to", !!m1 && !!m2 && !!m3, `${m1} ${m2} ${m3}`);
  check("a plain Move starts", order(state, a, { kind: "move", x: m1[0], y: m1[1] }) === null && a.order?.kind === "move" && !(a.queue ?? []).length);
  check("Shift appends Harvest rock", order(state, a, { kind: "clear", x: pair[0][0], y: pair[0][1] }, true) === null && a.queue.length === 1 && a.order.kind === "move");
  check("Shift appends a second Move", order(state, a, { kind: "move", x: m2[0], y: m2[1] }, true) === null && a.queue.length === 2);
  check("a queued order of no kind is refused", order(state, a, { kind: "dance" }, true) === "NO SUCH ORDER");
  check("Follow of no ship is refused", order(state, a, { kind: "follow", target: "nobody" }, true) === "NO SUCH SHIP");
  check("a plain Move replaces the order and empties the queue", order(state, a, { kind: "move", x: m3[0], y: m3[1] }) === null && a.queue.length === 0 && a.order.cell[0] === m3[0] && a.order.cell[1] === m3[1]);
  for (let i = 0; i < 7; i++) order(state, a, { kind: "move", x: m1[0], y: m1[1] }, true);
  check("the queue holds 8 orders with the current one", (a.order ? 1 : 0) + a.queue.length === S.ORDER_QUEUE_MAX);
  check("a ninth is refused: QUEUE FULL", order(state, a, { kind: "move", x: m2[0], y: m2[1] }, true) === "QUEUE FULL");
  check("taking the stick empties the queue", S.act(state, a, { type: "pilot", on: true, turn: 0, thrust: 0 }) === null && !a.order && a.queue.length === 0);
  S.act(state, a, { type: "pilot", on: false });
}

// ---- each order completing and the next starting: Move, Harvest rock, Harvest rock beside it, Move; a skipped one ----
let firstRun = null;
for (const pass of [1, 2]) {
  const w = setup(), { state, a, pair, freeNear, from, p, face } = w;
  reveal(w, ...pair[0]);
  const m1 = freeNear(from[0], from[1], 6), m2 = freeNear(pair[0][0], pair[0][1] - 1, 4);
  a.items = {};
  const wall = (() => { const b = S.shipBlockedAt(state, a, p, face); for (let y = from[1] - 20; y < from[1] + 20; y++) for (let x = from[0] - 20; x < from[0] + 20; x++) if (b(x, y)) return [x, y]; return null; })();
  order(state, a, { kind: "move", x: m1[0], y: m1[1] });
  order(state, a, { kind: "clear", x: pair[0][0], y: pair[0][1] }, true);
  order(state, a, { kind: "move", x: wall[0], y: wall[1] }, true); // refused when it starts: CANNOT DRIVE THERE
  order(state, a, { kind: "clear", x: pair[1][0], y: pair[1][1] }, true);
  order(state, a, { kind: "move", x: m2[0], y: m2[1] }, true);
  if (pass === 1) {
    const legs = orderLegs(state, a);
    check("five orders, legs drawn for the four on this face up to the refused one's cell", legs.length === 5 && legs[0].current && legs.slice(1).every((l) => !l.current) && legs.map((l) => l.n).join() === "1,2,3,4,5", JSON.stringify(legs.map((l) => [l.n, l.kind])));
    const path = legPath(state, a, legs[0]);
    check("the current leg follows a walk of cells", path.length >= 2 && path.at(-1) === legs[0].to);
  }
  const kinds = [];
  const ok = run(state, 300, () => { const k = a.order?.kind ?? "-"; if (kinds.at(-1) !== k) kinds.push(k); return !a.order && !(a.queue ?? []).length && !a.figure; });
  const cleared = S.groundAt(state, p, face);
  if (pass === 1) {
    check("the queue runs to the end", ok, kinds.join(" > "));
    check("in order: move, harvest, harvest, move", kinds.filter((k) => k !== "-").join(",") === "move,clear,clear,move", kinds.join(" > "));
    check("both rocks are harvested", cleared(...pair[0]) === S.CLEAR && cleared(...pair[1]) === S.CLEAR);
    check("the builder brought the Stone back", (a.items.Stone ?? 0) >= 2, JSON.stringify(a.items));
    check("the refused Move was skipped and logged", state.log.some((l) => /SKIPPED MOVE: CANNOT DRIVE THERE/.test(l)), state.log.filter((l) => /SKIPPED/.test(l)).join("; "));
    check("the ship ends in the last Move's cell", cell(a.x) === m2[0] && cell(a.y) === m2[1], `${cell(a.x)},${cell(a.y)} vs ${m2}`);
    firstRun = JSON.stringify([a.x, a.y, a.items, state.t]);
  } else check("the same queue run twice ends the same (determinism)", JSON.stringify([a.x, a.y, a.items, state.t]) === firstRun);
}

// ---- the adjacent rock right after another (the reported bug): a plain order while the builder is out ----
{
  const w = setup(), { state, a, pair, p, face } = w;
  a.x = (pair[0][0] + 0.5) * U; a.y = (pair[0][1] - 1 + 0.5) * U; a.speed = 0; S.step(state, S.DT); a.items = {};
  check("Harvest rock on the first", order(state, a, { kind: "clear", x: pair[0][0], y: pair[0][1] }) === null);
  run(state, 2, () => !!a.figure);
  check("the builder is out on the first", a.figure?.task === "clear");
  check("Harvest rock on the one beside it, right after, is accepted", order(state, a, { kind: "clear", x: pair[1][0], y: pair[1][1] }) === null);
  S.step(state, S.DT);
  check("and waits for the builder", a.order?.kind === "clear" && a.order.exe === "WAITING", a.order?.exe);
  run(state, 60, () => !a.order && !a.figure);
  const G = S.groundAt(state, p, face);
  check("both are harvested", G(...pair[0]) === S.CLEAR && G(...pair[1]) === S.CLEAR, JSON.stringify(a.items));
}

// ---- Follow: tracks a ship that drives away, ends when it leaves the face ----
{
  const w = setup(), { state, a, freeNear, from } = w, b = S.spawnShip(state, "BRAVO", a);
  check("two rovers on one face", b.surface === a.surface && S.faceOf(b, w.p) === w.face);
  check("Follow yourself is refused", order(state, a, { kind: "follow", target: a.id }) === "THAT IS YOU");
  check("Follow is accepted", order(state, a, { kind: "follow", target: b.id }) === null && a.order.kind === "follow");
  const far = freeNear(from[0], from[1], 25);
  check(`the followed ship drives away to ${far}`, order(state, b, { kind: "move", x: far[0], y: far[1] }) === null);
  run(state, 120, () => !b.order);
  run(state, 30, () => Math.hypot(a.x - b.x, a.y - b.y) <= (S.FOLLOW_CELLS + 1) * U && a.speed === 0);
  const d = Math.hypot(a.x - b.x, a.y - b.y) / U;
  check("the follower keeps within reach of it", d <= S.FOLLOW_CELLS + 1, `${d.toFixed(1)} cells`);
  check("and Follow is still running", a.order?.kind === "follow" && a.order.exe === "FOLLOWING", a.order?.exe);
  const legs = orderLegs(state, a);
  check("the follow leg ends on the followed ship", legs.length === 1 && legs[0].follow && Math.abs(legs[0].to[0] - b.x / U) < 1e-9);
  Object.assign(b, { surface: null, face: null, x: 1e6, y: 1e6 }); // it leaves for space
  S.step(state, S.DT);
  check("Follow ends when the ship leaves the face", !a.order && state.log.some((l) => /ALPHA LOST BRAVO/.test(l)), `${a.order?.kind} ${state.log.slice(-2).join("; ")}`);
}

// ---- Go to a base (return to base) queued after a Move ----
{
  const w = setup(), { state, a, p, freeNear } = w;
  a.items = { Stone: 200, Ceramic: 200, "Iron ingot": 200, "Copper ingot": 200, Quartz: 200, Glass: 200 };
  const why = S.found(state, a), base = state.structures.at(-1);
  check("a base is founded", why === null, why ?? "");
  const [cx, cy] = S.baseCentre(base), away = freeNear(Math.floor(cx), Math.floor(cy), 24);
  check("Move away from it", order(state, a, { kind: "move", x: away[0], y: away[1] }) === null);
  check("then Shift + Go to the base", order(state, a, { kind: "go", target: base.id }, true) === null && a.queue.length === 1);
  const kinds = [];
  run(state, 200, () => { const k = a.order?.kind ?? "-"; if (kinds.at(-1) !== k) kinds.push(k); return !a.order && !a.queue.length; });
  check("move then go", kinds.filter((k) => k !== "-").join(",") === "move,go", kinds.join(" > "));
  check("the ship ends in the base's area", S.nearStructure(state, a, base), `${(Math.hypot(a.x / U - cx, a.y / U - cy)).toFixed(1)} cells from the centre`);
}

// ---- the client's rules ----
{
  const me = "s1";
  check("a double-click on rock is Harvest rock", JSON.stringify(orderForHit({ kind: "rock", id: "p", x: 3, y: 4 }, me)) === JSON.stringify({ kind: "clear", x: 3, y: 4 }));
  check("on another ship, Follow", JSON.stringify(orderForHit({ kind: "ship", id: "s2" }, me)) === JSON.stringify({ kind: "follow", target: "s2" }));
  check("on your own ship, no order", orderForHit({ kind: "ship", id: me }, me) === null);
  check("on a field, Harvest field with its face", JSON.stringify(orderForHit({ kind: "field", id: "p", field: 2, face: 5 }, me)) === JSON.stringify({ kind: "scoop", target: "p", field: 2, face: 5 }));
  check("on a base, Go to it", JSON.stringify(orderForHit({ kind: "structure", id: "b1" }, me)) === JSON.stringify({ kind: "go", target: "b1" }));
  check("on nothing, no order (the ground is Move, by its cell)", orderForHit(null, me) === null);
  const sel = { kind: "rock", id: "p", x: 10, y: 10 };
  check("the second tap on the selected rock's cell harvests it", isRockSecondTap(sel, { id: "p", x: 10, y: 10 }));
  check("a tap on the rock beside it is not the second tap (the bug)", !isRockSecondTap(sel, { id: "p", x: 11, y: 10 }) && !isRockSecondTap(sel, { id: "p", x: 10, y: 9 }));
  check("Shift appends; a plain tap replaces", appends({ shift: true }) && !appends({}));
  check(`the second tap held ${HOLD_MS} ms appends, a short one does not`, appends({ heldMs: HOLD_MS }) && !appends({ heldMs: 120 }));
}

if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("orders queue, follow and harvest");
