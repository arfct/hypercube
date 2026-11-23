// Crews (plan 57): every ship is in one crew; a new world has a default crew at the home planet's
// landing site; ships arriving without an invite join it and share its bases, fog, standing and
// Data; a second crew (newCrew, for tests and the later message) has a home of its own; an invite
// moves a ship into a crew and to its landing site, cargo kept; the founder names the crew; the
// v20 to v21 migration folds an old world into one crew and runs twice without change.
// Usage: node scripts/crew-path.mjs
import * as S from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); };
const run = (state, seconds) => { for (let n = Math.round(seconds / S.DT); n > 0; n--) S.step(state, S.DT); };

const s = S.createWorld("crews", 0), home = S.homePlanet(s);
const crew = S.defaultCrew(s);
check(`a new world has one crew named for the home planet, at its landing site (${crew.name}, ${crew.home.body} face ${crew.home.face})`, s.crews.length === 1 && s.defaultCrew === crew.id && crew.name === home.name.toUpperCase() && crew.home.body === home.id && crew.members.length === 0 && crew.founder === null);
check("it knows the starter set and has no Data", crew.known.join() === S.STARTER_KNOWN.join() && crew.data === 0 && crew.firsts.length === 0);

const a = S.spawnShip(s, "ALPHA"), b = S.spawnShip(s, "BRAVO");
check("two ships arriving without invites are in the default crew; the first founded it", a.crew.crewId === crew.id && b.crew.crewId === crew.id && crew.members.join() === `${a.id},${b.id}` && crew.founder === a.id);
check("they are crewmates", S.crewmatesOf(s, a.id).has(b.id) && S.crewmatesOf(s, b.id).has(a.id));
check("both set down on the home planet", a.surface === home.id && b.surface === home.id);

// A base one founds belongs to the crew: the other builds there, closed or not.
check("Alpha founds a base", S.act(s, a, { type: "found" }) === null);
const base = s.structures.at(-1);
check("the base is the crew's", base.access.crew === crew.id && S.roleOf(base, b) === "owner");
check("Bravo closes it and still builds", S.act(s, b, { type: "open", structure: base.id, on: false }) === null && S.editRefusal(base, b) === null);

// Fog, standing and Data are per crew.
const key = S.surfaceKey(home.id, a.face), side = S.layoutOf(s, home, a.face).side;
run(s, 0.2);
check("what Alpha has seen, Bravo sees", S.revealedFor(s, a, key, side) === S.revealedFor(s, b, key, side) && S.revealedFor(s, a, key, side).length > 0);
crew.data = 500;
check("Data is pooled: Bravo learns the Thruster with Alpha's crew's Data", S.learn(s, b, "thruster") === null && crew.data === 350 && (S.researchNow(s, crew), S.isKnown(s, a, "thruster")));

// A second crew with a home on another body; an invite moves Bravo to it and its landing site.
const other = s.sectors[s.galaxy.home].planets.find((p) => p.id !== home.id);
const c = S.spawnShip(s, "CHARLIE");
const second = S.newCrew(s, "crew-2", "The Second", { sector: s.galaxy.home, body: other.id, face: S.homeFace(other), site: [40, 40] }, c);
check("a second crew holds its founder only, with the starter set and its own home", second.name === "THE SECOND" && second.members.join() === c.id && second.founder === c.id && !crew.members.includes(c.id) && second.known.length === S.STARTER_KNOWN.length);
check("its founder was set down at its landing site with cargo kept", c.surface === other.id && c.face === second.home.face && c.x === 40 && c.y === 40);
check("the two crews are not crewmates", !S.crewmatesOf(s, a.id).has(c.id));
const cBase = (S.act(s, c, { type: "found" }), s.structures.at(-1));
check("the second crew's base, closed, refuses the first crew", cBase.access.crew === second.id && S.act(s, c, { type: "open", structure: cBase.id, on: false }) === null && S.editRefusal(cBase, b) === `NOT CREW AT ${cBase.name}`);
b.items = { Stone: 5 };
check("joining by invite moves Bravo into the second crew, to its landing site, cargo kept", S.joinAsCrew(s, b, cBase) === null && b.crew.crewId === second.id && !crew.members.includes(b.id) && second.members.includes(b.id) && b.surface === other.id && b.items.Stone === 5);
check("he builds at its base now, and no longer at the old crew's when closed", S.editRefusal(cBase, b) === null && S.editRefusal(base, b) === `NOT CREW AT ${base.name}`);
check("he no longer sees the first crew's fog", S.revealedFor(s, b, key, side) !== S.revealedFor(s, a, key, side));

// The founder names the crew.
check("the founder renames the crew", S.act(s, a, { type: "crewname", text: " the  first crew " }) === null && crew.name === "THE FIRST CREW");
check("another member is refused", S.act(s, c, { type: "crewname", text: "X" }) === `ONLY ALPHA NAMES THE CREW` || S.act(s, b, { type: "crewname", text: "X" }) === "ONLY CHARLIE NAMES THE CREW");
check("a taken name is refused", S.act(s, c, { type: "crewname", text: "the first crew" }) === "THE FIRST CREW IS TAKEN");

// Standing at NPC bases is per crew.
const depot = s.structures.find((q) => S.isNpcBase(q));
S.noteStanding?.(s, depot, a);
s.trade.standing[depot.id] = { [crew.id]: 2 };
check("standing is keyed by crew", S.standingOf(s, depot.id, a.crew.crewId) === 2 && S.standingOf(s, depot.id, b.crew.crewId) === 0);

// The v20 to v21 migration: one crew for everyone, standing and fog unioned, the welded-once set known.
{
  const w = S.createWorld("old", 0), p = S.spawnShip(w, "P"), q = S.spawnShip(w, "Q");
  S.act(w, p, { type: "found" });
  const old = structuredClone(w);
  old.v = 20; delete old.crews; delete old.defaultCrew; for (const sh of old.ships) delete sh.crew;
  old.unlocked = ["furnace", "thruster"];
  for (const st of old.structures) if (st.access) { st.access = { owner: { id: p.id, name: "P" }, members: {}, open: true }; }
  old.trade.standing = { [depot.id]: { P: 2, Q: 3 } };
  const hk = S.surfaceKey(S.homePlanet(old).id, p.face);
  old.surfaces[hk] = { fields: [], revealed: { [p.id]: S.encodeBits(new Uint8Array([1, 0])), [q.id]: S.encodeBits(new Uint8Array([0, 2])) } };
  S.upgradeState(old);
  const dc = S.defaultCrew(old);
  check(`a v20 world loads with one crew holding every ship (v${old.v})`, old.v === s.v && old.crews.length === 1 && old.ships.every((sh) => sh.crew.crewId === dc.id) && dc.members.length === 2 && dc.founder === p.id);
  check("its bases are the crew's", old.structures.filter((st) => st.access).every((st) => st.access.crew === dc.id));
  check("standing takes the best of the ships'", old.trade.standing[depot.id][dc.id] === 3 && dc.standing[depot.id] === 3);
  check("fog is the union of the ships'", Object.keys(old.surfaces[hk].revealed).join() === dc.id && S.decodeBits(old.surfaces[hk].revealed[dc.id], 2).join() === "1,2");
  check("the welded-once set is known and dropped from the state", dc.known.includes("thruster") && old.unlocked === undefined);
  const once = JSON.stringify(old);
  S.upgradeState(old);
  check("a second load changes nothing", JSON.stringify(old) === once);
}

if (failures) { console.log(`${failures} crew check(s) failed`); process.exit(1); }
console.log("all crew checks passed");
