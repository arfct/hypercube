// Moons (plan 18, exit test): deterministic per seed, inside their planet's space, a stored world
// gains them without anything moving, and the landing rule: from a planet's space the planet, its
// moons and its orbital bases' pads are destinations; from anywhere else none of them is.
// Usage: node scripts/moons-path.mjs
import { spawnFlyer, flyer } from "./flyer.mjs";
import { trackOf, createWorld, spawnShip, step, act, found, giveOrder, upgradeState, planetAt, spaceRadius, layoutOf, landTargets, canLand, landingFace, canGo, TYPE_ORES, HOME_MOON_ORES, HOLD_RADII, meanFaceArea, DT } from "../client/sim/index.js";
import { pathOf } from "../client/view-state.js";
import { barActions, landTarget } from "../client/actions.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}`); };
const home = (s) => s.sectors[s.galaxy.home];

// Determinism, placement, the moon surface.
{
  const a = createWorld("moons", 0), b = createWorld("moons", 0), c = createWorld("other moons", 0);
  const ma = home(a).moons, mb = home(b).moons, mc = home(c).moons;
  check(`the same seed gives the same ${ma.length} moons`, ma.length > 0 && JSON.stringify(ma) === JSON.stringify(mb));
  check("another seed gives other moons", JSON.stringify(ma.map((m) => [m.id, m.radius])) !== JSON.stringify(mc.map((m) => [m.id, m.radius])));
  let inside = true, counts = true, terran = true;
  for (const seed of ["moons", "other moons", "alpha", "beta", "gamma", "delta"]) {
    const s = createWorld(seed, 0), sec = home(s);
    for (const p of sec.planets) {
      const own = sec.moons.filter((m) => m.parent === p.id);
      if (own.length > 2 || (p === sec.planets.at(-1) && !own.length)) counts = false;
      if (own.length && layoutOf(s, p).type === "terran" && own[0].ground !== "moon terran") terran = false;
      for (const m of own) for (let t = 0; t < 6e5; t += 3001) { const pp = planetAt(p, t).pos, mp = planetAt(m, t).pos; if (Math.hypot(pp.x - mp.x, pp.y - mp.y) + m.radius > spaceRadius(p)) inside = false; }
    }
  }
  check("zero to two moons a planet, at least one at the planet nearest the rim", counts);
  check("every moon stays inside its planet's space", inside);
  check("a terran planet's first moon is a terran moon", terran);
  const m = ma[0], L = layoutOf(a, m), ores = new Set(L.fields.map((f) => f.ore));
  // Plan 54: a moon's mean face holds 4,096 to 16,384 cells by its radius.
  const cells = meanFaceArea(m.shape) * L.scale * L.scale;
  check(`a moon's face holds 4,096 to 16,384 cells (${Math.round(cells)}) with its moon ores and no Resin (${[...ores].join(", ")})`, cells >= 4095 && cells <= 16385 && (m.homeMoon ? HOME_MOON_ORES : TYPE_ORES[m.ground]).every((o) => ores.has(o)) && !ores.has("Resin"));
}

// A stored world from before moons: nothing moves, the moons arrive.
{
  const s = createWorld("stored", 0), ship = spawnFlyer(s, "OLD"), p = home(s).planets[0];
  s.t = 12345; ship.landed = null; ship.holding = p.id; const { pos } = planetAt(p, s.t); ship.x = pos.x + p.radius * HOLD_RADII; ship.y = pos.y;
  found(s, ship);
  const fresh = home(s).moons;
  const old = structuredClone(s); delete home(old).moons; old.v = 10; for (const sh of old.ships) for (const q of sh.pieces) { q.x -= 4; q.y -= 4; } // stored on the 5-cell ship grid
  upgradeState(old);
  const same = (k) => JSON.stringify(home(old)[k]) === JSON.stringify(home(s)[k]);
  check("an old world keeps its planets, rim, ships and bases", same("planets") && same("rim") && JSON.stringify(old.ships) === JSON.stringify(s.ships) && JSON.stringify(old.structures) === JSON.stringify(s.structures));
  check(`and gains the moons a new world has (${home(old).moons.length}), at v${old.v}`, JSON.stringify(home(old).moons) === JSON.stringify(fresh) && old.v >= 11);
}

