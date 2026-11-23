// The beds of a material (plan 58 as amended 2026-11-15; moved from client/main.js for plan 72, Settled 4): where an
// item's raw can be had on the ground, and a Materials row's Scan and Go. Plan 72, Decision 6a: every known field on
// the body the ship is on, seen or scanned, on any face, can be sent to; one on another face is flown to, and a ship
// that cannot fly there is told why. knownFields and nearestBed are pure, so scripts/beds-path.mjs runs them in Node;
// createBeds takes from the page what Scan and Go read and call.
import { bedOf, itemOf, planetById, homeFace, surfaceKey, layoutOf, scannedOres, scanReason, canGo, facesOf, faceTo3, CELL_UNITS, ROCK } from "./sim/index.js";
import * as W from "./sim/world.js";

// Has the ship's face been scanned for an item's raw? The sim's own `scanned` (plan 72, workstream B) when the built
// sim has it, else the same answer read from the face's scans.
export function faceScanned(state, ship, name) {
  if (typeof W.scanned === "function") return !!W.scanned(state, ship, name);
  const raw = bedOf(name), p = state && ship?.surface ? planetById(state, ship.surface) : null;
  return !!raw && !!p && scannedOres(state, ship, p, ship.face ?? homeFace(p)).includes(raw);
}

// A cell of a face as a point of the body's solid at unit circumradius.
function onSolid(p, L, x, y) { return faceTo3(facesOf(p.shape)[L.face], (x - L.origin[0]) / L.scale, (y - L.origin[1]) / L.scale); }
/**
 * How far a cell of a face is from the ship, in cells. On the ship's face it is the distance on the map. On another
 * face it is the straight line through the solid between the two points, at the body's cell scale: it is the map's
 * distance where the two share a face, never longer than the flight over the edges, and it orders the faces the way
 * the flight does (a neighbouring face's near side before its far side, before the faces beyond it).
 */
export function cellsFrom(state, me, p, face, x, y) {
  const here = me.face ?? homeFace(p), sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS;
  if (face === here) return Math.hypot(x - sx, y - sy);
  const L0 = layoutOf(state, p, here), a = onSolid(p, L0, sx, sy), b = onSolid(p, layoutOf(state, p, face), x, y);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * L0.scale;
}
/**
 * Every field the crew knows on the body the ship is on, on every face, with ore left, nearest first:
 * [{ p, face, field, ore, x, y, d (cells, cellsFrom), here (on the ship's face) }]. A field is known when its face has
 * been scanned for its ore or its cell has been seen. knows.field(face, i, fd): has the crew seen field i of that face
 * (the page answers from the state's fog for the ship's face and from what this browser saw there for the others,
 * createSeenFields; a test from the sim's revealed cells). ore: only fields of that ore.
 */
export function knownFields(state, me, knows, ore = null) {
  const p = state && me && me.surface && !me.warp ? planetById(state, me.surface) : null;
  if (!p) return [];
  const here = me.face ?? homeFace(p), out = [];
  facesOf(p.shape).forEach((_, face) => {
    const L = layoutOf(state, p, face), left = state.surfaces[surfaceKey(p.id, face)]?.fields, scanned = scannedOres(state, me, p, face);
    L.fields.forEach((fd, i) => {
      if ((ore && fd.ore !== ore) || (left && left[i] <= 0) || !(scanned.includes(fd.ore) || knows.field(face, i, fd))) return;
      out.push({ p, face, field: i, ore: fd.ore, x: fd.x, y: fd.y, d: cellsFrom(state, me, p, face, fd.x + 0.5, fd.y + 0.5), here: face === here });
    });
  });
  return out.sort((a, b) => a.d - b.d);
}
// A known field as a Go target, and why the ship cannot be sent to it now (the sim's canGo), or null.
export const fieldTarget = (f) => ({ kind: "field", id: f.p.id, field: f.field, face: f.face });
export const fieldReason = (state, me, f) => canGo(state, me, fieldTarget(f));

/**
 * The nearest known bed of an item's raw on the body the ship is on: a field with ore left that the crew has seen or
 * scanned for, on any face, or for Stone also a seen rock of the ship's face. The nearest the ship can be sent to now
 * is taken; when it can be sent to none, the nearest, with canGo's reason (a rover and a field over the range).
 * knows: { field(face, i, fd), cell(x, y) (a seen cell of the ship's face) }.
 * { best: { d, x, y, face, here, rock, p, sel, reason } } or { why }.
 */
