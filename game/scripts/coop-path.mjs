// Collaboration and access (plan 23, Access and crew): a base's owner opens or closes it and sets
// members' roles; the sim enforces them on dock, edit, weld and the pool; welds
// at a base the welder does not own are logged by name; an old world gains access on load; a
// crewmate's ship stays visible offline (canSee).
// Usage: node scripts/coop-path.mjs
import { spawnFlyer } from "./flyer.mjs";
import { poolNote, transferCount, joinAsCrew, newCrew, joinCrew, defaultCrew, createWorld, spawnShip, act, upgradeState, planetAt, canDock, dock, undock, homePlanet, blockOf, crewmatesOf, HOLD_RADII, PIECE_COLORS } from "../client/sim/index.js";
import { canSee } from "../client/sim/account.js";
import { inviteUrl, crewLines, chatRows, doingOf, placeOf, markOf, playerColor, BUILDING_FOR, CHAT_SHOWN, crewLine, capRows } from "../client/coop.js";

let failures = 0;
const check = (label, ok, extra = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); };
const home = (s) => s.sectors[s.galaxy.home];
let seq = 0;
const cube = (x, block = "armor") => ({ id: `c${seq++}`, x, y: 1, z: 0, kind: "cube", dir: "", profile: "straight", color: PIECE_COLORS[0], block });
const padAt = (x) => ({ id: `p${seq++}`, x, y: 3, z: 0, kind: "flat", dir: "", profile: "straight", color: PIECE_COLORS[0], block: "pad" });
function holdAt(s, ship, p) { const { pos, vel } = planetAt(p, s.t); Object.assign(ship, { landed: null, surface: null, pad: null, holding: p.id, x: pos.x + p.radius * HOLD_RADII, y: pos.y, vx: vel.x, vy: vel.y }); }
const give = (items, cost, n = 1) => { for (const [k, v] of Object.entries(cost)) items[k] = (items[k] || 0) + v * n; };

const s = createWorld("coop", 0), p = home(s).planets[0];
const alice = spawnFlyer(s, "ALICE"), bob = spawnFlyer(s, "BOB");
// Bob is in a crew of his own (plan 57): the test founds it with its home on the same planet.
const bobs = newCrew(s, "crew-2", "BOBS", { ...defaultCrew(s).home }, bob);
check("a second crew holds Bob and not Alice", bobs.members.join() === bob.id && defaultCrew(s).members.includes(alice.id) && !defaultCrew(s).members.includes(bob.id));
holdAt(s, alice, p); holdAt(s, bob, p);
check("Alice founds a base", act(s, alice, { type: "found" }) === null);
const base = s.structures.at(-1), name = base.name;
check(`the base is Alice's and open to all (${JSON.stringify(base.access)})`, base.access.crew === alice.crew.crewId && base.access.open === true);
give(base.items, blockOf("armor").cost, 10); give(base.items, blockOf("pad").cost, 2);
check("open: Bob places and welds a pad there", act(s, bob, { type: "place", structure: base.id, piece: padAt(2) }) === null && act(s, bob, { type: "weld", structure: base.id, id: base.pieces.at(-1).id }) === null);
check(`and the log names him (${s.log.at(-1)})`, s.log.at(-1) === `BOB WELDED 1 ${blockOf("pad").name.toUpperCase()} AT ${name}`);
const a1 = cube(1); act(s, bob, { type: "place", structure: base.id, piece: a1 }); act(s, bob, { type: "weld", structure: base.id, id: a1.id });
const a2 = cube(2); act(s, bob, { type: "place", structure: base.id, piece: a2 }); act(s, bob, { type: "weld", structure: base.id, id: a2.id });
check(`two armor welds fold into one line (${s.log.at(-1)})`, s.log.at(-1) === `BOB WELDED 2 ${blockOf("armor").name.toUpperCase()} AT ${name}`);
const before = s.log.length; const a3 = cube(3); act(s, alice, { type: "place", structure: base.id, piece: a3 }); act(s, alice, { type: "weld", structure: base.id, id: a3.id });
check("the crew's own welds are not logged as contributions", s.log.length === before && !/^ALICE WELDED/.test(s.log.at(-1)));

check(`Bob cannot set access (${act(s, bob, { type: "open", structure: base.id, on: false })})`, act(s, bob, { type: "open", structure: base.id, on: false }) === `ONLY ${defaultCrew(s).name} SETS ACCESS` && base.access.open);
check("Alice closes the base", act(s, alice, { type: "open", structure: base.id, on: false }) === null && base.access.open === false);
check(`closed: Bob's placement is refused (${act(s, bob, { type: "place", structure: base.id, piece: cube(4) })})`, act(s, bob, { type: "place", structure: base.id, piece: cube(5) }) === `NOT CREW AT ${name}`);
check(`closed: Bob's dock is refused (${canDock(s, bob)})`, canDock(s, bob) === `${name} IS CLOSED` && act(s, bob, { type: "dock" }) === `${name} IS CLOSED` && !bob.pad);
check(`closed: Land on the base is refused too`, act(s, bob, { type: "land", on: true, target: base.id }) === `${name} IS CLOSED`);

