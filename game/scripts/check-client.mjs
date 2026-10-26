// node --check over every client module; the client has no bundler, so this is its only check.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
const files = ["client", "client/sim", "scripts"].flatMap((d) => readdirSync(d).filter((f) => /\.m?js$/.test(f)).map((f) => `${d}/${f}`));
for (const f of files) execFileSync(process.execPath, ["--check", f], { stdio: "inherit" });
console.log(`checked ${files.length} files`);
