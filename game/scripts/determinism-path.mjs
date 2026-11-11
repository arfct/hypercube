// Determinism (plan 64): the sim has no clock and no random call outside its seeded generator, so
// the same seed and the same messages give the same world. A seeded run of two rovers founding a
// base, scooping, hauling, building and driving is serialized and compared byte for byte: run
// twice; with the state passed through JSON.parse(JSON.stringify()) every tick, as a save and a
// load would; and with a fast-forward in the middle. Usage: node scripts/determinism-path.mjs
import * as S from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const TICKS = 12000; // ten minutes of sim time at 20 Hz

function run(roundTripEvery, away = 0) {
  let state = S.createWorld("determinism", 0);
  for (const n of ["ALPHA", "BRAVO"]) S.spawnShip(state, n);
  const ship = (n) => state.ships.find((s) => s.name === n);
  const home = S.homePlanet(state), answers = [];
  const send = (n, msg) => { const r = S.act(state, ship(n), msg); answers.push(`${n} ${msg.type} ${msg.kind ?? msg.piece?.block ?? ""}: ${r ?? "ok"}`); };
  for (let i = 0; i < TICKS; i++) {
    if (i === 20) send("ALPHA", { type: "found" });
    if (i % 2400 === 40) for (const n of ["ALPHA", "BRAVO"]) send(n, { type: "order", kind: "scoop", target: home.id });
    if (i % 2400 === 1800) for (const n of ["ALPHA", "BRAVO"]) send(n, { type: "order", kind: "haul" });
    if (i % 2400 === 2390) for (const n of ["ALPHA", "BRAVO"]) send(n, { type: "unload" });
    if (i === 6000) {
      const b = state.structures.find((s) => !S.isNpcBase(s));
      // The builds' costs are put in the pool: ten minutes is too short to earn them.
      if (b) for (const block of ["storage", "generator", "furnace"]) for (const [name, n] of Object.entries(S.blockOf(block).cost)) b.items[name] = (b.items[name] || 0) + n;
      if (b) [["storage", 1], ["generator", 2], ["furnace", 3]].forEach(([block, k]) => {
        send("ALPHA", { type: "place", structure: b.id, piece: { id: `x${k}`, x: 13 + k, y: 12, z: 0, kind: "cube", dir: "", profile: "straight", color: S.PIECE_COLORS[0], block } });
        send("ALPHA", { type: "weld", structure: b.id, id: `x${k}` });
      });
    }
    if (i % 4000 === 3000) send("BRAVO", { type: "order", kind: "move", x: 120 + Math.floor(i / 4000) * 3, y: 130 });
    if (away && i === 8000) S.fastForward(state, away);
    S.step(state, S.DT);
    if (roundTripEvery && i % roundTripEvery === 0) state = JSON.parse(JSON.stringify(state));
  }
  return { json: JSON.stringify(state), answers, state };
}
// Where two serialized worlds first differ, for the failure line.
function firstDiff(a, b) {
  const A = JSON.parse(a), B = JSON.parse(b);
  for (const k of Object.keys({ ...A, ...B })) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) {
    if (Array.isArray(A[k]) && Array.isArray(B[k])) for (let i = 0; i < Math.max(A[k].length, B[k].length); i++) if (JSON.stringify(A[k][i]) !== JSON.stringify(B[k][i])) for (const f of Object.keys({ ...A[k][i], ...B[k][i] })) if (JSON.stringify(A[k][i]?.[f]) !== JSON.stringify(B[k][i]?.[f])) return `${k}[${i}].${f}: ${JSON.stringify(A[k][i]?.[f])?.slice(0, 60)} against ${JSON.stringify(B[k][i]?.[f])?.slice(0, 60)}`;
    return k;
  }
  return "";
}

const a = run(0), again = run(0), saved = run(1), sometimes = run(50);
if (process.env.TRACE) console.log(a.answers.join("\n"));
const base = a.state.structures.find((s) => !S.isNpcBase(s));
const did = { founded: !!base, welded: base?.pieces.filter((q) => q.welded).map((q) => q.block).join(","), pool: S.totalOf(base?.items ?? {}), ships: a.state.ships.map((s) => `${s.name} ${Math.round(s.x)},${Math.round(s.y)} holds ${S.totalOf(s.items)}`).join("; ") };
check("the run does something to compare: a base founded, ore scooped and hauled, blocks welded, a rover driven", did.founded && did.pool + a.state.ships.reduce((n, s) => n + S.totalOf(s.items), 0) > 0 && /furnace/.test(did.welded ?? "") && a.answers.filter((l) => l.endsWith(": ok")).length >= 10, `${JSON.stringify(did)}; ${a.answers.filter((l) => !l.endsWith(": ok")).length} of ${a.answers.length} messages refused`);
check(`the same seed and messages run twice give the same ${a.json.length} bytes`, a.json === again.json, firstDiff(a.json, again.json));
check("and the same answers to every message", a.answers.join("|") === again.answers.join("|"));
check("a run whose state is saved and loaded every tick (JSON.parse(JSON.stringify())) is identical", a.json === saved.json, firstDiff(a.json, saved.json));
check("and one saved and loaded every 50 ticks", a.json === sometimes.json, firstDiff(a.json, sometimes.json));
const f1 = run(0, 600), f2 = run(1, 600);
check("with ten minutes away fast-forwarded in the middle, twice and across saves", f1.json === f2.json && f1.json !== a.json, firstDiff(f1.json, f2.json));

console.log(failures ? `\n${failures} FAILED` : "\nok   the sim repeats itself");
process.exit(failures ? 1 : 0);
