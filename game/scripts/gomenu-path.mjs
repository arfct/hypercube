// The Go menu's destination rows (plan 71, Proposed 2; client/gomenu.js goRows): a base of the crew in
// the ship's sector is pinned under Home, newest first, always listed: with an empty hold, at the
// base (greyed with canGo's reason), on another face, and after five newer destinations; it never
// takes a recent's place. An NPC base, a base closed to the ship and a base in another sector are not
// listed. Home, the recents and the detected fields are listed as before, only when reachable.
import { spawnFlyer } from "./flyer.mjs";
import * as S from "../client/sim/index.js";
import { goRows, crewBases, detectedFields } from "../client/gomenu.js";

let failures = 0;
const check = (label, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${typeof detail === "string" ? detail : JSON.stringify(detail)})` : ""}`); if (!ok) failures++; };
const pad = (id, x, y) => ({ id, x, y, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ROVER" });

const state = S.createWorld("gomenu", 0), ship = S.spawnShip(state, "ROVER");
state.sector = state.sectors[ship.sectorIndex];
const p = S.planetById(state, ship.surface), face = S.faceOf(ship, p);
const rows = (opts) => goRows(state, ship, opts), baseRows = (opts) => rows(opts).filter((r) => r.base);
const go = (s) => S.canGo(state, ship, { kind: "structure", id: s.id });
const npc = state.structures.find((s) => S.isNpcBase(s));

check("the world has an NPC base in the ship's sector", !!npc && S.sectorIndexOfStructure(state, npc) === ship.sectorIndex, npc?.id);
check("before a base is founded no base is listed, and the NPC base is not", baseRows().length === 0 && crewBases(state, ship).length === 0);

check("the rover founds a base", S.found(state, ship) === null);
const base = state.structures.at(-1), name = base.name.toUpperCase();
const [cx, cy] = S.baseCentre(base), R = S.baseRadius(base), there = { x: ship.x, y: ship.y };
const park = (cells) => { ship.x = cx * S.CELL_UNITS; ship.y = (cy + R + cells) * S.CELL_UNITS; };

// From the moment it is founded: the ship stands in its area, so the row is greyed with the reason.
{ const r = baseRows();
  check("the base is listed from the moment it is founded", r.length === 1 && r[0].id === base.id && r[0].name === base.name, r);
  check("standing in its area the row is greyed: already at it", r[0].reason === `ALREADY AT ${name}` && r[0].reason === go(base), r[0].reason); }

// Away from it, with an empty hold: Haul is refused, the base is still a destination.
park(6);
{ const r = baseRows();
  check("the hold is empty, so Haul is refused", S.cargoOf(ship) === 0 && S.canHaul(state, ship) !== null, S.canHaul(state, ship));
  check("with an empty hold the base is listed, and the ship can go", r.length === 1 && r[0].id === base.id && r[0].reason === null, r);
  check("on the home planet Home is hidden, so the base is the first row", rows()[0]?.base === true && !rows().some((x) => x.home), rows().map((x) => x.kind));
  check("the order the row sends is accepted", S.act(state, ship, { type: "order", kind: "go", target: base.id }) === null && ship.order?.target === base.id);
  ship.order = null; ship.queue = []; }

// After five newer destinations: the recents are full and the base is still there, taking none of their places.
{ const fields = detectedFields(state, ship, 99), layout = S.layoutOf(state, p, face);
  const recents = layout.fields.map((_, i) => ({ kind: "field", id: p.id, field: i })).filter((r) => !S.canGo(state, ship, r)).slice(0, 5);
  check("five reachable fields stand in for five newer destinations", recents.length === 5, `${recents.length} of ${layout.fields.length} fields, ${fields.length} detected`);
  const r = rows({ recents, limit: 5 }), listed = r.filter((x) => !x.base && !x.home);
  check("after five newer destinations the base is still listed, first", r[0]?.base === true && r[0].id === base.id, r.map((x) => `${x.kind}:${x.field ?? x.id}`));
  check("and every one of the five recents is still listed after it, in order", recents.every((q, i) => listed[i] && listed[i].kind === "field" && listed[i].field === q.field), listed.map((x) => x.field));
  check("a base stored among the recents by an older client is not listed twice", rows({ recents: [{ kind: "structure", id: base.id, field: null }, ...recents] }).filter((x) => x.id === base.id).length === 1); }

// At the base: parked on its pad, the row is greyed with the reason.
base.pieces.push(pad("gopad", 14, 10));
{ Object.assign(ship, there);
  const why = S.act(state, ship, { type: "dock" }), r = baseRows();
  check("parked on its pad the base is listed, greyed: parked at it", ship.pad?.structure === base.id && r.length === 1 && r[0].reason === `PARKED AT ${name}`, why ?? r[0]?.reason);
  S.act(state, ship, { type: "undock" }); park(6); }

// On another face of the base's body: listed; a rover cannot cross, so greyed with canGo's reason; a flyer can.
{ const other = S.facesOf(p.shape).map((_, i) => i).find((i) => i !== face);
  ship.face = other;
  const r = baseRows();
  check("on another face the base is listed", r.length === 1 && r[0].id === base.id, r);
  check("a rover cannot cross, so the row carries canGo's reason", typeof r[0].reason === "string" && r[0].reason === go(base), r[0].reason);
  ship.face = face; }
{ const flyer = spawnFlyer(state, "FLYER"), { pos, vel } = S.planetAt(p, state.t);
  Object.assign(flyer, { holding: p.id, x: pos.x + S.spaceRadius(p) * 0.5, y: pos.y, vx: vel.x, vy: vel.y });
  flyer.crew = ship.crew;
  const r = goRows(state, flyer, {});
  check("holding over the planet, a crewmate's flyer lists the base and can go", r.filter((x) => x.base).length === 1 && r.find((x) => x.base).reason === null, r.find((x) => x.base)?.reason);
  // Off the home planet Home is listed, and the base sits right under it.
  const home = r.findIndex((x) => x.home), at = r.findIndex((x) => x.base);
  check("the base sits right under Home when Home is listed, else first", home >= 0 ? at === home + 1 && home === 0 : at === 0, r.map((x) => x.kind));
  // In another sector the home base is not a destination of this menu.
  const g = S.galaxyOf(state.seed, state.galaxy.count), far = S.neighboursOf(g, flyer.sectorIndex)[0], was = flyer.sectorIndex;
  flyer.sectorIndex = far;
  check("from another sector the base is not listed", crewBases(state, flyer).length === 0);
  flyer.sectorIndex = was;
  state.ships.splice(state.ships.indexOf(flyer), 1); }

// Newest first; a base closed to the ship is not listed; the NPC base never is.
{ const second = { ...structuredClone(base), id: "t-second", name: "ROVER.1", foundedAt: base.foundedAt + 10 };
  state.structures.push(second);
  check("two bases are listed newest first", baseRows().map((r) => r.id).join() === `${second.id},${base.id}`, baseRows().map((r) => r.id));
  second.access = { crew: "crew-other", members: {}, open: false };
  check("a base closed to the ship is not listed", baseRows().map((r) => r.id).join() === base.id);
  state.structures.splice(state.structures.indexOf(second), 1); }
check("the NPC base is never listed", !rows().some((r) => r.id === npc.id) && !crewBases(state, ship).some((s) => s.id === npc.id));
check("with no ship there are no rows to go to", goRows(state, null, {}).length === 0);
Object.assign(ship, there);

console.log(failures ? `${failures} failures` : "all Go menu checks pass");
if (failures) process.exitCode = 1;
