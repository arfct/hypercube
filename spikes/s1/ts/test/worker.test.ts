// Runs the sim inside a worker thread, where no Node API is available to the sim modules, and
// checks seed 0 against the Kotlin fixture. Also checks that src/ imports nothing from Node.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, "..", "src");
const fixtureDir = join(here, "..", "..", "fixture");

test("the sim modules import nothing from Node", () => {
  for (const file of readdirSync(srcDir)) {
    const text = readFileSync(join(srcDir, file), "utf8");
    assert.doesNotMatch(text, /from "node:|require\(|process\.|import\.meta/, `${file} touches a Node API`);
  }
});

test("seed 0 computed in a worker thread matches the Kotlin fixture", async () => {
  const worker = new Worker(join(here, "worker-entry.ts"), { workerData: { seed: 0 } });
  const fromWorker = await new Promise<string>((resolve, reject) => {
    worker.once("message", resolve);
    worker.once("error", reject);
  });
  const kotlin = JSON.parse(readFileSync(join(fixtureDir, "kotlin.json"), "utf8")) as { seeds: unknown[] };
  assert.equal(fromWorker, JSON.stringify(kotlin.seeds[0]));
});
