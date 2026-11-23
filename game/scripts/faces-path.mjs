// Face surfaces (plan 54): the shapes, the polygon, the ranges, base spacing, clearing rock for
// Rock and the Crucible's roll, the builder's pathing round rock, and fog.
import * as S from "../client/sim/index.js";

let failed = 0;
const check = (name, ok, note = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? `  (${note})` : ""}`); if (!ok) failed++; };
const { CELL_UNITS: U } = S;

// Every shape in the list keeps its faces within 4 times of each other in area.
const spread = S.SHAPES.map((s) => { const a = S.facesOf(s.name).map((f) => f.area); return [s.name, Math.max(...a) / Math.min(...a)]; });
check(`every shape's faces within 4x in area (worst ${spread.sort((a, b) => b[1] - a[1])[0].map((v) => typeof v === "number" ? v.toFixed(2) : v).join(" ")})`, spread.every(([, r]) => r <= 4));
check("the four truncated solids are gone", !S.SHAPES.some((s) => /truncated (cube|cuboctahedron|dodecahedron|icosidodecahedron)/.test(s.name)));
// Every face's frame: the centroid is the origin, north is the pole's way (or +x square to it).
let frames = true;
for (const s of S.SHAPES) for (const f of S.facesOf(s.name)) {
  const loop = S.faceLoop2(f); let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < loop.length; i++) { const [x0, y0] = loop[i], [x1, y1] = loop[(i + 1) % loop.length], c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; }
  if (Math.abs(cx / (3 * A)) > 1e-4 || Math.abs(cy / (3 * A)) > 1e-4) frames = false;
  if (Math.abs(S.dot(f.north, f.n)) > 1e-5 || (Math.hypot(f.n[0], f.n[1]) > 1e-3 && f.north[2] < -1e-6)) frames = false;
}
check("every face's origin is its area centroid and its north points to the pole", frames);

const state = S.createWorld("faces", 0), home = S.homePlanet(state), seed = state.sectors[state.galaxy.home].seed;
const bodies = state.sectors[state.galaxy.home].planets;
// Every cell that is not off the face has its centre inside the polygon, and the reverse.
{
  const L = S.layoutOf(state, home); let ok = true;
  for (let y = 0; y < L.side; y++) for (let x = 0; x < L.side; x++) if (L.onFace(x, y) !== S.insidePolygon(x + 0.5, y + 0.5, L.polygon)) ok = false;
  check(`home face ${L.face}: the surface is the polygon (${L.side} a side, ${L.polygon.length} corners)`, ok);
}
// Sizes by radius: a planet's mean face 16,384 to 65,536 cells, a moon's 4,096 to 16,384.
check("face sizes keep to their bands", bodies.every((b) => { const c = S.meanFaceArea(b.shape) * S.cellScale(b) ** 2; return b.parent ? c >= 4095 && c <= 16385 : c >= 16383 && c <= 65537; }));
// Both sides of an edge agree: the pass sits at the same 3D point from either face.
{
  let worst = 0;
  for (const b of bodies.slice(0, 3)) {
    const faces = S.facesOf(b.shape);
    faces.forEach((f, i) => f.across.forEach((j, k) => {
      if (j < i) return;
      const A = S.surfaceLayout(seed, b, i), B = S.surfaceLayout(seed, b, j), kb = faces[j].across.indexOf(i);
      const pa = S.cellDirection(b, A, ...A.passes[k]), pb = S.cellDirection(b, B, ...B.passes[kb]);
      worst = Math.max(worst, Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]));
    }));
  }
  check(`each edge's pass is the same point from both faces (worst ${worst.toExponential(1)})`, worst < 1e-4);
}
// Fields keep clear of the range: no field cell is range or off the face.
check("no field touches the range", bodies.every((b) => { const L = S.layoutOf(state, b); return L.fields.every((f) => { for (let y = f.y - f.r; y <= f.y + f.r; y++) for (let x = f.x - f.r; x <= f.x + f.r; x++) if (Math.hypot(x - f.x, y - f.y) <= f.r && L.ground(x, y) >= S.RANGE) return false; return true; }); }));

