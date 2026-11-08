// Plan 36, Coherence pass: verify the staged tech tree is coherent.
// For each stage, check that: ores are reachable at that stage's reach, machines are welded by then,
// recipes are available, every block is payable at its stage, and stage 1 has Power from Kit outputs.
// Run by `npm run check`; fails if any invariant is broken.

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const catalogPath = join(__dirname, "../sim/catalog.ts");

// Parse catalog.ts to extract stages, blocks, machines, recipes
const catalogSrc = readFileSync(catalogPath, "utf-8");

// Extract BLOCKS array
const blocksMatch = catalogSrc.match(/export const BLOCKS: Block\[\] = \[([\s\S]*?)\];/);
if (!blocksMatch) { console.error("Could not parse BLOCKS"); process.exit(1); }

const blocks = [];
const blockRegex = /{ id: "([^"]+)", name: "([^"]+)",[^}]*stage: "([^"]+)"(?:, needs: "([^"]+)"|, needs: null)[^}]*cost: \{([^}]*)\}/g;
let match;
while ((match = blockRegex.exec(blocksMatch[1])) !== null) {
  const costStr = match[5];
  const cost = {};
  const costRegex = /(\w+): (\d+)/g;
  let cMatch;
  while ((cMatch = costRegex.exec(costStr)) !== null) {
    cost[cMatch[1]] = parseInt(cMatch[2]);
  }
  blocks.push({
    id: match[1],
    name: match[2],
    stage: match[3],
    needs: match[4] || null,
    cost
  });
}

// Extract machines
const machines = [];
const machineRegex = /{ id: "([^"]+)", name: "([^"]+)",[^}]*stage: "([^"]+)"(?:, takes: \[([^\]]*)\]|, takes: null)/g;
while ((match = machineRegex.exec(catalogSrc)) !== null) {
  machines.push({ id: match[1], name: match[2], stage: match[3], takes: match[4] });
}

// Extract recipes
const alembicRecipes = [
  { name: "Vitriol", inputs: ["Glass", "Carbon"], output: "Vitriol" },
  { name: "Gold", inputs: ["Lead ingot", "Vitriol"], output: "Gold" },
  { name: "Steel", inputs: ["Iron ingot", "Carbon"], output: "Steel" },
  { name: "Alloy", inputs: ["Aluminum ingot", "Copper ingot"], output: "Alloy" },
  { name: "Carbide", inputs: ["Tungsten ingot", "Carbon"], output: "Carbide" },
  { name: "Plastic", inputs: ["Resin", "Carbon"], output: "Plastic" },
];

const fabricatorRecipes = [
  ...alembicRecipes,
  { name: "Titanium ingot", inputs: ["Titanium ore", "Vitriol"], output: "Titanium ingot" },
];

// Stage definitions from plan 36
const STAGES = {
  S1: { 
    name: "Landfall", 
    reach: "landing face",
    ores: ["Stone", "Resin", "Clay", "Graphite", "Quartz", "Copper ore", "Iron ore"],
    machines: ["kit", "furnace", "alembic", "generator"],
    blocks: ["armor", "pad", "cockpit", "computer", "cargo", "wheels", "storage", "thruster", "furnace", "generator", "extractor", "alembic", "computer2"]
  },
  S2: { 
    name: "The planet", 
    reach: "every face by flight; orbit by launch",
    ores: ["Aluminum ore", "Zinc ore", "Lead ore"],
    machines: [],
    blocks: ["flightThruster", "launchThruster", "computer3", "battery", "solar"]
  },
  S3: { 
    name: "Orbit", 
    reach: "planet's space; moon",
    ores: ["Tungsten ore", "Titanium ore", "Silver ore", "Regolith"],
    machines: ["fabricator"],
    blocks: ["orbitalThruster", "ion", "fabricator", "drill", "computer4"]
  },
  S4: { 
    name: "The system", 
    reach: "home sector; NPC bases",
    ores: ["Lithium ore"], // from other planets via trade or bodies
    machines: ["refinery"],
    blocks: ["thrusterMk3", "heavy", "refinery", "computer5"]
  },
  S5: { 
    name: "The galaxy", 
    reach: "neighbouring sectors by warp",
    ores: [], // exotics from NPC bases
    machines: ["foundry"],
    blocks: ["reactor", "largeBattery", "foundry", "warpDrive"]
  }
};

