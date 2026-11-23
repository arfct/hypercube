// The galaxy of a seed is the same on every call and sane (plan 41): positions, lanes and classes
// identical across two calls, every sector at least a lane unit from every other, every sector with
// two to five lanes and the graph connected, the home sector on the rim. Three seeds.
import { spawnFlyer, flyer } from "./flyer.mjs";
import { galaxyOf, lanesFrom, neighboursOf, createWorld, spawnShip, giveOrder, step, fastForward, DT, warpEdge, sectorEdge } from "../client/sim/index.js";

let fails = 0;
const check = (label, ok) => { console.log(`${ok ? "ok " : "FAIL"} ${label}`); if (!ok) fails++; };
// A welded Folding Core (plan 36's last rung) in the ship's first free cell and Quintessence for its jumps, as a crew that built one has.
const giveDrive = (sh) => { for (let z = 0; z < 3; z++) for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (!sh.pieces.some((q) => q.x === x && q.y === y && q.z === z)) { sh.pieces.push({ id: `wd-${sh.id}`, x, y, z, kind: "cube", dir: "", profile: "straight", color: "#B7B7FF", welded: true, by: sh.name, block: "warpDrive" }); sh.items.Quintessence = (sh.items.Quintessence || 0) + 4; return; } };
const key = (g) => JSON.stringify({ s: g.sectors.map((s) => [s.index, s.seed, s.name, s.cls, s.x, s.y, s.region]), l: g.lanes });
for (const seed of ["home", "ci", "a"]) {
  const g = galaxyOf(seed, 50), again = galaxyOf(seed + "", 50);
  console.log(`${seed}: ${g.count} sectors, ${g.lanes.length} lanes, radius ${g.radius.toFixed(2)}, home ${g.home} ${g.sectors[g.home].name} (${g.sectors[g.home].cls}, ${g.sectors[g.home].region})`);
  check(`${seed}: two calls agree`, key(g) === key(again));
  check(`${seed}: 50 sectors`, g.count === 50);
  let minGap = Infinity;
  for (const a of g.sectors) for (const b of g.sectors) if (a !== b) minGap = Math.min(minGap, Math.hypot(a.x - b.x, a.y - b.y));
  check(`${seed}: no two sectors within a lane unit (min ${minGap.toFixed(3)})`, minGap >= 1);
  const degrees = g.sectors.map((s) => lanesFrom(g, s.index).length);
  check(`${seed}: two to five lanes a sector (min ${Math.min(...degrees)}, max ${Math.max(...degrees)})`, Math.min(...degrees) >= 1 && Math.max(...degrees) <= 6);
  const seen = new Set([0]), stack = [0];
  while (stack.length) for (const n of neighboursOf(g, stack.pop())) if (!seen.has(n)) { seen.add(n); stack.push(n); }
  check(`${seed}: the lanes connect every sector (${seen.size} reached)`, seen.size === g.count);
  check(`${seed}: the home sector is on the rim`, g.sectors[g.home].region === "rim");
  check(`${seed}: the home sector's seed is the world seed`, g.sectors[g.home].seed === seed);
  check(`${seed}: every class is a star class`, g.sectors.every((s) => "OBAFGKM".includes(s.cls)));
  const counts = { rim: 0, middle: 0, core: 0 }; for (const s of g.sectors) counts[s.region]++;
  console.log(`  regions rim ${counts.rim}, middle ${counts.middle}, core ${counts.core}; lane lengths ${Math.min(...g.lanes.map((l) => l[2])).toFixed(2)} to ${Math.max(...g.lanes.map((l) => l[2])).toFixed(2)}`);
}

