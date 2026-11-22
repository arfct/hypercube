// The beds of a material (plan 58 as amended 2026-11-15; moved from client/main.js for plan 72, Settled 4): where an
// item's raw can be had on the ground, and a Materials row's Scan and Go. nearestBed is pure, so
// scripts/beds-path.mjs runs it in Node; createBeds takes from the page what Scan and Go read and call.
import { bedOf, itemOf, planetById, homeFace, surfaceKey, layoutOf, scannedOres, scanReason, CELL_UNITS, ROCK } from "./sim/index.js";

// The nearest known bed of an item's raw on the face the ship is on: a field with ore left that the crew has seen or
// scanned for, or for Stone also a seen rock, whichever is nearer. seen(x, y): the crew's seen cells of that face as
// the client holds them (the fog bits of the state message). { best } or { why }.
export function nearestBed(state, me, name, seen) {
  const raw = bedOf(name), it = itemOf(name);
  if (!raw) return { why: it?.stage === "gas" ? "A CONDENSER DRAWS IT" : "MADE, NOT MINED" };
  const p = state && me && me.surface && !me.warp ? planetById(state, me.surface) : null;
  if (!p) return { why: "NOT ON A SURFACE" };
  const face = me.face ?? homeFace(p), key = surfaceKey(p.id, face), L = layoutOf(state, p, face);
  const scanned = scannedOres(state, me, p, face), left = state.surfaces[key]?.fields, sx = me.x / CELL_UNITS, sy = me.y / CELL_UNITS;
  let best = null;
  L.fields.forEach((fd, i) => {
    if (fd.ore !== raw || (left && left[i] <= 0) || !(scanned.includes(raw) || seen(fd.x, fd.y))) return;
    const d = Math.hypot(fd.x + 0.5 - sx, fd.y + 0.5 - sy);
    if (!best || d < best.d) best = { d, x: fd.x, y: fd.y, rock: false, p, sel: { kind: "field", id: p.id, field: i } };
  });
  // Stone also comes from clearing rock.
  if (raw === "Stone") {
    const cleared = new Set(state.surfaces[key]?.cleared ?? []);
    for (let y = 0; y < L.side; y++) for (let x = 0; x < L.side; x++) {
      if (L.ground(x, y) !== ROCK || cleared.has(y * L.side + x) || !seen(x, y)) continue;
      const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
      if (!best || d < best.d) best = { d, x, y, rock: true, p, sel: { kind: "rock", id: p.id, field: null, x, y } };
    }
  }
  return best ? { best } : { why: `NO ${raw.toUpperCase()} ${raw === "Stone" ? "OR ROCK " : ""}KNOWN ON THIS FACE${bedOf(name) && raw !== "Stone" ? ": SCAN FOR IT" : ""}` };
}

/**
 * d: { state(), ship(), seen(x, y) (the ship's face), toast(text), send(msg), cue(id), show(best) (the page leaves
 * build mode, closes the windows, selects the bed and brings it into view), harvest(best) (the order to clear a rock),
 * navigate(hit) (the order to a field) }.
 */
export function createBeds(d) {
  const nearest = (name) => nearestBed(d.state(), d.ship(), name, d.seen);
  // A Materials row's Go button: the nearest known bed is selected and the ship sent to it (a field: drive there and
  // collect; a rock: harvest it); the window closes so the view shows it.
  function show(name) {
    const { best, why } = nearest(name);
    if (!best) { d.toast(`GO: ${why}`); return; }
    d.show(best);
    if (best.rock) d.harvest(best);
    else d.navigate({ kind: "field", id: best.p.id, field: best.sel.field });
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
      if (p && scannedOres(st, ship, p, ship.face ?? homeFace(p)).includes(raw)) { show(name); return; }
      if (performance.now() - t0 < 3000) setTimeout(wait, 100);
    };
    wait();
  }
  return { nearest, show, scan };
}