export function nearestBed(state, me, name, knows) {
  const raw = bedOf(name), it = itemOf(name);
  if (!raw) return { why: it?.stage === "gas" ? "A CONDENSER DRAWS IT" : "MADE, NOT MINED" };
  const p = state && me && me.surface && !me.warp ? planetById(state, me.surface) : null;
  if (!p) return { why: "NOT ON A SURFACE" };
  const face = me.face ?? homeFace(p), key = surfaceKey(p.id, face), L = layoutOf(state, p, face), sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS;
  let best = null, shut = null;
  for (const f of knownFields(state, me, knows, raw)) {
    const reason = fieldReason(state, me, f), bed = { d: f.d, x: f.x, y: f.y, face: f.face, here: f.here, rock: false, p, reason, sel: { kind: "field", id: p.id, field: f.field, ...(f.here ? {} : { face: f.face }) } };
    if (!reason) { best = bed; break; }
    shut ??= bed;
  }
  // Stone also comes from clearing rock.
  if (raw === "Stone") {
    const cleared = new Set(state.surfaces[key]?.cleared ?? []);
    for (let y = 0; y < L.side; y++) for (let x = 0; x < L.side; x++) {
      if (L.ground(x, y) !== ROCK || cleared.has(y * L.side + x) || !knows.cell(x, y)) continue;
      const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
      if (!best || d < best.d) best = { d, x, y, face, here: true, rock: true, p, reason: null, sel: { kind: "rock", id: p.id, field: null, x, y } };
    }
  }
  best ??= shut;
  if (best) return { best };
  const where = `ON ${String(p.name).toUpperCase()}`;
  if (raw === "Stone") return { why: `NO STONE OR ROCK KNOWN ${where}` };
  return { why: `NO ${raw.toUpperCase()} KNOWN ${where}: ${faceScanned(state, me, name) ? "SCAN ANOTHER FACE" : "SCAN FOR IT"}` };
}

/**
 * The fields this browser has seen, by face (plan 72, Decision 6a): the state message carries the crew's seen cells
 * for the face the ship is on only, so a field seen on a face the ship has left is remembered here, per world, beside
 * the Go menu's recents. A scan is the sim's and needs no memory. storage: localStorage's getItem and setItem.
 * note(state, me, cell): the fields of the ship's face whose cell is seen (cell(x, y)) are added. has(key, i).
 */
export function createSeenFields(storage, key) {
  let mem = {};
  try { const m = JSON.parse(storage.getItem(key)); if (m && typeof m === "object" && !Array.isArray(m)) mem = m; } catch { /* none kept */ }
  return {
    note(state, me, cell) {
      const p = state && me && me.surface && !me.warp ? planetById(state, me.surface) : null;
      if (!p) return false;
      const face = me.face ?? homeFace(p), k = surfaceKey(p.id, face), had = mem[k] ?? [], now = had.slice();
      layoutOf(state, p, face).fields.forEach((fd, i) => { if (!now.includes(i) && cell(fd.x, fd.y)) now.push(i); });
      if (now.length === had.length) return false;
      mem[k] = now;
      try { storage.setItem(key, JSON.stringify(mem)); } catch { /* full or shut: kept for the page's life */ }
      return true;
    },
    has: (k, i) => !!mem[k]?.includes(i),
  };
}

/**
 * d: { state(), ship(), knows ({ field, cell }, as nearestBed takes), toast(text), send(msg), cue(id), show(best) (the
 * page leaves build mode and closes the windows; a bed of the ship's face is selected and brought into view),
 * harvest(best) (the order to clear a rock), navigate(hit) (the order to a field, which carries its face) }.
 */
export function createBeds(d) {
  const nearest = (name) => nearestBed(d.state(), d.ship(), name, d.knows);
  // A Materials row's Go button: the ship is sent to the nearest known bed (a field: go there and collect, over the
  // edges when it is on another face; a rock: harvest it), and the window closes so the view shows it. A ship that
  // cannot be sent is told why.
  function show(name) {
    const { best, why } = nearest(name);
    if (!best) { d.toast(`GO: ${why}`); return; }
    if (best.reason) { d.toast(`GO: ${best.reason}`); return; }
    d.show(best);
    if (best.rock) d.harvest(best);
    else d.navigate({ kind: "field", id: best.p.id, field: best.sel.field, ...(best.here ? {} : { face: best.face }) });
  }
  // A Materials row's Scan button (plan 47 as amended 2026-11-15): the Material sensor on the ship's face shows every
  // field of the item's raw there; once the scan is in the state, the nearest is shown as a tap on the row would.
  function scan(name) {
    const state = d.state(), me = d.ship(), why = me && state ? scanReason(state, me, name) : "NO SHIP";
    if (why) { d.toast(`SCAN: ${why}`); return; }
    d.send({ type: "scan", item: name }); d.cue("select");
    const raw = bedOf(name), id = me.surface, t0 = performance.now();
    const wait = () => {
      const st = d.state(), ship = d.ship(), p = st && ship ? planetById(st, id) : null;
      if (p && scannedOres(st, ship, p, ship.face ?? homeFace(p)).includes(raw)) { if (nearest(name).best) show(name); else d.toast(`SCAN: ${nearest(name).why}`); return; }
      if (performance.now() - t0 < 3000) setTimeout(wait, 100);
    };
    wait();
  }
  return { nearest, show, scan };
}
