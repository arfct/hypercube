// Checks the catalogs of plans 46, 47 and 48 against the built sim catalog (client/sim/catalog.js,
// from sim/catalog.ts): every row of every table, in order, and the few rules the plans state in
// prose. A number changes in the plan and in sim/catalog.ts together, or this fails.
// Usage: node scripts/check-catalog.mjs (after npm run build:sim)
import { readFileSync } from "node:fs";
import { ITEMS, COMPOSITES, MACHINES, BLOCKS, FIXED_BATCHES, LAB_RESERVE, LIGHT_MIN, LIGHT_MAX, SHIP_HOLDS_PER_COCKPIT, SHIP_HOLDS_PER_CARGO, BASE_HOLDS, BASE_HOLDS_PER_STORAGE, DRILL_BONUS, DRILLS_MAX } from "../client/sim/catalog.js";

const plan = (n) => readFileSync(new URL(`../../plans/${n}`, import.meta.url), "utf8");
const P46 = plan("46-materials.md"), P47 = plan("47-blocks.md"), P48 = plan("48-power.md");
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
const costOf = (s) => list(s).map((part) => { const [n, ...name] = part.split(" "); return [name.join(" "), Number(n)]; });
const minus = (s) => s.replace(/\u2212/g, "-");
const num = (s) => Number((s.match(/[\d.]+/) ?? [NaN])[0]);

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
  same(`46 Material ${r.Material}: from`, list(r.From).sort(), raws.filter((i) => i.refinesTo === r.Material).map((i) => i.name).sort());
}
const compRows = table(P46, "Composite", "Symbol", "Inputs", "First uses");
same("46 Composites: rows", compRows.map((r) => r.Composite), COMPOSITES.map((c) => c.name));
for (const r of compRows) { const c = COMPOSITES.find((x) => x.name === r.Composite) ?? {}; same(`46 Composite ${r.Composite}: symbol`, r.Symbol, c.symbol); same(`46 Composite ${r.Composite}: inputs`, list(r.Inputs), c.inputs); }
const machRows = table(P46, "Machine", "Symbol", "Grid", "Takes", "Batch", "Time", "Power", "Rung");
same("46 Machines: rows", machRows.map((r) => r.Machine.replace(/\s*\(.*\)/, "")), MACHINES.map((m) => m.name));
for (const r of machRows) {
  const m = MACHINES.find((x) => x.name === r.Machine.replace(/\s*\(.*\)/, "")) ?? {};
  const batch = r.Batch.match(/^(\d+)(?: raw| \+ \d+)? to (\d+)$/);
  same(`46 Machine ${m.name}: symbol`, r.Symbol, m.symbol);
  same(`46 Machine ${m.name}: grid`, r.Grid, m.grid);
  same(`46 Machine ${m.name}: takes`, r.Takes === "every raw that refines" ? null : r.Takes === "two materials or Compound" ? "lab" : list(r.Takes), m.kind === "lab" ? "lab" : m.takes);
  same(`46 Machine ${m.name}: batch`, batch ? [Number(batch[1]), Number(batch[2])] : r.Batch, [m.batchIn, m.batchOut]);
  same(`46 Machine ${m.name}: time`, num(r.Time), m.seconds);
  same(`46 Machine ${m.name}: power`, r.Power === "none" ? 0 : num(r.Power), m.power);
  same(`46 Machine ${m.name}: rung`, r.Rung, m.rung);
}
const fixed = P46.match(/Regolith refines at (\d+) to (\d+) and Scrap at (\d+) to (\d+)/);
same("46 Regolith and Scrap batches", fixed && fixed.slice(1).map(Number), [FIXED_BATCHES.Regolith.in, FIXED_BATCHES.Regolith.out, FIXED_BATCHES.Scrap.in, FIXED_BATCHES.Scrap.out]);
same("46 the Lab's reserve", num(P46.match(/reserve of \d+/)?.[0] ?? ""), LAB_RESERVE);

