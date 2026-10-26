// Worker body for worker.test.ts: computes one seed's record and posts it back as JSON.
import { parentPort, workerData } from "node:worker_threads";
import { seedRecord } from "../src/fixture.ts";

parentPort?.postMessage(JSON.stringify(seedRecord((workerData as { seed: number }).seed)));
