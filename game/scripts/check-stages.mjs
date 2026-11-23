// Plan 36, Coherence pass: the staged tech tree, checked against the catalog itself (the built sim,
// so run after `npm run build:sim`, as `npm run check` does). Per stage, from the ores that stage
// reaches, it grows what the crew can make and weld to a fixpoint: a raw refines in any refiner
// welded (the Crucible always), a recipe runs in an alchemy machine welded, a block is welded once its
// stage is open, the block it needs is welded and every item of its cost can be made. The next
// stage's ores open only when its gate thruster is welded; the gases once a Condenser is (the climb
// reaches terran and exotic worlds by then). It fails when a block cannot be welded at its own
// stage, when a thruster's fuel or the Folding Core's cannot be made at its stage, or when stage 1's
// Power cannot be paid from the Crucible's outputs and the raws alone.
import { BLOCKS, MACHINES, RECIPES, ALCHEMY_ONLY, GASES, itemOf, blockOf } from "../client/sim/index.js";

// The ores each stage adds (plan 36, Where the ores lie), and the block whose weld opens them.
const STAGES = [
  { stage: "S1", gate: null, adds: ["Stone", "Resin", "Clay", "Coal", "Quartz", "Copper ore", "Iron ore"] },
  { stage: "S2", gate: "flightThruster", adds: ["Aluminum ore", "Zinc ore", "Lead ore"] },
  { stage: "S3", gate: "launchThruster", adds: ["Tungsten ore", "Titanium ore", "Silver ore", "Regolith"] },
  { stage: "S4", gate: "thrusterMk3", adds: ["Lithium ore", "Isotope", "Lattice"] },
  { stage: "S5", gate: null, adds: [] },
];
const stageNo = (s) => Number(String(s).slice(1));
const kit = MACHINES.find((m) => m.id === "kit");

const items = new Set(), welded = new Set(), at = {};
const refines = (raw) => itemOf(raw)?.refinesTo ?? null;
const payable = (id) => Object.keys(blockOf(id).cost).every((k) => items.has(k));
function grow(open) {
  for (let changed = true; changed; ) {
    changed = false;
    const add = (k) => { if (k && !items.has(k)) { items.add(k); changed = true; } };
    for (const raw of [...items]) {
      const out = refines(raw);
      if (!out || ALCHEMY_ONLY.includes(raw)) continue;
      const byKit = kit.takes.includes(raw);
      const byRefiner = MACHINES.some((m) => m.kind === "refiner" && m.id !== "kit" && welded.has(m.block) && (!m.takes || m.takes.includes(raw)));
      if (byKit || byRefiner) add(out);
    }
    if (welded.has("condenser")) for (const g of GASES) add(g.name);
    for (const r of RECIPES) if (r.machines.some((m) => welded.has(m)) && r.inputs.every((k) => items.has(k))) add(r.name);
    for (const b of BLOCKS) {
      if (welded.has(b.id) || stageNo(b.stage) > open || (b.needs && !welded.has(b.needs)) || !payable(b.id)) continue;
      welded.add(b.id); at[b.id] = open; changed = true;
    }
  }
}

const problems = [];
// Stage 1's Power before any refiner runs: a Power block paid from the raws and the Crucible's outputs.
{
  for (const k of STAGES[0].adds) items.add(k);
  for (const raw of STAGES[0].adds) if (kit.takes.includes(raw) && refines(raw)) items.add(refines(raw));
  const power = BLOCKS.filter((b) => b.stage === "S1" && b.makes && !b.needs && payable(b.id)).map((b) => b.id);
  if (!power.length) problems.push("stage 1: no Power block payable from the Crucible's outputs and the raws alone; the Furnace cannot start");
  else console.log(`stage 1 Power from the Crucible alone: ${power.join(", ")}`);
}
for (const [i, s] of STAGES.entries()) {
  // The stage opens on what the last one reached; its ores come only once its gate is welded.
  grow(i + 1);
  if (s.gate && !welded.has(s.gate)) { problems.push(`${s.stage}: its gate ${s.gate} cannot be welded from stage ${i}'s ores`); break; }
  for (const k of s.adds) items.add(k);
  grow(i + 1);
  for (const b of BLOCKS.filter((q) => q.stage === s.stage && !welded.has(q.id))) {
    const missing = Object.keys(b.cost).filter((k) => !items.has(k));
    problems.push(`${s.stage}: ${b.id} cannot be welded (${b.needs && !welded.has(b.needs) ? `needs ${b.needs}; ` : ""}missing ${missing.join(", ") || "nothing"})`);
  }
  for (const b of BLOCKS.filter((q) => q.stage === s.stage && welded.has(q.id))) {
    const fuel = b.burns?.item ?? b.jump?.item;
    if (fuel && !items.has(fuel)) problems.push(`${s.stage}: ${b.id} burns ${fuel}, which cannot be made at its stage`);
  }
  console.log(`${s.stage}: ${BLOCKS.filter((b) => at[b.id] === i + 1).map((b) => b.id).join(", ") || "(nothing new)"}`);
}
if (problems.length) { for (const p of problems) console.log(`FAIL ${p}`); console.log(`${problems.length} stage problems`); process.exit(1); }
console.log(`the stages are coherent: all ${BLOCKS.length} blocks weldable, each at its own stage`);
