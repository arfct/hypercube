// Writes fixture/ts.json. Run: node scripts/generate.ts
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFixture } from "../src/fixture.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, "..", "..", "fixture", "ts.json");

const started = performance.now();
const fixture = buildFixture();
const text = JSON.stringify(fixture);
writeFileSync(outPath, text + "\n");
console.log(`wrote ${text.length + 1} bytes to fixture/ts.json in ${(performance.now() - started).toFixed(0)} ms`);
