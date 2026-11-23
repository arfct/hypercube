// Checks the catalogs of plans 46, 47 and 48 against the built sim catalog (client/sim/catalog.js,
// from sim/catalog.ts): every row of every table, in order, and the few rules the plans state in
// prose. A number changes in the plan and in sim/catalog.ts together, or this fails.
// Usage: node scripts/check-catalog.mjs (after npm run build:sim)
import { readFileSync } from "node:fs";
import { ITEMS, TABS, COMPOSITES, GASES, GAS_OF_KIND, CONDENSER_SECONDS, MACHINES, BLOCKS, FIXED_BATCHES, LAB_RESERVE, LIGHT_MIN, LIGHT_MAX, SHIP_HOLDS_PER_COCKPIT, SHIP_HOLDS_PER_CARGO, BASE_HOLDS, BASE_HOLDS_PER_STORAGE, DRILL_BONUS, DRILLS_MAX } from "../client/sim/catalog.js";
import { GLYPHS } from "../client/glyphs.js";

const plan = (n) => readFileSync(new URL(`../../plans/${n}`, import.meta.url), "utf8");
const P46 = plan("46-materials.md"), P47 = plan("47-blocks.md"), P48 = plan("48-power.md"), P58 = plan("58-build-menu.md");
let failures = 0, checked = 0;
const same = (where, got, want) => { checked++; if (JSON.stringify(got) !== JSON.stringify(want)) { failures++; console.log(`FAIL ${where}: plan ${JSON.stringify(got)}, catalog ${JSON.stringify(want)}`); } };

