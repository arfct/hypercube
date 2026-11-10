// Builds a stored-world fixture with the sim of an earlier commit: the state a server running that
// commit would have saved. Run once per fixture and commit the output; scripts/upgrade-path.mjs
// loads the fixtures through today's upgrade chain.
//   git archive <commit> client/sim | tar -x -C <dir>        (from game/)
//   node scripts/fixtures/build-fixture.mjs <dir>/client/sim <commit> scripts/fixtures/world-v<N>.json
// The world: two ships of one crew on the home planet. One founds a base, lays and welds blocks on
// its grid (one left as a frame), and clears a rock if one is in reach; the other is under way on a move order.
// 400 ticks run, so the fog, the fields and the machines are as a played world has them.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [, , simDir, commit, out] = process.argv;
if (!simDir || !commit || !out) { console.error("usage: build-fixture.mjs <old client/sim dir> <commit> <out.json>"); process.exit(2); }
const O = await import(pathToFileURL(resolve(simDir, "index.js")).href);
const s = O.createWorld("fixture", 0);
const a = O.spawnShip(s, "ALPHA"), b = O.spawnShip(s, "BETA");
const said = [];
const act = (ship, m) => { const r = O.act(s, ship, m); said.push(`${m.type}${m.kind ? ` ${m.kind}` : ""}${m.piece ? ` ${m.piece.block}` : ""}: ${r ?? "ok"}`); return r; };
// What the base and its blocks cost, and Stone for fuel and frames.
for (const k of ["Stone", "Iron ingot", "Copper ingot", "Aluminum ingot", "Silicon", "Glass", "Carbon", "Coal", "Lead ingot"]) a.items[k] = 40;
for (const id of ["computer", "computer1", "armor", "pad", "generator"]) { try { for (const k of Object.keys(O.blockOf(id)?.cost ?? {})) a.items[k] = Math.max(a.items[k] ?? 0, 40); } catch { /* not a block at this commit */ } }
act(a, { type: "found" });
const base = s.structures.find((x) => x.by === a.name && !O.isNpcBase?.(x));
if (!base) { console.error("no base was founded:", said.join(" | ")); process.exit(1); }
// Blocks beside the Core, in the cells its neighbours are free: three welded, one left a frame.
const core = base.pieces[0], taken = (x, y, z) => base.pieces.some((q) => q.x === x && q.y === y && q.z === z);
const spots = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1]].map(([dx, dy]) => [core.x + dx, core.y + dy]).filter(([x, y]) => !taken(x, y, core.z));
const blocks = ["armor", "pad", "generator", "armor"];
blocks.forEach((block, i) => {
  const [x, y] = spots[i], id = `fx${i}`;
  const kind = block === "pad" ? "flat" : "cube";
  if (act(a, { type: "place", structure: base.id, piece: { id, x, y, z: core.z, kind, dir: "", profile: "straight", color: "#B7B7FF", block } })) return;
  if (i < blocks.length - 1) act(a, { type: "weld", structure: base.id, id });
});
const U = O.CELL_UNITS, cell = (v) => Math.floor(v / U);
// The first rock in reach is cleared, so the surface carries a cleared cell.
search: for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (O.act(s, a, { type: "clear", x: cell(a.x) + dx, y: cell(a.y) + dy }) === null) { said.push(`clear ${dx},${dy}: ok`); break search; }
act(b, { type: "order", kind: "move", x: cell(b.x) + 6, y: cell(b.y) + 2 });
for (let i = 0; i < 400; i++) O.step(s, O.DT);
s.savedAt = 0;
const stored = JSON.parse(JSON.stringify(s));
writeFileSync(out, JSON.stringify({ about: `A world as the sim at ${commit} stored it (state v${stored.v}). Built by scripts/fixtures/build-fixture.mjs; do not edit by hand.`, commit, state: stored }) + "\n");
const mine = stored.structures.find((x) => x.id === base.id);
console.log(`v${stored.v} at ${commit}: ${stored.ships.length} ships, base ${mine.id} at (${mine.x},${mine.y}) with ${mine.pieces.length} pieces (${mine.pieces.filter((q) => q.welded).length} welded), ${Object.keys(stored.surfaces).length} surfaces, ${stored.crews?.length ?? 0} crews, ${JSON.stringify(stored).length} characters`);
console.log(said.join("\n"));
