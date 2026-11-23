// Where the autopilot can be sent for a material (plan 72, workstream C, Decision 6a; client/beds.js): every field the
// crew knows on the body the ship is on, seen or scanned, on any face. The nearest known Copper field is found on a
// neighbouring face when the ship's has none; a field neither seen nor scanned is never returned; the order carries
// the face and the sim takes it; a rover is told why not; what a browser saw on a face it left is kept.
import * as S from "../client/sim/index.js";
import { isRevealed } from "../client/sim/fog.js";
import { knownFields, nearestBed, cellsFrom, faceScanned, fieldReason, createSeenFields, createBeds } from "../client/beds.js";

let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail === "" ? "" : ` (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`); if (!ok) failures++; };

const state = S.createWorld("beds", 0), ship = S.spawnShip(state, "ROVER");
state.sector = state.sectors[ship.sectorIndex];
const p = S.planetById(state, ship.surface), home = S.faceOf(ship, p), faces = S.facesOf(p.shape);
const who = S.crewOf(state, ship.id)?.id ?? ship.id;
// The crew's seen cells as the sim holds them (the page answers from the state's fog and its own memory).
const knows = { field: (face, i, fd) => isRevealed(state, ship, S.surfaceKey(p.id, face), S.layoutOf(state, p, face).side, fd.x, fd.y), cell: (x, y) => isRevealed(state, ship, S.surfaceKey(p.id, S.faceOf(ship, p)), S.layoutOf(state, p, S.faceOf(ship, p)).side, x, y) };
const near3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
// A face that shares an edge with the home face, and one that shares no corner with it.
const shared = (a, b) => faces[a].loop.filter((v) => faces[b].loop.some((w) => near3(v, w))).length;
const next = faces.findIndex((_, i) => i !== home && shared(i, home) === 2), far = faces.findIndex((_, i) => i !== home && shared(i, home) === 0);
const L0 = S.layoutOf(state, p, home), L1 = S.layoutOf(state, p, next);
const copper = L0.fields.map((fd, i) => ({ fd, i })).filter((q) => q.fd.ore === "Copper ore");
check("the home face has Copper fields and the face next to it has none", copper.length > 0 && !L1.fields.some((fd) => fd.ore === "Copper ore") && next >= 0 && far >= 0, { home, next, far, copper: copper.length });
const put = (face) => { const L = S.layoutOf(state, p, face), [x, y] = L.clearCell(Math.round(L.origin[0]), Math.round(L.origin[1])); Object.assign(ship, { face, x: (x + 0.5) * S.CELL_UNITS, y: (y + 0.5) * S.CELL_UNITS, speed: 0, order: null, queue: [] }); };
const start = { face: ship.face, x: ship.x, y: ship.y };

// Nothing seen, nothing scanned: nothing is known, on any face.
check("with nothing seen or scanned no field is known", knownFields(state, ship, knows).length === 0);
{ const r = nearestBed(state, ship, "Copper ore", knows);
  check("and no Copper bed is returned: the row says to scan for it", !r.best && r.why === `NO COPPER ORE KNOWN ON ${p.name.toUpperCase()}: SCAN FOR IT`, r.why); }
check("an item that is made has no bed", nearestBed(state, ship, "Alloy", knows).why === "MADE, NOT MINED" && nearestBed(state, { ...ship, surface: null }, "Copper ore", knows).why === "NOT ON A SURFACE");

// Seen: the rover stands by a Copper field of the home face, which reveals it to the crew.
{ const c = copper[0];
  Object.assign(ship, { x: (c.fd.x + 0.5) * S.CELL_UNITS, y: (c.fd.y + 0.5) * S.CELL_UNITS });
  check("standing on a Copper field the crew has seen it", S.seenBy(state, ship, p, home, c.fd.x, c.fd.y));
  const k = knownFields(state, ship, knows), all = faces.reduce((n, _, f) => n + S.layoutOf(state, p, f).fields.length, 0);
  check("every known field is one the crew has seen or scanned for, and most of the body's are not known", k.length > 0 && k.length < all && k.every((f) => S.scannedOres(state, ship, p, f.face).includes(f.ore) || knows.field(f.face, f.field, { x: f.x, y: f.y })), `${k.length} of ${all}`);
  check("known fields come nearest first, each with its distance on the map", k.every((f, i) => f.here && Math.abs(f.d - Math.hypot(f.x + 0.5 - ship.x / S.CELL_UNITS, f.y + 0.5 - ship.y / S.CELL_UNITS)) < 1e-9 && (i === 0 || k[i - 1].d <= f.d)));
  const r = nearestBed(state, ship, "Copper ore", knows);
  check("on its own face the bed is that field, with no face on the order's target", r.best && r.best.here && r.best.sel.field === c.i && r.best.sel.face === undefined && r.best.reason === null, r.best && { field: r.best.sel.field, reason: r.best.reason }); }

// The rover on the next face: its face has no Copper, and the field seen on the home face is the nearest known.
put(next);
const seenCopper = copper[0].i;
{ const r = nearestBed(state, ship, "Copper ore", knows), want = S.canGo(state, ship, { kind: "field", id: p.id, field: seenCopper, face: home });
  check("on the next face the nearest known Copper field is the one seen on the home face", r.best && !r.best.here && r.best.face === home && r.best.sel.field === seenCopper && r.best.sel.face === home, r.best ? { face: r.best.face, field: r.best.sel.field } : r.why);
  check("a rover cannot fly there: the bed carries canGo's reason", typeof want === "string" && r.best.reason === want, r.best.reason);
  const said = [], sent = [];
  createBeds({ state: () => state, ship: () => ship, knows, toast: (t) => said.push(t), send: () => {}, cue: () => {}, show: () => sent.push("show"), harvest: () => sent.push("harvest"), navigate: (h) => sent.push(h) }).show("Copper ore");
  check("Go tells the rover why not and sends nothing", said.join() === `GO: ${want}` && sent.length === 0, said);
  check("a field of the next face that was never seen or scanned for is never returned", !knownFields(state, ship, knows).some((f) => f.face === next) && !nearestBed(state, ship, "Zinc ore", knows).best); }

