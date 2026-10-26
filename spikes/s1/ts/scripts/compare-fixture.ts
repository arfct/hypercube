// Compares a fixture produced elsewhere (for example by the worker) with the Kotlin fixture,
// ignoring the generator label. Run: node scripts/compare-fixture.ts <a.json> <b.json>
import { readFileSync } from "node:fs";

const canonical = (path: string): string => {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as { generator?: string };
  delete parsed.generator;
  return JSON.stringify(parsed);
};

const [a, b] = process.argv.slice(2);
const same = canonical(a) === canonical(b);
console.log(`${a} is ${same ? "identical to" : "DIFFERENT from"} ${b} (generator label ignored)`);
process.exit(same ? 0 : 1);
