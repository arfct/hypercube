// Tails the deployed worker for N seconds and summarizes outcomes and any
// error lines. Usage: node tail-summary.mjs [seconds]
import { spawn } from "node:child_process";

const seconds = Number(process.argv[2] ?? 60);
const child = spawn("npx", ["wrangler", "tail", "exo-space-s2", "--format", "json"], { cwd: new URL(".", import.meta.url).pathname });
const outcomes = {};
const errors = [];
let buffer = "";
child.stdout.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.startsWith("{")) continue;
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    const kind = ev.event?.scheduledTime ? "alarm" : ev.event?.request ? "request" : Object.keys(ev.event ?? {}).join(",") || "other";
    const key = `${kind}:${ev.outcome}`;
    outcomes[key] = (outcomes[key] ?? 0) + 1;
    if (ev.outcome !== "ok" || ev.exceptions?.length) errors.push(JSON.stringify({ outcome: ev.outcome, exceptions: ev.exceptions, logs: ev.logs?.slice(0, 3), event: ev.event }).slice(0, 600));
  }
});
child.stderr.on("data", (c) => process.stderr.write(c));
setTimeout(() => {
  child.kill();
  console.log(`tail ${seconds} s ending ${new Date().toISOString()}`);
  console.log("outcomes", JSON.stringify(outcomes));
  console.log("errors", errors.length);
  for (const e of errors.slice(0, 10)) console.log(e);
  process.exit(0);
}, seconds * 1000);
