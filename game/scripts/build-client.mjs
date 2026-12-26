// Bundles the two client entry points with esbuild into client/dist/, which is git-ignored and
// built by dev, deploy and CI. The client's own code stays plain ES modules importing three and
// @arfct/system-ascii (the text regions); the system's fonts are served from the package, copied
// to client/dist/system-ascii/.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { build } from "esbuild";

const pkg = dirname(createRequire(import.meta.url).resolve("@arfct/system-ascii/fonts.css"));
mkdirSync("client/dist/system-ascii", { recursive: true });
for (const f of readdirSync(pkg).filter((f) => /\.woff2$|^fonts\.css$|^OFL\.txt$/.test(f))) cpSync(join(pkg, f), join("client/dist/system-ascii", f));

// The commit a feedback report names.
const sha = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

const watch = process.argv.includes("--watch");
const options = {
  entryPoints: ["client/main.js", "client/build.js", "client/discord-sdk.js"],
  bundle: true, format: "esm", target: "es2022", outdir: "client/dist",
  define: { __BUILD_SHA__: JSON.stringify(sha.slice(0, 12)) },
  minify: !watch, sourcemap: watch, logLevel: "info",
  // system-ascii's dom.css is adopted into each paint layer's shadow root (client/ui/paint.js).
  loader: { ".css": "text" },
};
await build(options);
