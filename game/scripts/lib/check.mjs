// The shared check helper for test scripts (plan 64, workstream A). A script imports `check`, calls
// it once per claim and needs nothing else: a failed check makes the process exit 1 when it ends,
// which is what scripts/run-tests.mjs reads. The scripts written before this keep their own copy.
//   import { check, finish } from "./lib/check.mjs";
//   check("the pool pays for the frame", pool.Iron >= 2, `Iron ${pool.Iron}`);
//   finish();   // optional: prints the tally
let passed = 0, failed = 0;

/** Prints `ok   label` or `FAIL label (extra)` and counts it. Returns the result as a boolean. */
export function check(label, ok, extra = "") {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra !== "" && extra !== undefined ? ` (${extra})` : ""}`);
  if (ok) passed++; else failed++;
  return !!ok;
}

/** How many checks have passed and failed so far. */
export const tally = () => ({ passed, failed });

/** Prints the tally. The exit code is set either way; this only says it out loud. */
export function finish() {
  console.log(failed ? `${failed} of ${passed + failed} failed` : `${passed} ok`);
  if (failed) process.exitCode = 1;
}

// A script that never calls finish(), or returns early, still fails when a check did.
process.on("exit", () => { if (failed && !process.exitCode) process.exitCode = 1; });
