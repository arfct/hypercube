// Undiscovered names (plan 71, workstream E): an item the crew has not found is written in Enigma's phonemic script
// wherever it is named, and plain from its first. Checks, in order:
//   - scripts/lib/notation.mjs reproduces the worked examples of Enigma's NOTATION.md from the engine's raw output
//     (fixtures here, so the rules are tested without the engine);
//   - every item and block has a generated name, and sim/names.gen.ts is what scripts/build-names.mjs writes (the
//     drift check; this part runs the engine, a development dependency);
//   - the three states from the state the sim already keeps: a riddle until met, heard by a seen field, a learned
//     block's cost, a known item's recipe, the guide's step and a trade row, known at the first;
//   - a field of an ore the crew has not found is heard in every place that names it (the field's name, the selection,
//     the Go menu's destination, the Materials row, the guide strip, a cost, a trade row, the planet's entry) and
//     known in all of them after the first;
//   - a viewer's state (no fog but its own face's, the server's `heard`) gives the same answer;
//   - capitals are kept off the script, and columns are counted in cells.
// (plans/71 names this file names-path.mjs; that name is the planet names' test of 2026-11-15.)
// Usage: node scripts/veil-path.mjs
import { readFileSync } from "node:fs";
import * as S from "../client/sim/index.js";
import { notate, notateWord, silenceNumbers, applyStress, applyLength, capitalise } from "./lib/notation.mjs";
import { table, fileText, OUT } from "./build-names.mjs";
import { bindNames, shown, nameOf, veilText, upper, hasSpoken, cols, shortOre, itemName, itemState } from "../client/names.js";
import { itemRows } from "../client/catalog.js";
import { costParts } from "../client/buildmenu.js";
import { fieldName, selName } from "../client/actions.js";
import { shortName } from "../client/markers.js";
import { canDraw, cellsOf } from "@arfct/system-ascii";
import { FACE } from "../client/ui/theme.js";