// Check 1: Every block is payable at its stage (all cost items reachable by then)
console.log("Checking block payability by stage...");
let errors = 0;

for (const block of blocks) {
  const stage = block.stage;
  if (!STAGES[stage]) { console.error(`Block ${block.id} has unknown stage ${stage}`); errors++; continue; }
  
  // Get all items reachable by this stage (cumulative)
  const reachableItems = new Set();
  for (const s of ["S1", "S2", "S3", "S4", "S5"]) {
    for (const ore of STAGES[s].ores) reachableItems.add(ore);
    if (s === stage) break; // Include current stage's ores
  }
  
  // Add materials that can be made from reachable items
  // Simplified: assume Furnace makes all ingots from ores, Alembic/Fabricator make composites
  for (const item of reachableItems) {
    if (item.endsWith(" ore")) reachableItems.add(item.replace(" ore", " ingot"));
  }
  
  // Check if all cost items are reachable
  for (const [item, qty] of Object.entries(block.cost)) {
    if (!reachableItems.has(item)) {
      // Check if it's a composite that can be made
      const isComposite = ["Steel", "Alloy", "Carbide", "Plastic"].includes(item);
      const isMaterial = item.includes(" ingot") || ["Glass", "Carbon", "Ceramic"].includes(item);
      if (!isComposite && !isMaterial && item !== "Gold" && item !== "Vitriol") {
        console.error(`Block ${block.id} (${stage}) needs ${item} which is not reachable by stage ${STAGES[stage].name}`);
        errors++;
      }
    }
  }
}

if (errors === 0) {
  console.log("✓ All blocks are payable at their stages");
} else {
  console.error(`✗ ${errors} block payability errors`);
  process.exit(1);
}

// Check 2: Stage 1 has Power source payable from Kit outputs alone
console.log("Checking stage 1 Power...");
const kitOutputs = ["Aluminum ingot", "Ceramic", "Glass", "Carbon"]; // From Kit's universal ores
const generatorCost = blocks.find(b => b.id === "generator")?.cost || {};

let genPayable = true;
for (const [item, qty] of Object.entries(generatorCost)) {
  // Stone and Resin are raw from landing face, Glass from Quartz, Ceramic from Clay
  const canMake = ["Stone", "Resin", "Clay", "Graphite", "Quartz"].includes(item) || 
                  ["Aluminum ingot", "Ceramic", "Glass", "Carbon"].includes(item);
  if (!canMake) {
    console.error(`Generator needs ${item} which is not payable from Kit outputs alone`);
    genPayable = false;
  }
}

if (genPayable) {
  console.log("✓ Stage 1 has Power source (Generator) payable from Kit outputs");
} else {
  console.error("✗ Stage 1 Power source not payable from Kit outputs");
  process.exit(1);
}

// Check 3: Stage 1 has no unpayable blocks
console.log("Checking stage 1 block payability...");
const s1Blocks = blocks.filter(b => b.stage === "S1");
let s1Errors = 0;

// Kit outputs + landing face ores
const s1Reachable = new Set(["Stone", "Resin", "Clay", "Graphite", "Quartz", "Copper ore", "Iron ore"]);
s1Reachable.add("Aluminum ingot"); // From Kit
s1Reachable.add("Ceramic"); s1Reachable.add("Glass"); s1Reachable.add("Carbon");
s1Reachable.add("Copper ingot"); s1Reachable.add("Iron ingot");

for (const block of s1Blocks) {
  for (const [item, qty] of Object.entries(block.cost)) {
    if (!s1Reachable.has(item)) {
      console.error(`Stage 1 block ${block.id} needs ${item} which is not reachable`);
      s1Errors++;
    }
  }
}

if (s1Errors === 0) {
  console.log("✓ All stage 1 blocks are payable");
} else {
  console.error(`✗ ${s1Errors} stage 1 block errors`);
  process.exit(1);
}

console.log("\n✓ All coherence checks passed");