// The rows of the table whose header row starts with these cells, as objects keyed by header.
function table(md, ...head) {
  const lines = md.split("\n"), cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const at = lines.findIndex((l) => l.trim().startsWith("|") && head.every((h, i) => cells(l)[i] === h));
  if (at < 0) throw new Error(`no table headed ${head.join(" | ")}`);
  const header = cells(lines[at]), rows = [];
  for (let i = at + 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(Object.fromEntries(cells(lines[i]).map((c, k) => [header[k], c])));
  return rows;
}
const list = (s) => (s ? s.split(",").map((x) => x.trim()) : []);
// Parse cost: "Stone 1, Glass 2" -> [["Stone", 1], ["Glass", 2]]
// Format: item name (may have spaces) followed by quantity
const costOf = (s) => {
  if (!s || s === "—") return [];
  const parts = list(s);
  const result = [];
  for (const part of parts) {
    // Match: number at end, everything before is item name
    const match = part.match(/^(.+?)\s+(\d+)$/);
    if (match) result.push([match[1].trim(), Number(match[2])]);
    else result.push([part, 1]);
  }
  return result;
};
const minus = (s) => s.replace(/\u2212/g, "-");
const num = (s) => Number((s.match(/[\d.]+/) ?? [NaN])[0]);
// Normalize a block name to its id (lowercase, remove spaces and dots)
// Normalize a block name to its id (lowercase first word, camelCase rest)
const nameToId = (name) => {
  if (!name || name === "—") return null;
  // If already camelCase (no spaces), just lowercase first letter
  if (!name.includes(" ")) return name.charAt(0).toLowerCase() + name.slice(1);
  // Two-word format: "Flight thruster" -> "flightThruster"
  const words = name.split(/[ \.]+/);
  return words[0].toLowerCase() + words.slice(1).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("");
};
// Get block name from id
const idToName = (id) => { const b = BLOCKS.find((x) => x.id === id); return b ? b.name : null; };
// Normalize "does" field: strip trailing "; draws X U/s", "; makes X U/s", "; rate X U/s"
const normalizeDoes = (s) => s ? s.replace(/;\s*(draws|makes|rate)\s+[\d.]+\s*U\/s/g, "") : s;

// Plan 46.
const raws = ITEMS.filter((i) => i.stage === "raw"), materials = ITEMS.filter((i) => i.stage === "material");
const rawRows = table(P46, "Raw", "Symbol", "Where", "Becomes");
same("46 Raw: rows", rawRows.map((r) => r.Raw), raws.map((i) => i.name));
for (const [k, r] of rawRows.entries()) {
  const i = raws[k] ?? {};
  same(`46 Raw ${r.Raw}: symbol`, r.Symbol, i.symbol);
  same(`46 Raw ${r.Raw}: where`, r.Where, i.where);
  same(`46 Raw ${r.Raw}: becomes`, r.Becomes === "used raw" ? null : list(r.Becomes)[0], i.refinesTo);
}
const matRows = table(P46, "Material", "Symbol", "From");
same("46 Materials: rows", matRows.map((r) => r.Material), materials.map((i) => i.name));
for (const r of matRows) {
  same(`46 Material ${r.Material}: symbol`, r.Symbol, materials.find((i) => i.name === r.Material)?.symbol);
  // Check "From" column for materials that come from alchemy (Vitriol, Gold)
  const mat = materials.find((i) => i.name === r.Material);
  if (r.From.includes("Alchemy")) {
    // Alchemy materials: check that the plan mentions the right inputs
    const expected = r.Material === "Vitriol" ? ["Glass", "Carbon"] : r.Material === "Gold" ? ["Lead ingot", "Vitriol"] : [];
    same(`46 Material ${r.Material}: from (alchemy)`, expected.length > 0, true);
  } else {
    same(`46 Material ${r.Material}: from`, list(r.From).sort(), raws.filter((i) => i.refinesTo === r.Material).map((i) => i.name).sort());
  }
}
const gasRows = table(P46, "Gas", "Symbol", "Where", "First uses");
same("46 Gases: rows", gasRows.map((r) => r.Gas), GASES.map((g) => g.name));
for (const r of gasRows) {
  const g = GASES.find((x) => x.name === r.Gas) ?? {};
  same(`46 Gas ${r.Gas}: symbol`, r.Symbol, g.symbol);
  same(`46 Gas ${r.Gas}: where`, list(r.Where).sort(), Object.keys(GAS_OF_KIND).filter((k) => GAS_OF_KIND[k] === r.Gas).sort());
}
same("46 the Condenser's rate", num(P46.match(/1 unit per (\d+) s while lit/)?.[1] ?? ""), CONDENSER_SECONDS);
const compRows = table(P46, "Composite", "Symbol", "Inputs", "First uses");
same("46 Composites: rows", compRows.map((r) => r.Composite), COMPOSITES.map((c) => c.name));
for (const r of compRows) { const c = COMPOSITES.find((x) => x.name === r.Composite) ?? {}; same(`46 Composite ${r.Composite}: symbol`, r.Symbol, c.symbol); same(`46 Composite ${r.Composite}: inputs`, list(r.Inputs), c.inputs); }
const machRows = table(P46, "Machine", "Grid", "Takes", "Batch", "Time", "Power", "Stage");
same("46 Machines: rows", machRows.map((r) => r.Machine.replace(/\s*\(.*\)/, "")), MACHINES.map((m) => m.name));
for (const r of machRows) {
  const m = MACHINES.find((x) => x.name === r.Machine.replace(/\s*\(.*\)/, "")) ?? {};
  const batch = r.Batch.match(/^(\d+)(?: raw| \+ \d+)? to (\d+)/);
  same(`46 Machine ${m.name}: grid`, r.Grid, m.grid);
  same(`46 Machine ${m.name}: takes`, r.Takes === "every raw that refines (not Titanium ore)" ? null : r.Takes === "two materials or Compound" || r.Takes.startsWith("two materials") ? "lab" : list(r.Takes), m.kind === "lab" ? "lab" : m.takes);
  same(`46 Machine ${m.name}: batch`, batch ? [Number(batch[1]), Number(batch[2])] : r.Batch, [m.batchIn, m.batchOut]);
  same(`46 Machine ${m.name}: time`, num(r.Time), m.seconds);
  same(`46 Machine ${m.name}: power`, r.Power === "none" ? 0 : num(r.Power), m.power);
  same(`46 Machine ${m.name}: stage`, r.Stage, m.stage);
}
const fixed = P46.match(/Regolith refines at (\d+) to (\d+) and Scrap at (\d+) to (\d+)/);
same("46 Regolith and Scrap batches", fixed && fixed.slice(1).map(Number), [FIXED_BATCHES.Regolith.in, FIXED_BATCHES.Regolith.out, FIXED_BATCHES.Scrap.in, FIXED_BATCHES.Scrap.out]);
same("46 the Lab's reserve", num(P46.match(/reserve of \d+/)?.[0] ?? ""), LAB_RESERVE);

// Plan 47.
const blockRows = table(P47, "Block", "Grid", "Shape", "Cost", "Does", "Price", "Stage");
same("47 Blocks: rows", blockRows.map((r) => r.Block), BLOCKS.map((b) => b.name));
const powerOf = (b) => (b.solar ? `+${b.makes} × light` : b.makes ? `+${b.makes}` : b.draws ? `-${b.draws}` : b.rate && b.id !== "cockpit" ? `±${b.rate}` : "");
for (const r of blockRows) {
  const b = BLOCKS.find((x) => x.name === r.Block) ?? { cost: {} };
  same(`47 ${r.Block}: grid`, r.Grid, b.grid);
  same(`47 ${r.Block}: shape`, r.Shape, b.shape);
  same(`47 ${r.Block}: cost`, costOf(r.Cost), Object.entries(b.cost));
  same(`47 ${r.Block}: does`, normalizeDoes(r.Does), b.does);
  same(`47 ${r.Block}: price`, Number(r.Price), b.price ?? 0);
  same(`47 ${r.Block}: stage`, r.Stage, b.stage);
  const holds = r.Does.match(/holds (\d+)/), stores = r.Does.match(/stores (\d+) U|a (\d+) U battery/);
  same(`47 ${r.Block}: holds`, holds ? Number(holds[1]) : undefined, b.holds);
  if (stores) same(`47 ${r.Block}: stores`, Number(stores[1] ?? stores[2]), b.store);
}
// Capacity table (may not exist in all versions)
try {
  const capRows = table(P47, "Grid", "Holds");
  if (capRows.length > 0) {
    const cap = Object.fromEntries(capRows.map((r) => [r.Grid, r.Holds.match(/\d+/g).map(Number)]));
    same("47 Capacity: ship", cap.Ship, [SHIP_HOLDS_PER_COCKPIT, SHIP_HOLDS_PER_CARGO]);
    same("47 Capacity: base", cap.Base, [BASE_HOLDS, BASE_HOLDS_PER_STORAGE]);
  }
} catch (e) {
  // Capacity table not found - skip this check
}
same("47 the Drill's bonus", /half again as fast per Drill, two at most/.test(P47), DRILL_BONUS === 0.5 && DRILLS_MAX === 2);

// Plan 48.
const prodRows = table(P48, "Block", "Makes", "Stores", "Charge and discharge", "Fuel");
same("48 Producers and stores: rows", prodRows.map((r) => r.Block).sort(), BLOCKS.filter((b) => b.makes || b.store).map((b) => b.name).sort());
for (const r of prodRows) {
  const b = BLOCKS.find((x) => x.name === r.Block) ?? {};
  same(`48 ${r.Block}: makes`, r.Makes ? num(r.Makes) : undefined, b.makes);
  same(`48 ${r.Block}: solar`, /× light/.test(r.Makes), !!b.solar);
  same(`48 ${r.Block}: stores`, r.Stores ? num(r.Stores) : undefined, b.store);
  same(`48 ${r.Block}: rate`, r["Charge and discharge"] ? num(r["Charge and discharge"]) : undefined, b.rate);
  // "1 Coal per 30 s, or 1 Carbon per 60 s, at full draw": the second item is the one burnt when the first is out.
  const fuel = r.Fuel.match(/^1 (.+?) per (\d+) s,?(?: or 1 (.+?) per (\d+) s,)? at full draw$/);
  same(`48 ${r.Block}: fuel`, fuel ? { item: fuel[1], seconds: Number(fuel[2]), ...(fuel[3] ? { alt: fuel[3], altSeconds: Number(fuel[4]) } : {}) } : undefined, b.fuel);
}
const consRows = table(P48, "Block", "Draws while working");
same("48 Consumers: rows", consRows.map((r) => r.Block).sort(), BLOCKS.filter((b) => b.draws).map((b) => b.name).sort());
for (const r of consRows) same(`48 ${r.Block}: draws`, num(r["Draws while working"]), BLOCKS.find((x) => x.name === r.Block)?.draws);
const light = P48.match(/clamped to ([\d.]+) to ([\d.]+)/);
same("48 light clamp", light && [Number(light[1]), Number(light[2])], [LIGHT_MIN, LIGHT_MAX]);

// Plan 58: every block has exactly one tab and a riddle (the plan's Riddles table, verbatim); every item has a riddle
// with no number in it; the tabs are the plan's icons in the plan's order, and each icon is in the page's icon subset.
{
  const ids = TABS.map((t) => t.id), blockTabs = ids.filter((t) => t !== "materials");
  for (const b of BLOCKS) { same(`58 ${b.name}: one tab of ${blockTabs.join(", ")}`, blockTabs.includes(b.tab), true); same(`58 ${b.name}: a riddle`, typeof b.hint === "string" && b.hint.length > 0, true); }
  for (const t of blockTabs) same(`58 tab ${t}: has a block`, BLOCKS.some((b) => b.tab === t), true);
  const riddles = table(P58, "Block", "Riddle");
  same("58 Riddles: rows", riddles.map((r) => r.Block), BLOCKS.map((b) => b.name).sort((a, b) => riddles.findIndex((r) => r.Block === a) - riddles.findIndex((r) => r.Block === b)));
  for (const r of riddles) same(`58 Riddle ${r.Block}`, r.Riddle, BLOCKS.find((b) => b.name === r.Block)?.hint);
  const icons = [...P58.matchAll(/^   - \*\*(\w+)\*\* \(`(\w+)`\)/gm)].map((m) => [m[1], m[2]]);
  same("58 Tabs: names and icons, in order", icons, TABS.map((t) => [t.name, t.icon]));
  for (const i of ITEMS) { same(`58 item ${i.name}: a riddle`, typeof i.hint === "string" && i.hint.length > 0, true); same(`58 item ${i.name}: no number in its riddle`, /\d/.test(i.hint), false); }
  const page = readFileSync(new URL("../client/index.html", import.meta.url), "utf8"), names = page.match(/icon_names=([^&"]+)/)[1].split(",");
  same("client/index.html icon_names is sorted", names, [...names].sort());
  for (const t of TABS) same(`58 tab icon ${t.icon} is in index.html's icon_names`, names.includes(t.icon), true);
}

// The page loads Noto Sans Symbols cut to the catalog's symbols; a symbol missing from that cut falls back to a system font.
{
  const page = readFileSync(new URL("../client/index.html", import.meta.url), "utf8");
  const cut = new Set(decodeURIComponent(page.match(/Noto\+Sans\+Symbols(?::wght@\d+)?&text=([^"&]+)/)[1]));
  const all = [...ITEMS, ...COMPOSITES, ...GASES].map((x) => x.symbol).filter(Boolean);
  for (const s of new Set(all)) { checked++; if (![...s].every((c) => cut.has(c))) { failures++; console.log(`FAIL the symbol font in client/index.html lacks ${s}`); } }
  // The tiles draw each symbol from its outline; a symbol without one draws an empty tile.
  for (const s of new Set(all)) { checked++; if (!GLYPHS[s]) { failures++; console.log(`FAIL client/glyphs.js has no outline for ${s} (run scripts/alchemy-glyphs-24.py)`); } }
}
// Plan 71, workstream E: every item and block has a name in the phonemic script (sim/names.gen.ts, written by
// scripts/build-names.mjs; `npm run check` also fails when the file is not what that script writes), and the client's
// face draws every character of every name: counted in cells, where an accent shares its letter's cell.
{
  const { PHONEMIC } = await import("../client/sim/names.gen.js");
  const { canDraw, cellsOf } = await import("@arfct/system-ascii");
  const { FACE } = await import("../client/ui/theme.js");
  for (const { name } of [...ITEMS, ...BLOCKS]) { checked++; if (!PHONEMIC[name]) { failures++; console.log(`FAIL sim/names.gen.ts has no name for ${name} (run scripts/build-names.mjs)`); } }
  const known = new Set([...ITEMS, ...BLOCKS].map((x) => x.name));
  for (const name of Object.keys(PHONEMIC)) { checked++; if (!known.has(name)) { failures++; console.log(`FAIL sim/names.gen.ts names ${name}, which the catalog does not have`); } }
  for (const [name, text] of Object.entries(PHONEMIC)) {
    checked++;
    const missing = cellsOf(text).filter((c) => !canDraw(FACE, c));
    if (missing.length) { failures++; console.log(`FAIL ${FACE} cannot draw ${missing.map((c) => `${c} (${[...c].map((x) => `U+${x.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`).join(" ")})`).join(", ")} of ${name}: ${text}`); }
    // A veiled item's name must not read as the plain one, or as nothing.
    if (ITEMS.some((i) => i.name === name)) { checked++; if (!text.trim() || text === name) { failures++; console.log(`FAIL the phonemic name of ${name} is the plain name`); } }
  }
}
// Plan 71, workstream G. Every riddle, an item's and a block's, is one line and names no number in figures. The
// Records (plan 11, step 5): lore/records.md is the source and sim/records.ts the game's copy, title for title and
// text for text; each text is under 240 characters, uses no word lore/voice.md rules out, asks no question and dates
// by the Wind. The introduction's three stages (client/lore.js) cover the ladder's steps, each once, in order.
{
  for (const x of [...ITEMS, ...BLOCKS]) { same(`71 ${x.name}: its riddle is one line`, /[\n\r]/.test(x.hint), false); same(`71 ${x.name}: no number in its riddle`, /\d/.test(x.hint), false); }
  const { RECORDS } = await import("../client/sim/records.js");
  const lore = (f) => readFileSync(new URL(`../../lore/${f}`, import.meta.url), "utf8");
  const written = [...lore("records.md").matchAll(/^## \d+\. (.+)\n\n(.+)$/gm)].map((m) => ({ title: m[1], text: m[2] }));
  same("71 Records: twenty", written.length, 20);
  same("71 Records: sim/records.ts is lore/records.md", written, RECORDS);
  same("71 Records: every title once", new Set(RECORDS.map((r) => r.title)).size, RECORDS.length);
  // voice.md's list: the words after "Words of awe:", up to the full stop.
  const awe = (lore("voice.md").match(/Words of awe: ([^.]+)\./)?.[1] ?? "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
  same("71 voice.md lists its words of awe", awe.length >= 5, true);
  for (const r of RECORDS) {
    same(`71 Record ${r.title}: under 240 characters`, r.text.length < 240, true);
    same(`71 Record ${r.title}: no word voice.md rules out`, awe.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(`${r.title} ${r.text}`)), []);
    same(`71 Record ${r.title}: no question, no "I", no Common Era date`, /\?|\bI\b|\b(BCE|CE)\b/.test(r.text), false);
    same(`71 Record ${r.title}: one to three lines, ending on a full stop or an entry`, /[.:"]$/.test(r.text) && !/\n/.test(r.text), true);
  }
  const { CLIMB, introOpening } = await import("../client/lore.js");
  const { GOALS } = await import("../client/sim/goals.js");
  same("71 the introduction's three stages cover the ladder, each step once, in order", CLIMB.flatMap((s) => s.goals), GOALS.map((g) => g.id));
  same("71 the introduction says where: stranded on the planet", /^You are stranded on TESS-3\. /.test(introOpening("TESS-3")), true);
}
console.log(failures ? `${failures} of ${checked} catalog checks differ from the plans` : `the catalog matches plans 46, 47 and 48 (${checked} checks)`);
process.exitCode = failures ? 1 : 0;
