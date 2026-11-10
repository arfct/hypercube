// The built sim is committed (client/sim/*.js from sim/*.ts), and the client and every test run the
// built copy. This fails when the two are out of step in a way `git diff` does not show (plan 64,
// workstream A): a built file with no source (tsc never deletes its outputs), a source with no built
// file, and, with --committed, anything under client/sim that differs from the commit after a
// rebuild, including a file that is new and not yet added.
//   node scripts/sim-drift.mjs               the two orphan checks (part of `npm run check`)
//   node scripts/sim-drift.mjs --committed   and the comparison with the commit (CI, after a build)
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const GAME = join(dirname(fileURLToPath(import.meta.url)), "..");
const names = (sub, ext) => readdirSync(join(GAME, sub)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort();
const sources = names("sim", ".ts"), built = names(join("client", "sim"), ".js");
const problems = [];
for (const n of built) if (!sources.includes(n)) problems.push(`client/sim/${n}.js has no sim/${n}.ts: delete it (git rm game/client/sim/${n}.js)`);
for (const n of sources) if (!built.includes(n)) problems.push(`sim/${n}.ts has no client/sim/${n}.js: run npm run build:sim`);
for (const f of readdirSync(join(GAME, "client", "sim"))) if (!f.endsWith(".js")) problems.push(`client/sim/${f} is not a built module`);

if (process.argv.includes("--committed")) {
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all", "--", "client/sim"], { cwd: GAME, encoding: "utf8" }).trimEnd();
  if (status) problems.push(`client/sim differs from the commit after a rebuild; run npm run build:sim and commit the result:\n${status}`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`sim: ${sources.length} sources, ${built.length} built modules, none orphaned${process.argv.includes("--committed") ? ", all as committed" : ""}`);
