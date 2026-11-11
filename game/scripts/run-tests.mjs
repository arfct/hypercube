// Runs the tests (plan 64, Proposed 1). A test is a file: every scripts/check-*.mjs and
// scripts/*-path.mjs is run, in parallel, and every one is reported whether or not another failed.
// scripts/tests.config.mjs holds only the exceptions (arguments, the slow tier, exclusions).
//   node scripts/run-tests.mjs                 the fast and slow tiers (npm test)
//   node scripts/run-tests.mjs --tier=fast     one tier: fast, slow or live (repeat or comma-separate)
//   node scripts/run-tests.mjs trade mass      only the runs whose name contains one of the words
//   node scripts/run-tests.mjs --list          what would run, and what is excluded and why
//   node scripts/run-tests.mjs --jobs=4        runs at a time (default: the machine's cores; live: 1)
//   node scripts/run-tests.mjs --self-test     the runner against fixtures: one passes, one fails, one hangs
// The live tier (*-live.mjs) needs a running Worker: the runner starts one with scripts/lib/worker.mjs
// and passes its address in the environment, or uses the one at EXO_ORIGIN if that is already set.
// A test passes when its process exits 0. The sim is run from its built copy, so build it first
// (`npm test` does, through pretest).
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, existsSync, mkdtempSync, writeFileSync, appendFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const TIERS = ["fast", "slow", "live"];
const DEFAULT_TIMEOUT = { fast: 600, slow: 1800, live: 900 };

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const values = (name) => argv.filter((a) => a.startsWith(`--${name}=`)).flatMap((a) => a.slice(name.length + 3).split(",")).filter(Boolean);
const words = argv.filter((a) => !a.startsWith("--"));

if (flag("self-test")) process.exit(selfTest());

const dir = resolve(values("dir")[0] ?? HERE);
const plan = await discover(dir);
const tiers = values("tier").length ? values("tier") : ["fast", "slow"];
for (const t of tiers) if (!TIERS.includes(t)) { console.error(`unknown tier "${t}": one of ${TIERS.join(", ")}`); process.exit(2); }
const runs = plan.runs.filter((r) => tiers.includes(r.tier) && (!words.length || words.some((w) => r.name.includes(w))));

console.log(plan.count);
if (flag("list")) {
  for (const t of TIERS) for (const r of plan.runs.filter((r) => r.tier === t)) console.log(`${t.padEnd(5)} ${r.name}`);
  for (const [file, why] of Object.entries(plan.excluded)) console.log(`skip  ${file}: ${why}`);
  process.exit(0);
}
if (words.length && !runs.length) { console.error(`no test in ${tiers.join(", ")} matches ${words.join(", ")}`); process.exit(2); }

// The live tier's Worker: one for the run, started here unless the caller points at one.
let worker = null, liveVars = {};
if (tiers.includes("live")) {
  if (process.env.EXO_ORIGIN) { liveVars = { EXO_ORIGIN: process.env.EXO_ORIGIN, EXO_CODES_URL: process.env.EXO_CODES_URL ?? "" }; console.log(`live: using the Worker at ${process.env.EXO_ORIGIN}`); }
  else {
    const { startWorker, liveEnv } = await import("./lib/worker.mjs");
    const t0 = Date.now();
    try { worker = await startWorker(); } catch (e) { console.error(`live: the Worker did not start\n${e.message}`); process.exit(1); }
    liveVars = liveEnv(worker);
    console.log(`live: wrangler dev answers at ${worker.origin} after ${secs(Date.now() - t0)} s (log: ${worker.log})`);
  }
}
const stopWorker = async () => { if (worker) { const w = worker; worker = null; await w.stop(); } };
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => { await stopWorker(); process.exit(130); });

const jobs = Math.max(1, Number(values("jobs")[0]) || (tiers.includes("live") ? 1 : availableParallelism()));
console.log(`running ${runs.length} (${TIERS.filter((t) => tiers.includes(t)).map((t) => `${t} ${runs.filter((r) => r.tier === t).length}`).join(", ")}), ${jobs} at a time\n`);
const started = Date.now();
const results = await pool(runs, jobs, async (r) => {
  const res = await runOne(r);
  console.log(`${label(res)} ${r.name}  ${secs(res.ms)} s`);
  return res;
});
const wall = Date.now() - started;
await stopWorker();