// Scanned: the home face scanned for Copper shows every Copper field there, through the fog.
{ S.surfaceStateOf(state, p, home).scans = { [who]: ["Copper ore"] };
  const k = knownFields(state, ship, knows, "Copper ore");
  check("a scan of the home face makes every Copper field there known from the next face", k.length === copper.length && k.every((f) => f.face === home && !f.here), k.map((f) => f.field));
  check("each at its distance through the solid, nearest first, and nearer than the face is wide twice over", k.every((f, i) => Math.abs(f.d - cellsFrom(state, ship, p, home, f.x + 0.5, f.y + 0.5)) < 1e-9 && f.d > 0 && f.d < 2 * (L0.side + L1.side) && (i === 0 || k[i - 1].d <= f.d)), k.map((f) => Math.round(f.d)));
  check("the next face is not scanned, the home face is", !faceScanned(state, ship, "Copper ore") && faceScanned(state, { ...ship, face: home }, "Copper ore"));
  // A field worked out is not a bed.
  const left = S.fieldsLeft(state, p, home), was = left[k[0].field];
  left[k[0].field] = 0;
  check("a field with no ore left is not known", !knownFields(state, ship, knows, "Copper ore").some((f) => f.field === k[0].field));
  left[k[0].field] = was; }
{ put(far);
  const a = knownFields(state, ship, knows, "Copper ore")[0].d; put(next);
  const b = knownFields(state, ship, knows, "Copper ore")[0].d;
  check("from a face that shares no corner with the home face the nearest Copper is farther than from the next face", a > b, { far: Math.round(a), next: Math.round(b) }); }

// A ship that flies: the same bed with no reason, and the order carries the face.
ship.pieces = S.defaultHull(ship.id, "thrusterMk3"); ship.items = { Carbon: S.FUEL_RESERVE, Propellant: S.FUEL_RESERVE };
{ const r = nearestBed(state, ship, "Copper ore", knows), said = [], sent = [];
  check("a ship that flies can be sent: no reason", r.best && r.best.face === home && r.best.reason === null && fieldReason(state, ship, { p, field: r.best.sel.field, face: home }) === null, r.best?.reason);
  createBeds({ state: () => state, ship: () => ship, knows, toast: (t) => said.push(t), send: () => {}, cue: () => {}, show: (b) => sent.push(b.here ? "here" : "away"), harvest: () => sent.push("harvest"), navigate: (h) => sent.push(h) }).show("Copper ore");
  const hit = sent[1];
  check("Go sends the ship to the field, and the hit carries the face", sent[0] === "away" && hit?.kind === "field" && hit.id === p.id && hit.field === r.best.sel.field && hit.face === home && said.length === 0, sent);
  const why = S.act(state, ship, { type: "order", kind: "scoop", target: hit.id, field: hit.field, face: hit.face });
  check("the sim takes the order with its face", why === null && ship.order?.kind === "scoop" && ship.order.field === hit.field && ship.order.face === home, why ?? { face: ship.order?.face });
  ship.order = null; ship.queue = [];
  // With a field of the same ore on the ship's own face too, the nearer one wins, whichever face it is on.
  S.surfaceStateOf(state, p, next).scans = { [who]: ["Quartz"] }; S.surfaceStateOf(state, p, home).scans[who].push("Quartz");
  const q = nearestBed(state, ship, "Quartz", knows), all = knownFields(state, ship, knows, "Quartz");
  check("with Quartz known on both faces the nearest known field is taken", q.best && q.best.sel.field === all[0].field && q.best.face === all[0].face && all.some((f) => f.here) && all.some((f) => !f.here), q.best && { face: q.best.face, d: Math.round(q.best.d) }); }

// What a browser saw: the fields seen on a face are kept when the ship leaves it.
{ const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const mem = createSeenFields(storage, "exo.go.test.seen"), key = S.surfaceKey(p.id, home);
  Object.assign(ship, start);
  const fd = copper[0].fd, first = mem.note(state, ship, (x, y) => x === fd.x && y === fd.y), again = mem.note(state, ship, (x, y) => x === fd.x && y === fd.y);
  check("a field whose cell is seen is noted once", first === true && again === false && mem.has(key, copper[0].i) && !mem.has(key, copper[0].i + 1) && !mem.has(S.surfaceKey(p.id, next), copper[0].i));
  put(next);
  check("noting on another face keeps the first", mem.note(state, ship, () => false) === false && mem.has(key, copper[0].i));
  check("and it is read back by the next page", createSeenFields(storage, "exo.go.test.seen").has(key, copper[0].i) && !createSeenFields(storage, "exo.go.other.seen").has(key, copper[0].i));
  // The page's answer: the fog for the ship's face, the memory for the others.
  S.surfaceStateOf(state, p, home).scans = {};
  const page = { cell: () => false, field: (face, i) => face !== S.faceOf(ship, p) && mem.has(S.surfaceKey(p.id, face), i) };
  const r = nearestBed(state, ship, "Copper ore", page);
  check("with no scan, the field this browser saw on the home face is still the bed from the next face", r.best && r.best.face === home && r.best.sel.field === copper[0].i, r.best ? r.best.sel : r.why); }

console.log(failures ? `${failures} failures` : "all bed checks pass");
if (failures) process.exitCode = 1;
