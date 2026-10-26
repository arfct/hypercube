// Bundles the two client entry points with esbuild into client/dist/, which is git-ignored and
// built by dev, deploy and CI. The client's own code stays plain ES modules importing three.
import { build } from "esbuild";

const watch = process.argv.includes("--watch");
const options = {
  entryPoints: ["client/main.js", "client/build.js"],
  bundle: true, format: "esm", target: "es2022", outdir: "client/dist",
  minify: !watch, sourcemap: watch, logLevel: "info",
};
await build(options);