let failures = 0;
const ok = (cond, what, detail = "") => { if (!cond) failures++; console.log(`${cond ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`); };
// Compared composed (NFC): the notation writes a letter and a combining accent, the table stores them composed.
const nfc = (v) => (typeof v === "string" ? v.normalize("NFC") : v);
const eq = (got, want, what) => ok(nfc(got) === nfc(want), what, got === want ? got : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---- the notation ----
// NOTATION.md's examples, each with the engine's output for its source (eSpeak NG, en-us).
eq(notateWord("hˈoʊld"), "hoʊld", "rule 1: a primary tick on the first vowel is unwritten");
eq(notateWord("ɐɡˈoʊ"), "ɐɡóʊ", "rule 2: a later primary tick is an acute on the nucleus");
eq(notateWord("sˈɛlfˈɛvɪdənt"), "sɛlfɛ́vɪdənt", "rule 2: only the later of two primaries is written");
eq(notateWord("fətˈɑːɡɹəfi"), "fətɑ́ɑɡɹəfi", "rules 2 and 4: the echo vowel carries no accent");
eq(notateWord("ˌɪntɚnˈæʃənəl"), "ɪ̀ntɚnǽʃənəl", "rule 3: a secondary tick is a grave, also on the first vowel");
eq(notateWord("ˌaʊɚ"), "àʊɚ", "rule 3: the grave sits on the first of a diphthong");
eq(notateWord("tɹˈuːθs"), "tɹuuϑs", "rules 4 and 9: a long vowel doubled, theta in its script form");
eq(applyLength(capitalise(applyStress("ˈɑːɹθɚ"))), "Ɑɑɹθɚ", "rules 4 and 5: the echo stays lowercase after a capital, the tick skipped");
eq(notate("Washington", ["wˈɑːʃɪŋtən"]), "Wɑɑʃɪŋtən", "rule 5: the source's capital restored");
eq(notate("We hold these truths to be self-evident, that all men are created equal.", ["wiː hˈoʊld ðiːz tɹˈuːθs təbi sˈɛlfˈɛvɪdənt", "ðæt ˈɔːl mˈɛn ɑːɹ kɹiːˈeɪɾᵻd ˈiːkwəl"]),
  "Wii hoʊld ðiiz tɹuuϑs təbi sɛlfɛ́vɪdənt, ðæt ɔɔl mɛn ɑɑɹ kɹiiéɪɾᵻd iikwəl.", "NOTATION.md's sentence: capitals and clause punctuation restored (rule 6)");
eq(silenceNumbers("He has 3 dogs and 1,000 cats."), "He has ; dogs and ; cats.", "rule 7: a standalone numeral is silenced for the engine");
eq(notate("He has 3 dogs and 1,000 cats.", ["hiː hɐz", "dˈɑːɡz ænd", "kˈæts"]), "Hii hɐz 3 dɑɑɡz ænd 1,000 kæts.", "rule 7: and carried through verbatim");
eq(notate("Copper ore", ["kˈɑːpɚɹ ˈoːɹ"]), "Kɑɑpɚɹ ooɹ", "a catalog name: Copper ore");

// ---- the generated table ----
const all = [...S.ITEMS, ...S.BLOCKS].map((x) => x.name);
ok(all.every((n) => typeof S.PHONEMIC[n] === "string" && S.PHONEMIC[n].length > 0), `every item and block has a generated name (${all.length})`, all.filter((n) => !S.PHONEMIC[n]).join(", "));
ok(S.ITEMS.every((i) => S.spokenName(i.name) !== i.name), "no item's phonemic name is its plain name");
{
  const rows = await table();
  ok(readFileSync(OUT, "utf8") === fileText(rows), "sim/names.gen.ts is what scripts/build-names.mjs writes", `${rows.length} names`);
  const bad = Object.entries(S.PHONEMIC).flatMap(([n, t]) => cellsOf(t).filter((c) => !canDraw(FACE, c)).map((c) => `${n}: ${c}`));
  ok(bad.length === 0, `every character of every name is in ${FACE}`, bad.join(", "));
  eq(S.spokenName("Lead ore"), "Lɛd ooɹ", "Lead is the metal, not the verb (SPOKEN_AS)");
  eq(S.spokenName("Computer Mk.2"), "Kəmpjúuɾɚ Mk.2", "a block's tier mark is carried as written");
}

// ---- the three states ----
const state = S.createWorld("veil", 0);
const ship = S.spawnShip(state, "ALPHA");
state.sector = state.sectors[ship.sectorIndex ?? state.galaxy.home];
const home = S.planetById(state, ship.surface), face = S.faceOf(ship, home), key = S.surfaceKey(home.id, face), layout = S.layoutOf(state, home, face);
S.surfaceStateOf(state, home, face);
const crew = S.crewOf(state, ship.id);
const guide = () => S.guideFor(state, ship, (sh, b) => S.nearStructure(state, sh, b));
const know = () => S.knowledgeOf(state, ship);
bindNames({ state: () => state, me: () => ship });
// bindNames holds the knowledge per state object; the sim mutates one object here, so each read is forced fresh.
const fresh = () => bindNames({ state: () => state, me: () => ship });

{
  const k = know(), g = guide();
  ok(S.ITEMS.every((i) => S.nameState(k, i.name) === (S.researched(state, ship, i.name) ? "known" : k.heard.has(i.name) ? "heard" : "riddle")), "every item is in one of the three states");
  const costs = new Set([...S.knownFor(state, ship)].flatMap((id) => Object.keys(S.blockOf(id).cost)));
  ok([...costs].every((n) => S.nameState(k, n) !== "riddle"), "an item in the cost of a block the crew has learned is heard at the least", [...costs].join(", "));
  ok((g?.items ?? []).every((n) => S.nameState(k, n) !== "riddle"), "what the guide's next step needs is heard at the least", (g?.items ?? []).join(", "));
  ok(S.nameState(k, "Quintessence") === "riddle" && S.named(k, "Quintessence").text === S.itemOf("Quintessence").hint, "an item never met is its riddle alone");
  ok(S.nameState(k, "cockpit") === "known" && S.nameState(k, "Sample") === "known", "what is not an item (a block, a sample) is not veiled");
}

// A field of an ore the crew has neither found nor heard of: far from the ship, on its own face.
const sx = ship.x / S.CELL_UNITS, sy = ship.y / S.CELL_UNITS;
const before = know();
const fi = layout.fields.map((f, i) => ({ f, i })).filter(({ f }) => S.nameState(before, f.ore) === "riddle" && Math.hypot(f.x - sx, f.y - sy) > S.SHIP_SIGHT + 4)[0];
ok(!!fi, "the home face has a field of an ore the crew has not met", fi ? `${fi.f.ore}, field ${fi.i + 1}` : `fields: ${layout.fields.map((f) => f.ore).join(", ")}`);
if (fi) {
  const ore = fi.f.ore, spoken = S.spokenName(ore), sel = { kind: "field", id: home.id, field: fi.i, face };
  const row = (all = false) => itemRows(state, ship, all, guide(), () => null).find((r) => r.name === ore);
  ok(!row(false) && row(true)?.state === "riddle" && row(true).label === null && row(true).hint === S.itemOf(ore).hint, `unmet, ${ore} is listed only with All, as its riddle`);
  ok(!S.seenOres(state, ship).includes(ore), "and its field is not among the ores seen");

  // The crew sees the field's cell: heard, from the fog alone.
  S.revealCircle(state, key, S.fogOwner(state, ship), layout.side, fi.f.x, fi.f.y, 2); fresh();
  eq(S.nameFor(state, ship, ore).state, "heard", `its field seen, ${ore} is heard`);
  eq(S.nameFor(state, ship, ore).text, spoken, "nameFor writes it in the script");
  ok(S.seenOres(state, ship).includes(ore), "seenOres lists it");
  const heardIn = {
    "the field's name": fieldName(state, home.id, fi.i, face),
    "the selection": selName(state, sel),
    "the Materials row": row(false)?.label ?? "",
    "the planet's entry": shortOre(know(), ore),
    "a cost": veilText(know(), `${ore} 1/3`),
    "a line in capitals": veilText(know(), `COLLECT ${ore.toUpperCase()} 1/3`),
    "a toast": upper(veilText(know(), `No ${ore} known on this face`)),
  };
  for (const [where, text] of Object.entries(heardIn)) ok(text.includes(spoken.split(" ")[0]) && !new RegExp(`\\b${ore.split(" ")[0]}\\b`, "i").test(text), `heard in ${where}`, text);
  ok(row(false)?.state === "heard" && row(false).go && row(false).scan, "its Materials row is listed with All off, with Go and Scan (the acts that resolve it; the Guide window shows one)");
  eq(itemState(ore), "heard", "the client's bound call agrees");

  // A viewer's state: the fog stays on the server, which sends the ores seen; the answer is the same.
  const viewOf = (fog) => ({ ...state, surfaces: Object.fromEntries(Object.entries(state.surfaces).map(([k, s]) => [k, { fields: s.fields, cleared: s.cleared, samples: s.samples }])), fog, heard: S.seenOres(state, ship) });
  eq(S.nameFor(viewOf(null), ship, ore).state, "heard", "a viewer's state with the server's `heard` gives heard");
  const mine = { ...viewOf({ key, bits: S.revealedFor(state, ship, key, layout.side) }), heard: undefined };
  eq(S.nameFor(mine, ship, ore).state, "heard", "and so does the viewer's own face's fog, before the server's list arrives");

  // The first: known everywhere.
  ship.items[ore] = 1; S.noteFirst(state, ship, ore); fresh();
  eq(S.nameFor(state, ship, ore).state, "known", `at its first, ${ore} is known`);
  const knownIn = {
    "the field's name": fieldName(state, home.id, fi.i, face),
    "the selection": selName(state, sel),
    "the Materials row": row(false)?.label ?? "",
    "the planet's entry": shortOre(know(), ore).toUpperCase(),
    "a cost": veilText(know(), `${ore} 1/3`, { up: true }),
    "a line in capitals": veilText(know(), `COLLECT ${ore.toUpperCase()} 1/3`),
  };
  for (const [where, text] of Object.entries(knownIn)) ok(text.includes(ore.split(" ")[0].toUpperCase()) && !hasSpoken(text), `known in ${where}`, text);
  ok(row(false)?.state === "known" && row(false).found, "its Materials row is the found row");
  delete ship.items[ore];
  eq(S.nameFor(state, ship, ore).state, "known", "and stays known once the hold is empty (the crew's firsts)");
}

// A known item's recipe, the guide's strip and a trade row.
{
  const raw = S.ITEMS.find((i) => i.stage === "raw" && i.refinesTo && S.nameState(know(), i.refinesTo) === "riddle");
  if (raw) { crew.firsts.push(raw.name); eq(S.nameState(know(), raw.refinesTo), "heard", `a known raw's product is heard (${raw.name} refines to ${raw.refinesTo})`); crew.firsts.pop(); }
  else ok(true, "every refined material is already heard or known in this world");
  // The strip's own function draws in the page (client/guide.js stripText; scripts/client-live.mjs reads it there):
  // its words are these, the guide's act raised and then written by veilText.
  const g = guide(), k = S.knowledgeOf(state, ship, g), plain = { act: `NEXT: ${g.act.text}`.toUpperCase() }, veiled = { act: veilText(k, plain.act) };
  const need = (g?.needs ?? []).map((n) => n.item).find((n) => S.nameState(k, n) === "heard" && plain.act.includes(n.toUpperCase()));
  if (need) ok(veiled.act.includes(S.spokenName(need)) && !veiled.act.includes(need.toUpperCase()), "the strip names a needed item the crew has not found in the script", veiled.act);
  else ok(veiled.act === plain.act, "the strip's act names nothing unfound here", veiled.act);
  const parts = costParts(S.blockOf("sensor").cost, {});
  ok(parts.every((p) => nameOf(k, p.name) === (S.nameState(k, p.name) === "known" ? p.name.toUpperCase() : S.spokenName(p.name))), "a cost's parts are named by state", parts.map((p) => nameOf(k, p.name)).join(" · "));
  // A trade row: heard while docked at the base, and after a trade there.
  const g0 = S.galaxyOf(state.seed, state.galaxy.count), npc = [...S.npcSectors(g0)].map((i) => state.sectors[i] && S.npcBaseOf(g0, i, state.sectors[i])).find(Boolean);
  if (npc) {
    const item = [...new Set(npc.rows.flatMap((r) => [r.take, r.give]))].find((n) => S.nameState(know(), n) === "riddle");
    if (item) {
      const pad = ship.pad;
      ship.pad = { structure: npc.id, piece: 0 };
      eq(S.nameState(know(), item), "heard", `docked at ${npc.name}, a trade row's item is heard (${item})`);
      ship.pad = pad;
      eq(S.nameState(know(), item), "riddle", "undocked without a trade, it is not remembered (no state is kept for it)");
      (state.trade.standing[npc.id] ??= {})[ship.crew?.crewId ?? "unknown"] = 1;
      eq(S.nameState(know(), item), "heard", "after a trade there (the crew's standing), it stays heard");
      delete state.trade.standing[npc.id];
    } else ok(true, `${npc.name}'s rows name nothing unmet`);
  } else ok(true, "no NPC base in a loaded sector of this world");
  eq(shown(know(), "Quintessence", { met: true }).state, "heard", "a thing the place itself shows is heard, never a riddle");
}

// ---- capitals and columns ----
eq(upper("Go to Kɑɑpɚɹ ooɹ field 2 on so-3"), "GO TO Kɑɑpɚɹ ooɹ FIELD 2 ON SO-3", "capitals are kept off the script's words");
eq(upper("Stiil 0/2 · plain"), "Stiil 0/2 · PLAIN", "also a word of the script with no letter outside ASCII");
eq(upper("navigating to so-3"), "NAVIGATING TO SO-3", "and a line with none is raised whole");
ok(hasSpoken("Sᵻɹǽmɪk 0/2") && !hasSpoken("CERAMIC 0/2"), "hasSpoken tells the script from plain text");
eq(cols("Taɪtéɪniəm ooɹ"), 14, "an accent shares its letter's cell: Taɪtéɪniəm ooɹ is 14 columns");
ok("Taɪtéɪniəm ooɹ".normalize("NFD").length === 15 && cols("Taɪtéɪniəm ooɹ".normalize("NFD")) === 14, "where .length counts 15 of the same name written with a combining accent");
ok(Object.values(S.PHONEMIC).every((t) => t === t.normalize("NFC")), "the table is stored composed (NFC)");
ok(cols(shortName("Taɪtéɪniəm ooɹ field 2 on so-3")) <= 14 && !/[\u0300-\u036F]$/.test(shortName("Sᵻɹǽmɪk")), "a marker's short name is cut by cells");
eq(itemName("Not an item"), "NOT AN ITEM", "a name the catalog does not have is written as before");

console.log(failures ? `${failures} FAILED` : "undiscovered names: all checks pass");
process.exitCode = failures ? 1 : 0;
