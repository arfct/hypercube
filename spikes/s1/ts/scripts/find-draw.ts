import { randomFromLong } from "../src/kotlinRandom.ts";

const r = randomFromLong(Number(process.argv[2] ?? "7"));
const targets = process.argv.slice(3).map(Number);
for (let i = 0; i < 40000; i++) {
  const v = r.nextFloat();
  for (const t of targets) if (Math.abs(v - t) < 2e-7) console.log(`draw ${i}: ${v} (target ${t})`);
}