// Plan 47.
const blockRows = table(P47, "Block", "Symbol", "Grid", "Shape", "Cost", "Power", "Does", "Needs", "Rung");
same("47 Blocks: rows", blockRows.map((r) => r.Block), BLOCKS.map((b) => b.name));
const powerOf = (b) => (b.solar ? `+${b.makes} × light` : b.makes ? `+${b.makes}` : b.draws ? `-${b.draws}` : b.rate && b.id !== "cockpit" ? `±${b.rate}` : "");
for (const r of blockRows) {
  const b = BLOCKS.find((x) => x.name === r.Block) ?? { cost: {} };
  same(`47 ${r.Block}: symbol`, r.Symbol, b.symbol);
  same(`47 ${r.Block}: grid`, r.Grid, b.grid);
  same(`47 ${r.Block}: shape`, r.Shape, b.shape);
  same(`47 ${r.Block}: cost`, costOf(r.Cost), Object.entries(b.cost));
  same(`47 ${r.Block}: power`, minus(r.Power), powerOf(b));
  same(`47 ${r.Block}: does`, r.Does, b.does);
  same(`47 ${r.Block}: needs`, r.Needs || null, b.needs ? BLOCKS.find((x) => x.id === b.needs).name : null);
  same(`47 ${r.Block}: rung`, r.Rung, b.rung);
  const holds = r.Does.match(/holds (\d+)/), stores = r.Does.match(/stores (\d+) U|a (\d+) U battery/);
  same(`47 ${r.Block}: holds`, holds ? Number(holds[1]) : undefined, b.holds);
  if (stores) same(`47 ${r.Block}: stores`, Number(stores[1] ?? stores[2]), b.store);
}
const cap = Object.fromEntries(table(P47, "Grid", "Holds").map((r) => [r.Grid, r.Holds.match(/\d+/g).map(Number)]));
same("47 Capacity: ship", cap.Ship, [SHIP_HOLDS_PER_COCKPIT, SHIP_HOLDS_PER_CARGO]);
same("47 Capacity: base", cap.Base, [BASE_HOLDS, BASE_HOLDS_PER_STORAGE]);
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
  const fuel = r.Fuel.match(/^1 (.+?) per (\d+) s at full draw$/);
  same(`48 ${r.Block}: fuel`, fuel ? { item: fuel[1], seconds: Number(fuel[2]) } : undefined, b.fuel);
}
const consRows = table(P48, "Block", "Draws while working");
same("48 Consumers: rows", consRows.map((r) => r.Block).sort(), BLOCKS.filter((b) => b.draws).map((b) => b.name).sort());
for (const r of consRows) same(`48 ${r.Block}: draws`, num(r["Draws while working"]), BLOCKS.find((x) => x.name === r.Block)?.draws);
const light = P48.match(/clamped to ([\d.]+) to ([\d.]+)/);
same("48 light clamp", light && [Number(light[1]), Number(light[2])], [LIGHT_MIN, LIGHT_MAX]);

// The page loads Noto Sans Symbols cut to the catalog's symbols; a symbol missing from that cut falls back to a system font.
{
  const page = readFileSync(new URL("../client/index.html", import.meta.url), "utf8");
  const cut = new Set(decodeURIComponent(page.match(/Noto\+Sans\+Symbols&text=([^"&]+)/)[1]));
  const all = [...ITEMS, ...COMPOSITES, ...MACHINES, ...BLOCKS].map((x) => x.symbol).filter(Boolean);
  for (const s of new Set(all)) { checked++; if (![...s].every((c) => cut.has(c))) { failures++; console.log(`FAIL the symbol font in client/index.html lacks ${s}`); } }
}
console.log(failures ? `${failures} of ${checked} catalog checks differ from the plans` : `the catalog matches plans 46, 47 and 48 (${checked} checks)`);
process.exitCode = failures ? 1 : 0;