check("Alice makes Bob a visitor", act(s, alice, { type: "access", structure: base.id, member: bob.id, role: "visitor" }) === null && base.access.members[bob.id].role === "visitor");
bob.items.Regolith = 3;
const pool = JSON.stringify(base.items);
check(`a visitor docks (${canDock(s, bob)})`, act(s, bob, { type: "dock" }) === null && bob.pad && bob.pad.structure === base.id);
check("and keeps his cargo: nothing unloads into the pool", bob.items.Regolith === 3 && JSON.stringify(base.items) === pool);
check(`a visitor does not build (${act(s, bob, { type: "place", structure: base.id, piece: cube(6) })})`, act(s, bob, { type: "place", structure: base.id, piece: cube(7) }) === `VISITORS DO NOT BUILD AT ${name}`);
check(`a visitor does not take from the pool (${act(s, bob, { type: "transfer", structure: base.id, item: "Regolith", n: 1, to: "ship" })})`, act(s, bob, { type: "transfer", structure: base.id, item: "Regolith", n: 1, to: "ship" }) === `ONLY CREW TAKE FROM ${name}`);
check("the inventory sheet says why a visitor's take buttons are grey", poolNote(base, bob) === "VISITOR: YOU MAY GIVE, ONLY CREW TAKE" && poolNote(base, alice) === null && transferCount(s, bob, base.id, "Regolith", 1, "ship") === `ONLY CREW TAKE FROM ${name}`);
act(s, bob, { type: "undock" });

check("Alice makes Bob crew", act(s, alice, { type: "access", structure: base.id, member: bob.id, role: "crew" }) === null && base.access.members[bob.id].role === "crew");
holdAt(s, bob, p);
check("crew docks, keeps the cargo, and Unload all moves it into the pool", act(s, bob, { type: "dock" }) === null && bob.items.Regolith === 3 && act(s, bob, { type: "unloadall", structure: base.id }) === null && !bob.items.Regolith && base.items.Regolith >= 3);
const a8 = cube(8);
check("crew places and welds on the closed base", act(s, bob, { type: "place", structure: base.id, piece: a8 }) === null && act(s, bob, { type: "weld", structure: base.id, id: a8.id }) === null);
check("Bob, a guest at the base, is not Alice's crewmate", !crewmatesOf(s, bob.id).has(alice.id) && !crewmatesOf(s, alice.id).has(bob.id));
const carol = spawnFlyer(s, "CAROL");
check("Carol, arriving without an invite, is in the default crew with Alice", carol.crew.crewId === alice.crew.crewId && crewmatesOf(s, carol.id).has(alice.id));
alice.online = false;
check("canSee: Carol sees Alice offline as a crewmate, Bob does not", canSee(carol.id, alice, true, crewmatesOf(s, carol.id).has(alice.id)) && !canSee(bob.id, alice, true, crewmatesOf(s, bob.id).has(alice.id)));
check("Alice takes Bob off the base", act(s, alice, { type: "access", structure: base.id, member: bob.id, role: null }) === null && !base.access.members[bob.id]);

