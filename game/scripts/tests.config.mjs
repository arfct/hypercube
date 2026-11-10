// The exceptions to "a test is a file" (plan 64, Proposed 1). scripts/run-tests.mjs runs every
// scripts/check-*.mjs and scripts/*-path.mjs with no arguments in the fast tier, and every
// scripts/*-live.mjs in the live tier against a local Worker. Only what differs from that is here.
// A name in this file that matches no script fails the run, so a deleted script cannot leave a line behind.

// Tests whose names do not match the patterns.
export const extra = ["sim-run.mjs", "view-walk.mjs"];

// Arguments. One array is one run; an array of arrays is one run each.
export const args = {
  "sim-run.mjs": ["ci"],
  // The climb to the first warp on the two seeds CI gates on; `npm run climb` plays all six.
  "progression-path.mjs": [["ci", "3", "3", "--min=1.5"], ["climb", "3", "3", "--min=1.5"]],
};

// The slow tier: minutes each. CI runs it as its own job beside the fast tier.
export const slow = ["progression-path.mjs"];

// Seconds before a run is killed and reported as TIMEOUT. The default is 600 (1800 in the slow tier).
export const timeout = {};

// Live scripts that are not named *-live.mjs: an existing script's mode against a running Worker.
// "$ORIGIN" and "$CODES" are replaced with the started Worker's address and its sign-in code server.
export const live = {
  "mcp-path.mjs": ["--url", "$ORIGIN", "--codes", "$CODES"],
};

// Matched by name and not run, each with the reason. These ten drive a browser against a Worker a
// person started; they predate the sign-in gate and the menus as they are now.
const browser = "drives headless Chrome against a hand-started Worker; predates the sign-in gate";
export const exclude = {
  "builder-path.mjs": browser,
  "galaxy-path.mjs": browser,
  "gamepad-path.mjs": browser,
  "idle-path.mjs": browser,
  "projection-path.mjs": browser,
  "shipmark-path.mjs": browser,
  "surface-path.mjs": browser,
  "turn-path.mjs": browser,
  "viewfix-path.mjs": browser,
  "zoom-path.mjs": browser,
};