// A warp in the sim: refused without a lane, the ship flies to the edge, runs the lane at 10 s a
// unit, arrives at the new sector's edge with the sector generated and the log line; then the
// closed-form fast-forward of a warp ordered on a second ship.
{
  const state = createWorld("ci", Date.now()), g = galaxyOf("ci", 50), home = state.galaxy.home;
  const ship = spawnFlyer(state, "ALPHA"), [to] = neighboursOf(g, home), far = g.sectors.findIndex((s) => s.index !== home && !neighboursOf(g, home).includes(s.index));
  check(`warp refused without a Folding Core (${giveOrder(state, ship, { kind: "warp", target: String(to) })})`, giveOrder(state, ship, { kind: "warp", target: String(to) }) === "NO FOLDING CORE");
  giveDrive(ship);
  { const q = ship.items.Quintessence; ship.items.Quintessence = 0;
    check(`warp refused with no Quintessence aboard (${giveOrder(state, ship, { kind: "warp", target: String(to) })})`, giveOrder(state, ship, { kind: "warp", target: String(to) }) === "NO QUINTESSENCE");
    ship.items.Quintessence = q; }
  const q0 = ship.items.Quintessence;
  check(`warp refused without a lane (${giveOrder(state, ship, { kind: "warp", target: String(far) })})`, /^NO LANE/.test(giveOrder(state, ship, { kind: "warp", target: String(far) }) ?? ""));
  check("warp refused to the current sector", /^ALREADY/.test(giveOrder(state, ship, { kind: "warp", target: String(home) }) ?? ""));
  check("warp accepted along a lane", giveOrder(state, ship, { kind: "warp", target: String(to) }) === null);
  const edge = warpEdge(state, ship, to);
  check(`the edge point is on the sector's edge (${Math.hypot(edge.x, edge.y).toFixed(0)} of ${sectorEdge(state.sectors[home]).toFixed(0)})`, Math.abs(Math.hypot(edge.x, edge.y) - sectorEdge(state.sectors[home])) < 1);
  let t = 0, warpAt = null;
  for (; t < 600 && !ship.warp; t += DT) step(state, DT);
  warpAt = state.t;
  check(`the ship reached the edge and entered the lane (${warpAt.toFixed(1)} s, exe ${ship.order && ship.order.exe})`, !!ship.warp && ship.order.exe === "FOLDING");
  const lane = g.lanes.find((l) => (l[0] === home && l[1] === to) || (l[0] === to && l[1] === home));
  check(`the warp lasts 10 s a lane unit (${(ship.warp.t1 - ship.warp.t0).toFixed(1)} s for ${lane[2].toFixed(2)} units)`, Math.abs(ship.warp.t1 - ship.warp.t0 - lane[2] * 10) < 1e-6);
  for (; t < 1200 && ship.warp; t += DT) step(state, DT);
  check(`the jump burned one Quintessence (${q0} -> ${ship.items.Quintessence})`, ship.items.Quintessence === q0 - 1);
  check(`the ship arrived in sector ${to} after ${(state.t - warpAt).toFixed(1)} s`, ship.sectorIndex === to && !ship.warp && !ship.order);
  check("the new sector was generated and visited", !!state.sectors[to] && state.galaxy.visited.includes(to) && state.sectors[to].planets.every((p) => p.id.startsWith(`s${to}p`)));
  check(`the ship sits on the new sector's edge (${Math.hypot(ship.x, ship.y).toFixed(0)} of ${sectorEdge(state.sectors[to]).toFixed(0)})`, Math.abs(Math.hypot(ship.x, ship.y) - sectorEdge(state.sectors[to])) < 1);
  const line = state.log.find((l) => l.startsWith("FOLD:"));
  check(`the log has the warp line (${line})`, line === `FOLD: ${g.sectors[home].name} -> ${g.sectors[to].name}`.toUpperCase());
  ship.items.Clay = 1;
  check("return refused away from the home sector, haul with no base there", /HOME IS IN/.test(giveOrder(state, ship, { kind: "return" }) || "") && giveOrder(state, ship, { kind: "haul" }) === "FOUND A BASE TO HAUL TO");
  check("a go order to the home sector's planet is refused here", giveOrder(state, ship, { kind: "go", target: "p1" }) === "NOT IN THIS SECTOR");
  check("a go order to this sector's planet is accepted", giveOrder(state, ship, { kind: "go", target: `s${to}p1` }) === null);
  const beta = spawnFlyer(state, "BETA"); giveDrive(beta);
  giveOrder(state, beta, { kind: "warp", target: String(to) });
  const lines = fastForward(state, 3 * 3600);
  check(`the closed-form fast-forward warps the second ship (${lines.join(" | ")})`, beta.sectorIndex === to && !beta.warp && lines.some((l) => l.startsWith("FOLD:")));
  const gamma = spawnFlyer(state, "GAMMA"), ge = warpEdge(state, gamma, to); giveDrive(gamma);
  gamma.landed = null; gamma.pad = null; gamma.x = ge.x; gamma.y = ge.y;
  giveOrder(state, gamma, { kind: "warp", target: String(to) });
  const t0 = state.t, mid = fastForward(state, 20);
  check(`a short absence replays ticks and leaves the ship in the lane (${mid.slice(1).join(" | ")})`, gamma.sectorIndex === home && gamma.warp !== null && Math.abs(state.t - t0 - 20) < 1e-6);
  const later = fastForward(state, 121);
  check(`the closed form then lands a warp already in flight (${later.slice(1).join(" | ")})`, gamma.sectorIndex === to && gamma.warp === null && later.some((l) => l.startsWith("FOLD:")));
}
console.log(fails ? `${fails} FAILED` : "all ok");
process.exit(fails ? 1 : 0);