// Landing within a planet's space.
function holding(seed) {
  const s = createWorld(seed, 0), sec = home(s), m = sec.moons[0], p = sec.planets.find((q) => q.id === m.parent), ship = spawnFlyer(s, "ALPHA");
  const { pos, vel } = planetAt(p, s.t);
  Object.assign(ship, { landed: null, holding: p.id, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y });
  return { s, sec, m, p, ship };
}
{
  const { s, m, p, ship } = holding("moons");
  check(`in ${p.name}'s space the destinations are the planet and its moons (${landTargets(s, ship).join(", ")})`, landTargets(s, ship)[0] === p.id && landTargets(s, ship).includes(m.id));
  check(`Go to ${m.name} there says to land`, canGo(s, ship, { kind: "planet", id: m.id }) === `ALREADY IN ${p.name.toUpperCase()}'S SPACE: LAND`);
  const r = act(s, ship, { type: "land", on: true, target: m.id });
  check(`Land on ${m.name} puts the ship on its surface (${r ?? "accepted"})`, r === null && ship.surface === m.id && ship.holding === null && ship.x < layoutOf(s, m, ship.face).side * 256);
  s.goals.tracks[trackOf(s, ship)] = { orbit: 0 }; // it flew here: its track has reached orbit, so the path runs out to the galaxy
  // On a surface the surface tier zooms to the vehicle, so the ship tier is off the path (plan 59's amendment).
  check("the path on a moon's surface is galaxy, system, the planet's orbit, the moon's surface", pathOf({ state: { ...s, sector: home(s) }, me: ship, view: {} }).map((t) => `${t.kind}:${t.id ?? ""}`).join(" ") === `galaxy: system: planet:${p.id} surface:${m.id}`);
  check("Found on the moon makes a surface base on the moon", act(s, ship, { type: "found" }) === null && s.structures.at(-1).planet === m.id && s.structures.at(-1).plane === "surface");
  const field = layoutOf(s, m, ship.face).fields.findIndex((f) => f.kind === "primary");
  check("a scoop order on a moon field is accepted", giveOrder(s, ship, { kind: "scoop", target: m.id, field }) === null);
  const ore = layoutOf(s, m, ship.face).fields[field].ore;
  for (let i = 0; i < 6000 && !ship.items[ore]; i++) step(s, DT);
  check(`scooping there fills the hold with the moon's ore (${JSON.stringify(ship.items)})`, (ship.items[ore] ?? 0) >= 1);
  ship.order = null;
  check("Launch from the moon holds in its planet's space", act(s, ship, { type: "land", on: false }) === null && ship.surface === null && ship.holding === p.id);
}
{
  const { s, sec, m, p, ship } = holding("moons");
  const other = sec.planets.find((q) => q.id !== p.id), { pos } = planetAt(other, s.t);
  Object.assign(ship, { holding: other.id, x: pos.x + other.radius * HOLD_RADII, y: pos.y });
  const why = `FLY INTO ${p.name.toUpperCase()}'S SPACE TO LAND ON ${m.name.toUpperCase()}`;
  check(`from ${other.name}'s space Land on ${m.name} is refused: ${canLand(s, ship, m.id)}`, act(s, ship, { type: "land", on: true, target: m.id }) === why && ship.surface === null);
  Object.assign(ship, { holding: null, x: 0, y: sec.rim.y });
  check("from open space too", act(s, ship, { type: "land", on: true, target: m.id }) === why && !landTargets(s, ship).length);
  const rover = spawnFlyer(s, "BETA"); rover.surface = other.id;
  check("and from a surface", act(s, rover, { type: "land", on: true, target: m.id }) === "ALREADY ON THE SURFACE" && rover.surface !== m.id);
  const go = giveOrder(s, ship, { kind: "go", target: m.id });
  check("Go to a moon from elsewhere flies to its planet's space", go === null && ship.order.target === p.id);
  // #178: a Go to a moon ends in the planet's space, where a bare Land used to come down on the planet.
  for (let i = 0; i < 400000 && ship.order; i++) step(s, DT);
  check(`the Go to ${m.name} ends holding in ${p.name}'s space`, ship.holding === p.id && !ship.order);
  check("a bare Land there targets the planet", landTarget(s, ship, null) === p.id);
  check(`Land follows the moon the Go named (${landTarget(s, ship, null, m.id)})`, landTarget(s, ship, null, m.id) === m.id);
  const view = { level: "planet", focusId: p.id, selection: null, editing: false, pilotOn: false, landIntent: m.id };
  const land = barActions({ ...s, sector: home(s) }, ship, view).find((a) => a.id === "descend");
  check(`the bar's Land reads "${land.label}" and sends the moon`, land.msg.target === m.id && /^Land on .*, face [IVXLC]+$/.test(land.label));
  const face = landingFace(s, ship, m.id);
  check(`the face it names (${face}) is the face the landing comes down on`, Number.isInteger(face) && (() => { const t = structuredClone(s), sh = t.ships.find((q) => q.id === ship.id); return act(t, sh, { type: "land", on: true, target: m.id }) === null && sh.surface === m.id && sh.face === face; })());
  check("it comes down on the moon, never its planet", (() => { const t = structuredClone(s), sh = t.ships.find((q) => q.id === ship.id); act(t, sh, { type: "land", on: true, target: m.id }); return sh.surface === m.id; })());
}
{
  const { s, p, ship } = holding("moons");
  found(s, ship);
  const base = s.structures.at(-1);
  base.pieces.push({ id: "pad1", x: 2, y: 2, z: 0, kind: "flat", block: "pad", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: "ALPHA" });
  check(`an orbital base's pad is a destination in ${p.name}'s space`, landTargets(s, ship).includes(base.id));
  check("Land on the base sets down on its pad", act(s, ship, { type: "land", on: true, target: base.id }) === null && ship.pad && ship.pad.structure === base.id && ship.holding === p.id);
  check("from the pad, Land on the planet descends", act(s, ship, { type: "land", on: true, target: p.id }) === null && ship.surface === p.id && ship.pad === null);
}
console.log(failures ? `${failures} failure(s)` : "moons hold");
process.exitCode = failures ? 1 : 0;
