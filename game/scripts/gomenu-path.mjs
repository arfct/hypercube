// The Go menu's destination rows (plan 71, Proposed 2, as amended by plan 72, Decision 6a; client/gomenu.js): the
// first line says where the ship is; under Home, the last five bases the ship visited and the last five fields it
// entered, newest first, kept by the client; a base visited is listed whatever the cargo, greyed with canGo's reason
// when the ship cannot go; a field on another face of the body is listed for a ship that flies and greyed for a rover.
// A base never visited is not listed (this replaces plan 71's row for every crew base). Home and the other recents
// are listed only when reachable.
import { spawnFlyer } from "./flyer.mjs";
import * as S from "../client/sim/index.js";
import { goRows, detectedFields, whereLine, fieldAt, baseAt, createGoLists } from "../client/gomenu.js";

let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${typeof detail === "string" ? detail : JSON.stringify(detail)})` : ""}`); if (!ok) failures++; };
const pad = (id, x, y) => ({ id, x, y, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ROVER" });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

const state = S.createWorld("gomenu", 0), ship = S.spawnShip(state, "ROVER");
state.sector = state.sectors[ship.sectorIndex];
const p = S.planetById(state, ship.surface), face = S.faceOf(ship, p), layout = S.layoutOf(state, p, face);
const storage = memory(), lists = createGoLists(storage, "exo.go.test.visited", 5);
const rows = (opts = {}) => goRows(state, ship, { fields: lists.fields, bases: lists.bases, ...opts }), baseRows = (opts) => rows(opts).filter((r) => r.base);
const go = (s) => S.canGo(state, ship, { kind: "structure", id: s.id });
const npc = state.structures.find((s) => S.isNpcBase(s));
const who = S.crewOf(state, ship.id)?.id ?? ship.id;
const at = (fd) => Object.assign(ship, { x: (fd.x + 0.5) * S.CELL_UNITS, y: (fd.y + 0.5) * S.CELL_UNITS });

// The first line: where the ship is.
check("the first line names the body and the face", whereLine(state, ship) === `AT ${p.name.toUpperCase()}, FACE ${S.faceNumeral(face)}`, whereLine(state, ship));
check("on another face it names that face", whereLine(state, { ...ship, face: face + 1 }) === `AT ${p.name.toUpperCase()}, FACE ${S.faceNumeral(face + 1)}`);
check("holding over a body it says so, and in a lane", whereLine(state, { ...ship, surface: null, holding: p.id }) === `AT ${p.name.toUpperCase()}, IN ORBIT` && whereLine(state, { ...ship, warp: { to: 1 } }) === "IN THE LANE" && /^IN \S/.test(whereLine(state, { ...ship, surface: null, holding: null })), whereLine(state, { ...ship, surface: null, holding: null }));
check("with no ship there is no line", whereLine(state, null) === "");

check("the world has an NPC base in the ship's sector", !!npc && S.sectorIndexOfStructure(state, npc) === ship.sectorIndex, npc?.id);
check("before a base is founded or visited no base is listed, and the NPC base is not", lists.note(state, ship) === false && baseRows().length === 0 && baseAt(state, ship) === null);

check("the rover founds a base", S.found(state, ship) === null);
const base = state.structures.at(-1), name = base.name.toUpperCase();
const [cx, cy] = S.baseCentre(base), R = S.baseRadius(base), there = { x: ship.x, y: ship.y };
const park = (cells) => { ship.x = cx * S.CELL_UNITS; ship.y = (cy + R + cells) * S.CELL_UNITS; };

// From the moment it is founded the ship stands in its area: that is a visit, and the row is greyed with the reason.
{ check("standing in the base's area is a visit, noted once", baseAt(state, ship) === base.id && lists.note(state, ship) === true && lists.note(state, ship) === false && lists.bases.join() === base.id, lists.bases);
  const r = baseRows();
  check("the base is listed from the moment it is founded", r.length === 1 && r[0].id === base.id && r[0].name === base.name, r);
  check("standing in its area the row is greyed: already at it", r[0].reason === `ALREADY AT ${name}` && r[0].reason === go(base), r[0].reason); }

// Away from it, with an empty hold: Haul is refused, the base is still a destination.
park(6);
{ const r = baseRows();
  check("away from it nothing new is noted", baseAt(state, ship) === null && lists.note(state, ship) === false);
  check("the hold is empty, so Haul is refused", S.cargoOf(ship) === 0 && S.canHaul(state, ship) !== null, S.canHaul(state, ship));
  check("with an empty hold the base is listed, and the ship can go", r.length === 1 && r[0].id === base.id && r[0].reason === null, r);
  check("on the home planet Home is hidden, so the base is the first row", rows()[0]?.base === true && !rows().some((x) => x.home), rows().map((x) => x.kind));
  check("the order the row sends is accepted", S.act(state, ship, { type: "order", kind: "go", target: base.id }) === null && ship.order?.target === base.id);
  ship.order = null; ship.queue = []; }

// After five newer destinations: the recents are full and the base is still there, taking none of their places.
{ const recents = layout.fields.map((_, i) => ({ kind: "field", id: p.id, field: i })).filter((r) => !S.canGo(state, ship, r)).slice(0, 5);
  check("five reachable fields stand in for five newer destinations", recents.length === 5, `${recents.length} of ${layout.fields.length} fields`);
  const r = rows({ recents, limit: 5 }), listed = r.filter((x) => !x.base && !x.home);
  check("after five newer destinations the base is still listed, first", r[0]?.base === true && r[0].id === base.id, r.map((x) => `${x.kind}:${x.field ?? x.id}`));
  check("and every one of the five recents is still listed after it, in order, on the ship's face", recents.every((q, i) => listed[i] && listed[i].kind === "field" && listed[i].field === q.field && listed[i].face === face && !listed[i].away && listed[i].reason === null), listed.map((x) => x.field));
  check("a base stored among the recents by an older client is not listed twice", rows({ recents: [{ kind: "structure", id: base.id, field: null }, ...recents] }).filter((x) => x.id === base.id).length === 1);
  check("a recent listed twice, with and without its face, is one row", rows({ recents: [recents[0], { ...recents[0], face }] }).filter((x) => x.kind === "field" && x.field === recents[0].field).length === 1); }

// At the base: parked on its pad, the row is greyed with the reason.
base.pieces.push(pad("gopad", 14, 10));
{ Object.assign(ship, there);
  const why = S.act(state, ship, { type: "dock" }), r = baseRows();
  check("parked on its pad the base is listed, greyed: parked at it", ship.pad?.structure === base.id && baseAt(state, ship) === base.id && r.length === 1 && r[0].reason === `PARKED AT ${name}`, why ?? r[0]?.reason);
  S.act(state, ship, { type: "undock" }); park(6); }

// On another face of the base's body: listed; a rover cannot cross, so greyed with canGo's reason.
const other = S.facesOf(p.shape).map((_, i) => i).find((i) => i !== face);
{ ship.face = other;
  const r = baseRows();
  check("on another face the base is listed", r.length === 1 && r[0].id === base.id, r);
  check("a rover cannot cross, so the row carries canGo's reason", typeof r[0].reason === "string" && r[0].reason === go(base), r[0].reason);
  ship.face = face; }

// A base is listed for the ship that visited it, not for every ship of the crew (plan 72 replaces plan 71's rows).
{ const flyer = spawnFlyer(state, "FLYER"), { pos, vel } = S.planetAt(p, state.t), mine = createGoLists(memory(), "k", 5);
  Object.assign(flyer, { holding: p.id, x: pos.x + S.spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y });
  flyer.crew = ship.crew;
  check("a crewmate that never visited the base does not list it", mine.note(state, flyer) === false && goRows(state, flyer, { fields: mine.fields, bases: mine.bases }).filter((x) => x.base).length === 0);
  // With the rover's lists (one browser, one ship), holding over the planet it can go.
  const r = goRows(state, flyer, { bases: lists.bases });
  check("holding over the planet, a ship that visited the base lists it and can go", r.filter((x) => x.base).length === 1 && r.find((x) => x.base).reason === null, r.find((x) => x.base)?.reason);
  const home = r.findIndex((x) => x.home), where = r.findIndex((x) => x.base);
  check("the base sits right under Home when Home is listed, else first", home >= 0 ? where === home + 1 && home === 0 : where === 0, r.map((x) => x.kind));
  const g = S.galaxyOf(state.seed, state.galaxy.count), farS = S.neighboursOf(g, flyer.sectorIndex)[0], was = flyer.sectorIndex;
  flyer.sectorIndex = farS;
  check("from another sector the base is not listed", goRows(state, flyer, { bases: lists.bases }).filter((x) => x.base).length === 0);
  flyer.sectorIndex = was;
  state.ships.splice(state.ships.indexOf(flyer), 1); }

// Newest visit first, five at most; the NPC base is listed once visited, never before.
{ const more = [1, 2, 3, 4, 5].map((n) => ({ ...structuredClone(base), id: `t-${n}`, name: `ROVER.${n}`, foundedAt: base.foundedAt - n }));
  state.structures.push(...more);
  check("bases not visited are not listed", baseRows().map((r) => r.id).join() === base.id);
  const l = createGoLists(memory(), "k", 5), visit = (id) => l.note(state, { ...ship, pad: { structure: id } });
  visit(base.id); for (const s of more) visit(s.id);
  check("six visits keep the last five, newest first", l.bases.join() === "t-5,t-4,t-3,t-2,t-1", l.bases);
  visit("t-2");
  check("a base visited again moves to the top and is kept once", l.bases.join() === "t-2,t-5,t-4,t-3,t-1", l.bases);
  check("the rows follow the visits, newest first", goRows(state, ship, { bases: l.bases }).filter((r) => r.base).map((r) => r.id).join() === "t-2,t-5,t-4,t-3,t-1");
  state.structures.splice(state.structures.length - more.length, more.length);
  check("a visited base that no longer stands is not listed", goRows(state, ship, { bases: l.bases }).filter((r) => r.base).length === 0);
  check("the NPC base is not listed until visited", !rows().some((r) => r.id === npc.id));
  check("and is listed once visited", goRows(state, ship, { bases: [npc.id] }).some((r) => r.base && r.id === npc.id)); }

// The fields the ship entered: newest first, five at most, kept across pages.
{ const fl = layout.fields.map((fd, i) => ({ fd, i })).slice(0, 6);
  Object.assign(ship, there);
  check("off every field nothing is entered", fl.every(({ fd }) => Math.hypot(ship.x / S.CELL_UNITS - fd.x - 0.5, ship.y / S.CELL_UNITS - fd.y - 0.5) > fd.r) ? fieldAt(state, ship) === null : true);
  for (const { fd } of fl) { at(fd); lists.note(state, ship); }
  check("the ship on a field has entered it", fieldAt(state, ship)?.field === fl[5].i && fieldAt(state, ship).face === face && fieldAt(state, ship).id === p.id, fieldAt(state, ship));
  check("six fields entered keep the last five, newest first, each with its face", lists.fields.map((f) => f.field).join() === fl.slice(1).reverse().map((q) => q.i).join() && lists.fields.every((f) => f.face === face && f.id === p.id && f.kind === "field"), lists.fields.map((f) => f.field));
  check("standing on it again notes nothing", lists.note(state, ship) === false);
  park(6);
  const r = rows(), fr = r.filter((x) => x.kind === "field");
  check("the fields entered are listed under the bases, newest first", r[0].base && fr.slice(0, 5).map((x) => x.field).join() === lists.fields.map((f) => f.field).join() && fr.slice(0, 5).every((x) => !x.away && x.reason === null), r.map((x) => `${x.kind}:${x.field ?? x.id}`));
  const again = createGoLists(storage, "exo.go.test.visited", 5);
  check("both lists are read back by the next page", again.bases.join() === lists.bases.join() && JSON.stringify(again.fields) === JSON.stringify(lists.fields) && createGoLists(storage, "exo.go.other.visited", 5).bases.length === 0);
  // A field entered that is worked out is gone; with the hold full it stays, greyed with the reason.
  const left = S.fieldsLeft(state, p, face), was = left[lists.fields[0].field];
  left[lists.fields[0].field] = 0;
  check("a field entered and since worked out is not listed", !rows().some((x) => x.kind === "field" && x.field === lists.fields[0].field));
  left[lists.fields[0].field] = was;
  const kept = ship.items; ship.items = { Stone: S.shipCap(ship) };
  check("with the hold full a field entered stays, greyed: cargo full", rows().filter((x) => x.kind === "field").length === 5 && rows().filter((x) => x.kind === "field").every((x) => x.reason === "CARGO FULL"), rows().filter((x) => x.kind === "field").map((x) => x.reason));
  ship.items = kept;
  check("from orbit the fields of the body below are not listed", goRows(state, { ...ship, surface: null, holding: p.id }, { fields: lists.fields }).every((x) => x.kind !== "field")); }

// A field on another face of the body: listed, naming its face; greyed for a rover, open to a ship that flies.
{ ship.face = other; const Lo = S.layoutOf(state, p, other), [x, y] = Lo.clearCell(Math.round(Lo.origin[0]), Math.round(Lo.origin[1]));
  Object.assign(ship, { x: (x + 0.5) * S.CELL_UNITS, y: (y + 0.5) * S.CELL_UNITS });
  const r = rows().filter((q) => q.kind === "field"), want = S.canGo(state, ship, { kind: "field", id: p.id, field: lists.fields[0].field, face });
  check("from another face the fields entered are listed with their face", r.length === 5 && r.every((q) => q.away && q.face === face), r.map((q) => [q.field, q.face]));
  check("greyed for a rover with canGo's reason", typeof want === "string" && r.every((q) => q.reason === want), want);
  // Detected: the body's faces scanned. The ship's own face lists its nearest; another face the nearest of each ore.
  S.surfaceStateOf(state, p, face).scans = { [who]: ["Copper ore", "Iron ore"] };
  S.surfaceStateOf(state, p, other).scans = { [who]: ["Zinc ore"] };
  const d = detectedFields(state, ship, 5, { field: () => false, cell: () => false });
  const here = d.filter((q) => q.face === other), away = d.filter((q) => q.face === face);
  check("the fields scanned for on the ship's face are detected", here.length > 0 && here.every((q) => Lo.fields[q.field].ore === "Zinc ore"), here.map((q) => q.field));
  check("on another face the nearest of each ore scanned for is detected, once an ore", away.map((q) => layout.fields[q.field].ore).sort().join() === "Copper ore,Iron ore", away.map((q) => layout.fields[q.field].ore));
  const all = goRows(state, ship, { knows: { field: () => false, cell: () => false } }).filter((q) => q.kind === "field");
  check("a rover lists the detected fields of the other face greyed, and those of its own face open", all.filter((q) => q.away).length === 2 && all.filter((q) => q.away).every((q) => q.reason === want) && all.filter((q) => !q.away).length === here.length && all.filter((q) => !q.away).every((q) => q.reason === null), all.map((q) => [q.field, q.face, q.reason]));
  check("with nothing seen or scanned nothing is detected", (() => { S.surfaceStateOf(state, p, face).scans = {}; S.surfaceStateOf(state, p, other).scans = {}; const none = detectedFields(state, ship, 5, { field: () => false, cell: () => false }).length === 0; S.surfaceStateOf(state, p, face).scans = { [who]: ["Copper ore", "Iron ore"] }; return none; })());
  // A ship that flies.
  ship.pieces = S.defaultHull(ship.id, "thrusterMk3"); ship.items = { Carbon: S.FUEL_RESERVE, Propellant: S.FUEL_RESERVE };
  const f = rows({ knows: { field: () => false, cell: () => false } }).filter((q) => q.kind === "field" && q.away);
  check("a ship that flies lists the fields of another face open", f.length >= 5 && f.every((q) => q.reason === null && q.face === face), f.map((q) => q.reason));
  const why = S.act(state, ship, { type: "order", kind: "scoop", target: f[0].id, field: f[0].field, face: f[0].face });
  check("and the order its row sends, with the face, is accepted", why === null && ship.order?.face === face && ship.order.field === f[0].field, why);
  ship.order = null; ship.queue = []; ship.face = face; }

check("with no ship there are no rows to go to", goRows(state, null, {}).length === 0);
console.log(failures ? `${failures} failures` : "all Go menu checks pass");
if (failures) process.exitCode = 1;