// Each failure's output, then the table: name, result, seconds.
const failed = results.filter((r) => r.result !== "ok");
for (const r of failed) {
  const lines = r.output.trimEnd().split("\n");
  const fails = lines.filter((l) => /^FAIL\b/.test(l));
  console.log(`\n--- ${r.run.name}: ${r.result}${r.result === "FAIL" ? ` (exit ${r.code})` : ""} ---`);
  if (fails.length && lines.length > 60) console.log(fails.join("\n") + "\n...");
  console.log(lines.slice(-60).join("\n"));
}
const width = Math.max(4, ...results.map((r) => r.run.name.length));
console.log(`\n${"test".padEnd(width)}  result   seconds`);
for (const r of results) console.log(`${r.run.name.padEnd(width)}  ${r.result.padEnd(7)}  ${secs(r.ms).padStart(7)}`);
const summary = `${results.length - failed.length} passed, ${failed.length} failed, ${results.length} run in ${secs(wall)} s`;
console.log(`\n${summary}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = results.map((r) => `| \`${r.run.name}\` | ${r.result} | ${secs(r.ms)} |`).join("\n");
  try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${tiers.join(" + ")} tier: ${summary}\n\n| test | result | seconds |\n|---|---|---|\n${rows}\n\n`); } catch {}
}
process.exit(failed.length ? 1 : 0);

function secs(ms) { return (ms / 1000).toFixed(1); }
function label(res) { return res.result === "ok" ? "ok     " : res.result.padEnd(7); }

/** The scripts in a directory as runs, with the config's exceptions applied, and the line that counts them. */
async function discover(dir) {
  const configPath = join(dir, "tests.config.mjs");
  const config = existsSync(configPath) ? await import(pathToFileURL(configPath).href) : {};
  const { extra = [], args = {}, slow = [], timeout = {}, live = {}, exclude = {} } = config;
  const files = readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort();
  const isLive = (f) => /-live\.mjs$/.test(f);
  const named = files.filter((f) => /^check-.*\.mjs$/.test(f) || /-path\.mjs$/.test(f) || isLive(f));
  // Every name the config mentions must be a script, and must mean something.
  const problems = [];
  for (const [key, names] of Object.entries({ extra, args: Object.keys(args), slow, timeout: Object.keys(timeout), live: Object.keys(live), exclude: Object.keys(exclude) }))
    for (const f of names) if (!files.includes(f)) problems.push(`tests.config.mjs ${key}: no script named ${f}`);
  for (const f of extra) if (named.includes(f)) problems.push(`tests.config.mjs extra: ${f} is already found by name`);
  for (const f of Object.keys(exclude)) if (!named.includes(f)) problems.push(`tests.config.mjs exclude: ${f} is not found by name, so there is nothing to exclude`);
  for (const f of Object.keys(exclude)) if (extra.includes(f) || slow.includes(f) || f in args) problems.push(`tests.config.mjs: ${f} is excluded and also configured`);
  if (problems.length) { console.error(problems.join("\n")); process.exit(2); }

  const kept = named.filter((f) => !(f in exclude));
  const scripts = [...kept, ...extra].sort();
  const runs = [];
  const add = (file, a, tier) => runs.push({ file, args: a, tier, name: [file, ...a].join(" "), timeout: (timeout[file] ?? DEFAULT_TIMEOUT[tier]) * 1000, path: join(dir, file) });
  for (const file of scripts) {
    const tier = isLive(file) ? "live" : slow.includes(file) ? "slow" : "fast";
    const a = args[file] ?? [];
    for (const one of Array.isArray(a[0]) ? a : [a]) add(file, one, tier);
  }
  for (const [file, a] of Object.entries(live)) add(file, a, "live");
  const per = TIERS.map((t) => `${t} ${runs.filter((r) => r.tier === t).length}`).join(", ");
  const count = `${named.length} scripts found by name, less ${Object.keys(exclude).length} excluded, plus ${extra.length} named in the config: ${scripts.length} scripts, ${runs.length} runs (${per})`;
  return { runs, excluded: exclude, count };
}

/** One run: the script as a child process, its output kept, killed at its timeout. */
function runOne(run) {
  return new Promise((done) => {
    const t0 = Date.now();
    const a = run.args.map((x) => x.replace("$ORIGIN", liveVars.EXO_ORIGIN ?? "").replace("$CODES", liveVars.EXO_CODES_URL ?? ""));
    const child = spawn(process.execPath, [run.path, ...a], { cwd: dirname(run.path) === HERE ? join(HERE, "..") : dirname(run.path), env: { ...process.env, ...(run.tier === "live" ? liveVars : {}) }, stdio: ["ignore", "pipe", "pipe"] });
    let output = "", timedOut = false;
    const keep = (b) => { output += b; if (output.length > 4_000_000) output = output.slice(-2_000_000); };
    child.stdout.on("data", keep); child.stderr.on("data", keep);
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, run.timeout);
    child.on("error", (e) => { clearTimeout(timer); done({ run, result: "FAIL", code: -1, ms: Date.now() - t0, output: output + String(e) }); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const result = timedOut ? "TIMEOUT" : code === 0 ? "ok" : "FAIL";
      done({ run, result, code: code ?? signal, ms: Date.now() - t0, output: timedOut ? `${output}\nkilled after ${run.timeout / 1000} s` : output });
    });
  });
}

/** Maps items through fn, `n` at a time, keeping the order of the list. */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

/**
 * The runner against fixtures in a scratch directory: a passing script, a failing one (through
 * lib/check.mjs, with no exit call of its own), one that hangs past its timeout, one excluded and
 * one whose name is not a test's. The run must report all three that ran, in the table, and exit 1.
 * Returns this process's exit code: 0 when the runner behaved.
 */
function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), "run-tests-self-"));
  const lib = pathToFileURL(join(HERE, "lib", "check.mjs")).href;
  writeFileSync(join(dir, "good-path.mjs"), `import { check } from ${JSON.stringify(lib)};\ncheck("one is one", 1 === 1);\n`);
  writeFileSync(join(dir, "check-bad.mjs"), `import { check } from ${JSON.stringify(lib)};\ncheck("this holds", true);\ncheck("one is two", 1 === 2, "1 !== 2");\n`);
  writeFileSync(join(dir, "hang-path.mjs"), `setInterval(() => {}, 1000);\n`);
  writeFileSync(join(dir, "skipped-path.mjs"), `process.exit(1);\n`);
  writeFileSync(join(dir, "helper.mjs"), `process.exit(1);\n`);
  writeFileSync(join(dir, "tests.config.mjs"), `export const timeout = { "hang-path.mjs": 1 };\nexport const exclude = { "skipped-path.mjs": "a fixture that must not run" };\n`);
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), `--dir=${dir}`], { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: "" } });
  const out = r.stdout + r.stderr;
  console.log(out.trimEnd().split("\n").map((l) => `  | ${l}`).join("\n"));
  const table = out.slice(out.lastIndexOf("\ntest "));
  const claims = [
    ["the run exits 1", r.status === 1, `exit ${r.status}`],
    ["the passing script is in the table as ok", /^good-path\.mjs\s+ok\s+\d/m.test(table)],
    ["the failing script is in the table as FAIL", /^check-bad\.mjs\s+FAIL\s+\d/m.test(table)],
    ["the hanging script is in the table as TIMEOUT", /^hang-path\.mjs\s+TIMEOUT\s+\d/m.test(table)],
    ["the failing script's FAIL line is printed", /^FAIL one is two \(1 !== 2\)$/m.test(out)],
    ["the excluded script and the helper did not run", !/^skipped-path|^helper/m.test(table)],
    ["the count is the files found by name less the exclusions", out.includes("4 scripts found by name, less 1 excluded, plus 0 named in the config: 3 scripts, 3 runs")],
    ["the tally reads 1 passed, 2 failed, 3 run", /1 passed, 2 failed, 3 run/.test(out)],
  ];
  let bad = 0;
  for (const [what, ok, extra] of claims) { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ` (${extra})` : ""}`); if (!ok) bad++; }
  console.log(bad ? `self-test: ${bad} failed` : "self-test: the runner reports every result and fails the run");
  return bad ? 1 : 0;
}
