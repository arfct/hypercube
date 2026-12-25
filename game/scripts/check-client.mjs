// node --check over every client module before esbuild bundles it (scripts/build-client.mjs).
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
const files = ["client", "client/render", "client/revision", "client/sim", "client/ui", "scripts"].flatMap((d) => readdirSync(d).filter((f) => /\.m?js$/.test(f)).map((f) => `${d}/${f}`));
for (const f of files) execFileSync(process.execPath, ["--check", f], { stdio: "inherit" });
console.log(`checked ${files.length} files`);