// Base spacing: a second base within 60 cells is refused, beyond it allowed.
const a = S.spawnShip(state, "ALPHA"), b = S.spawnShip(state, "BRAVO");
check("the first base is founded", S.act(state, a, { type: "found" }) === null);
const base = state.structures.at(-1);
check("a base sits on the face, clear of the range", (() => { const L = S.layoutOf(state, home, base.face); for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) if (S.cellReach(base, x, y) <= 14 && L.ground(base.x + x, base.y + y) >= S.RANGE) return false; return true; })());
b.x = (base.x + 14 + 30) * U; b.y = (base.y + 14) * U;
check(`a base 30 cells away (off its 28-cell grid) is refused: ${S.canFound(state, b)}`, S.canFound(state, b) === `TOO CLOSE TO ${base.name.toUpperCase()}`);

// Clearing rock: a rock cell in reach and in sight clears for one Rock a level; the range never clears.
{
  // The base's grid is cleared of rock when it is founded (28 cells a side, plan 60): look from just outside it.
  { const L0 = S.layoutOf(state, home, a.face), G0 = S.groundAt(state, home, a.face), bl = S.blockedAt(state, home, "drive", a.face), [bx, by] = S.baseCentre(base);
    const near = (x, y) => { for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) if (G0(x + dx, y + dy) === S.ROCK) return true; return false; };
    out: for (let r = 16; r < 30; r++) for (let k = 0; k < 64; k++) { const t = (k / 64) * 2 * Math.PI, x = Math.floor(bx + r * Math.cos(t)), y = Math.floor(by + r * Math.sin(t)); if (x > 0 && y > 0 && x < L0.side && y < L0.side && !bl(x, y) && near(x, y)) { a.x = (x + 0.5) * U; a.y = (y + 0.5) * U; S.step(state, S.DT); break out; } } }
  const L = S.layoutOf(state, home, a.face), cx = Math.floor(a.x / U), cy = Math.floor(a.y / U);
  const G = S.groundAt(state, home, a.face);
  let rock = null, range = null;
  for (let r = 2; r < 24 && !rock; r++) for (let dy = -r; dy <= r && !rock; dy++) for (let dx = -r; dx <= r && !rock; dx++) if (G(cx + dx, cy + dy) === S.ROCK && S.findPath(L.side, S.blockedAt(state, home, "drive", a.face), [cx, cy], [cx + dx, cy + dy], 24, true) && Math.hypot(dx, dy) <= 14) rock = [cx + dx, cy + dy];
  for (let y = 0; y < L.side && !range; y++) for (let x = 0; x < L.side && !range; x++) if (L.ground(x, y) === S.RANGE) range = [x, y];
  check("clearing the range is refused", S.act(state, a, { type: "clear", x: range[0], y: range[1] }) === "PART OF THE RANGE" || S.act(state, a, { type: "clear", x: range[0], y: range[1] }) === "OUT OF RANGE");
  check("clearing open ground is refused", S.act(state, a, { type: "clear", x: cx, y: cy }) === "NOT ROCK");
  check(`a rock cell in reach at ${rock}`, !!rock);
  a.items = {};
  check("the builder is sent to clear it", S.act(state, a, { type: "clear", x: rock[0], y: rock[1] }) === null && a.figure?.task === "clear");
  for (let i = 0; i < 20 * 60 && a.figure; i++) S.step(state, S.DT);
  const levels = L.height[rock[1] * L.side + rock[0]];
  check(`it comes back with one Stone a level (${levels} levels, ${JSON.stringify(a.items)})`, !a.figure && a.items.Stone === levels);
  check("the cell stays cleared", S.groundAt(state, home, a.face)(...rock) === S.CLEAR && state.surfaces[S.surfaceKey(home.id, a.face)].cleared.includes(rock[1] * L.side + rock[0]));
}
// Pathing: A* walks round a wall, and a walled-off goal has no path.
{
  const side = 20, wall = (x, y) => x === 10 && y < 18;
  const p = S.findPath(side, wall, [2, 2], [17, 2]);
  check(`round a wall (${p?.length} cells)`, !!p && p.every(([x, y]) => !wall(x, y)) && S.pathLength(p) > 15);
  const box = (x, y) => Math.max(Math.abs(x - 15), Math.abs(y - 15)) === 2;
  check("a boxed-in goal has no path", S.findPath(side, box, [2, 2], [15, 15]) === null);
}
// Fog: a circle round the ship, shared by crewmates through a base's access.
{
  const L = S.layoutOf(state, home, a.face), key = S.surfaceKey(home.id, a.face), cx = a.x / U, cy = a.y / U;
  const bits = S.decodeBits(S.revealedFor(state, a, key, L.side), Math.ceil(L.side * L.side / 8)), seen = (x, y) => !!(bits[(y * L.side + x) >> 3] & (1 << ((y * L.side + x) & 7)));
  check("the ship sees 16 cells round it", seen(Math.floor(cx), Math.floor(cy + 15)) && !seen(Math.floor(cx), Math.floor(cy + 40)));
  const c = S.createWorld("fog", 0), p = S.spawnShip(c, "P"), q = S.spawnShip(c, "Q"), hk = S.surfaceKey(S.homePlanet(c).id, p.face), side = S.layoutOf(c, S.homePlanet(c), p.face).side;
  // Fog is per crew (plan 57): Q starts in a crew of its own, then joins P's.
  const qCrew = S.newCrew(c, "crew-q", "Q", { ...S.defaultCrew(c).home }, q);
  S.surfaceStateOf(c, S.homePlanet(c), p.face); S.revealCircle(c, hk, p.crew.crewId, side, 5, 5, 3);
  const qs = () => { const x = S.decodeBits(S.revealedFor(c, q, hk, side), Math.ceil(side * side / 8)); return !!(x[(5 * side + 5) >> 3] & (1 << ((5 * side + 5) & 7))); };
  check("a ship of another crew does not see what one saw", !qs());
  S.joinCrew(c, q, S.defaultCrew(c));
  check("a crewmate does", qs() && qCrew.members.length === 0);
}
// Rock clusters: piles 2 to 5 levels high on every face, never on a field.
{
  const L = S.layoutOf(state, home, a.face), tall = [];
  for (let i = 0; i < L.height.length; i++) if (L.height[i] >= 2) tall.push(i);
  check(`the home face has rock piles (${tall.length} cells 2 levels or more)`, tall.length > 0 && tall.every((i) => L.height[i] <= 5 && L.ground(i % L.side, Math.floor(i / L.side)) === S.ROCK));
  check("no pile on a field", tall.every((i) => L.fields.every((f) => Math.hypot((i % L.side) - f.x, Math.floor(i / L.side) - f.y) > f.r)));
  check("clear ground has no height", L.height.every((h, i) => h === 0 || L.ground(i % L.side, Math.floor(i / L.side)) === S.ROCK));
}
// Base names: <SHIP>.0, then <SHIP>.1.
{
  const c = S.createWorld("names", 0), p = S.spawnShip(c, "P");
  c.structures = c.structures.filter((s) => s.by !== "P");
  const first = S.baseName(c, "P"); c.structures.push({ name: first, by: "P" });
  check(`the first base is P.0, the next P.1 (${first}, ${S.baseName(c, "P")})`, first === "P.0" && S.baseName(c, "P") === "P.1");
  c.structures.pop();
}
// Shift: the surface speed cap 50% higher while the stick asks for it (18 to 27 since plan 61).
{
  const top = (fast) => {
    const c = S.createWorld("fast", 0), p = S.spawnShip(c, "P");
    let v = 0;
    for (let i = 0; i < 60; i++) { S.setPilot(c, p, true, 0, 1, null, false, fast); S.step(c, S.DT); v = Math.max(v, p.speed); }
    return v;
  };
  const slow = top(false), fast = top(true);
  check(`Shift raises the top speed by 50% (${slow} to ${fast} a tick)`, slow > 0 && Math.abs(fast / slow - 1.5) < 1e-9);
}
// Go to a surface base on the ship's face drives there and sets down on its pad (a Computer and a pad);
// driving off the pad leaves it. A base is not a pull: a ship driven straight past it keeps its line.
{
  const w = S.createWorld("pads", 0), d = S.spawnShip(w, "D");
  check("a base for the pad test is founded", S.act(w, d, { type: "found" }) === null);
  const b = w.structures.at(-1), home = S.planetById(w, d.surface);
  b.pieces.push({ id: "padA", block: "pad", kind: "flat", dir: "", x: 1, y: 1, z: 0, welded: true });
  d.x = (b.x - 40) * U; d.y = (b.y + 6) * U; d.order = null;
  check("Go to the base is allowed on its face", S.canGo(w, d, { kind: "structure", id: b.id }) === null);
  check("the go order is taken", S.act(w, d, { type: "order", kind: "go", target: b.id }) === null && d.order?.kind === "go");
  for (let i = 0; i < 4000 && !d.pad; i++) S.step(w, S.DT);
  check("the ship sets down on the base's pad", d.pad?.structure === b.id && d.pad?.piece === "padA", d.pad ? "" : `at ${(d.x / U).toFixed(1)},${(d.y / U).toFixed(1)}`);
  check("it sits on the pad's cell", Math.floor(d.x / U) === b.x + 1 && Math.floor(d.y / U) === b.y + 1);
  S.setPilot(w, d, true, 0, 1); S.step(w, S.DT); S.step(w, S.DT);
  check("driving off the pad leaves it", !d.pad);
  d.x = (b.x - 8 + 0.5) * U; d.y = (b.y + S.STRUCTURE_CELLS + 1 + 0.5) * U; d.brad = 0; d.speed = 0; const y0 = d.y;
  for (let i = 0; i < 120; i++) { S.setPilot(w, d, true, 0, 1); S.step(w, S.DT); }
  check("driving past a base a cell off its edge keeps the line", d.y === y0 && d.brad === 0, `drift ${d.y - y0}`);
  void home;
}
// Renaming: the owner renames a base; anyone else is refused; names stay unique and uppercase.
{
  const w = S.createWorld("names", 0), o = S.spawnShip(w, "OWNER"), x = S.spawnShip(w, "OTHER");
  S.newCrew(w, "crew-x", "OTHERS", { ...S.defaultCrew(w).home }, x);
  S.act(w, o, { type: "found" }); const b = w.structures.at(-1);
  check("the owner renames the base", S.act(w, o, { type: "rename", structure: b.id, name: "Brine works" }) === null && b.name === "BRINE WORKS");
  check("another ship is refused", S.act(w, x, { type: "rename", structure: b.id, name: "MINE" }) !== null && b.name === "BRINE WORKS");
  check("a bad name is refused", S.act(w, o, { type: "rename", structure: b.id, name: "a/b" }) !== null && S.act(w, o, { type: "rename", structure: b.id, name: "" }) !== null);
  const c = { ...b, id: "second", name: "OTHER.0", access: S.newAccess(x), pieces: [], items: {}, lastPad: {} }; w.structures.push(c);
  check("a taken name is refused", c !== b && S.act(w, x, { type: "rename", structure: c.id, name: "brine works" }) === "BRINE WORKS IS TAKEN");
  check("the default NAME.N form can be typed back", S.act(w, o, { type: "rename", structure: b.id, name: "OWNER.7" }) === null && b.name === "OWNER.7");
}
// Every new player's face has Quartz (Glass for the Computer, the Cockpit and Solar panels); and a
// world made before the home Quartz fields gets them on load, keeping the ore left in the rest.
{
  let miss = 0;
  for (let i = 0; i < 40; i++) { const w = S.createWorld("glass" + i, 0), s = S.spawnShip(w, "G"); if (!S.layoutOf(w, S.planetById(w, s.surface), s.face).fields.some((f) => f.ore === "Quartz")) miss++; }
  check("the home face has Quartz on 40 of 40 seeds", miss === 0, `${miss} without`);
  const w = S.createWorld("glass0", 0), s = S.spawnShip(w, "G"), p = S.planetById(w, s.surface), st = S.surfaceStateOf(w, p, s.face), n = st.fields.length;
  st.fields[0] -= 7; const left = st.fields[0]; st.fields.length = n - S.HOME_FIELDS; S.upgradeState(w);
  check("an older world's face gets the new fields on load", st.fields.length === n && st.fields[0] === left);
}
console.log(failed ? `${failed} failed` : "faces hold");
process.exit(failed ? 1 : 0);