// The crew panel: where and what, from each ship's state.
{
  const text = (l) => l.map(([t]) => t).join("");
  bob.online = true; alice.online = true;
  check(`Bob, docked at the base and just welded, reads BUILDING at ${name} (${placeOf(s, bob, bob.sectorIndex)}, ${doingOf(s, bob)})`, placeOf(s, bob, bob.sectorIndex) === name && doingOf(s, bob) === "BUILDING");
  s.t += BUILDING_FOR + 1;
  check(`after ${BUILDING_FOR} s he reads DOCKED`, doingOf(s, bob) === "DOCKED");
  alice.order = { kind: "go", target: p.id, field: null, issuedAt: s.t, exe: "" };
  check(`Alice on a go order reads FLYING at ${p.name}`, doingOf(s, alice) === "FLYING" && placeOf(s, alice, alice.sectorIndex) === p.name.toUpperCase());
  alice.order = null; alice.online = false;
  check("an offline ship reads AWAY", doingOf(s, alice) === "AWAY");
  const lines = crewLines(s, bob.id, bob.sectorIndex).map(text);
  check(`the panel heads with the count online and lists Bob first (${lines.slice(0, 3).join(" / ")})`, lines[0] === `CREW: ${s.ships.filter((q) => q.online).length} ONLINE` && lines[1].startsWith("BOB") && lines.length === s.ships.length + 1);
  alice.online = true;
  check("a ping marks the selection, else your own ship", JSON.stringify(markOf({ kind: "structure", id: base.id }, bob.id)) === JSON.stringify({ type: "mark", kind: "structure", id: base.id }) && markOf(null, bob.id).kind === "ship" && markOf(null, bob.id).id === bob.id);
  check("a player's colour is fixed by the ship id and is a line colour", playerColor(bob.id) === playerColor(bob.id) && /^#[0-9A-F]{6}$/.test(playerColor(alice.id)));
}

// The chat in the panel: the sender's name in their colour, wrapped to the columns, the newest few.
{
  const text = (l) => l.map(([t]) => t).join("");
  const line = { from: "s1", name: "ALICE", color: "#6FE3E0", text: "meet at the base, bring regolith for the solar wing please", at: 0 };
  const rows = chatRows([line], 30);
  check(`a long line wraps under its name (${rows.map(text).join(" | ")})`, rows.length > 1 && text(rows[0]).startsWith("ALICE: MEET") && rows.every((r) => text(r).length <= 30) && text(rows[1]).startsWith("       ") && rows[0][0][1] === "#6FE3E0");
  check(`only the newest ${CHAT_SHOWN} lines show`, chatRows(Array.from({ length: 9 }, (_, i) => ({ ...line, text: `line ${i}` })), 40).map(text).at(0) === "ALICE: LINE 3");
}

// An invite (the server checks the code, then joinAsCrew): crew at the base, logged; a second join changes nothing.
{
  act(s, alice, { type: "open", structure: base.id, on: false });
  const erin = spawnFlyer(s, "ERIN"); joinCrew(s, erin, bobs); holdAt(s, erin, p);
  check("before the invite Erin is refused the closed base", act(s, erin, { type: "place", structure: base.id, piece: cube(9) }) === `NOT CREW AT ${name}`);
  check(`joining by invite moves her into the base's crew (${s.log.at(-1)})`, joinAsCrew(s, erin, base) === null && erin.crew.crewId === alice.crew.crewId && !bobs.members.includes(erin.id) && s.log.at(-1) === `ERIN JOINED CREW ${defaultCrew(s).name}`);
  const n = s.log.length;
  check("a second join changes nothing", joinAsCrew(s, erin, base) === null && s.log.length === n);
  check("the founder joining her own base changes nothing", joinAsCrew(s, alice, base) === null && s.log.length === n);
  check("as crew she builds on the closed base", act(s, erin, { type: "place", structure: base.id, piece: cube(10) }) === null);
  check("the invite link is the world's page with ?join=", inviteUrl("https://hypercube.fyi", "home", "abc123def456") === "https://hypercube.fyi/w/home?join=abc123def456");
}

// There is no hub (plan 22): a new ship is a rover on the home planet, and no base is anyone's but a player's.
const dan = spawnShip(s, "DAN");
check("a new ship sets down on the home planet, not at a hub", dan.surface === homePlanet(s).id && !s.structures.some((q) => q.id === "hub"));
check("an access change on a structure that does not exist is refused", act(s, alice, { type: "open", structure: "hub", on: false }) === "NO SUCH STRUCTURE");

// An old world: access arrives on load, owned by the founder's crew, open, and a second load changes nothing.
{
  const w = createWorld("coop old", 0), q = home(w).planets[0], ship = spawnFlyer(w, "OLD");
  holdAt(w, ship, q); act(w, ship, { type: "found" });
  const fresh = JSON.stringify(w.structures);
  const old = structuredClone(w); for (const st of old.structures) delete st.access; old.v = 11;
  upgradeState(old);
  check(`a v11 world gains access on load, as a new one has it, at v${old.v}`, JSON.stringify(old.structures) === fresh && old.v >= 12);
  upgradeState(old);
  check("a second load changes nothing", JSON.stringify(old.structures) === fresh);
  ship.name = "RENAMED"; upgradeState(w);
  check("a renamed owner's name follows in the ship list", w.ships[0].name === "RENAMED");
}

{
  // The top-left column: the crew panel cut to the rows that fit, and the phone's one line.
  const crewR = [["C"], ["A"], ["B"]], chatR = [["CHAT:"], ["1"], ["2"], ["3"]];
  check("the crew and chat rows that fit are all shown", capRows(crewR, chatR, 10).length === 7);
  const cut = capRows(crewR, chatR, 5);
  check("a short panel drops the oldest chat first", cut.length === 5 && cut[3][0] === "CHAT:" && cut[4][0] === "3", JSON.stringify(cut));
  check("a very short panel keeps the crew only", capRows(crewR, chatR, 2).length === 2);
  const one = crewLine({ ships: [{ online: true }, { online: true }, { online: false }] }, [{ name: "BOB", color: "#fff", text: "on my way" }]);
  check("the phone's crew line counts who is on and shows the newest chat", one.length === 1 && one[0][0][0] === "CREW 2 ON" && one[0][2][0] === "ON MY WAY");
}

if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("coop path: all checks passed");
