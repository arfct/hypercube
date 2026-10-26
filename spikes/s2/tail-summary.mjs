// Tails the deployed worker for N seconds and summarizes outcomes and any
// error lines. Usage: node tail-summary.mjs [seconds]
import { spawn } from "node:child_process";

const seconds = Number(process.argv[2] ?? 60);
const child = spawn("npx", ["wrangler", "tail", "exo-space-s2", "--format", "json"], { cwd: new URL(".", import.meta.url).pathname });
const outcomes = {};
const errors = [];
let buffer = "";
// wrangler tail --format json prints one pretty-printed object per event.
function drain() {
  let start = buffer.indexOf("{");
  while (start >= 0) {
    let depth = 0, end = -1;
    for (let i = start; i < buffer.length; i++) {
      if (buffer[i] === "{") depth++;
      else if (buffer[i] === "}" && --depth === 0) { end = i; break; }
    }
    if (end < 0) break;
    let ev = null;
    try { ev = JSON.parse(buffer.slice(start, end + 1)); } catch {}
    buffer = buffer.slice(end + 1);
    if (ev) record(ev);
    start = buffer.indexOf("{");
  }
}
const wall = [];
function record(ev) {
  const kind = ev.event?.scheduledTime ? "alarm" : ev.event?.request ? "request" : Object.keys(ev.event ?? {}).join(",") || "other";
  const key = `${kind}:${ev.outcome}`;
  outcomes[key] = (outcomes[key] ?? 0) + 1;
  if (kind === "alarm" && typeof ev.wallTime === "number") wall.push(ev.wallTime);
  if (ev.outcome !== "ok" || ev.exceptions?.length) errors.push(JSON.stringify({ outcome: ev.outcome, exceptions: ev.exceptions, logs: ev.logs?.slice(0, 3), event: ev.event }).slice(0, 600));
}
child.stdout.on("data", (chunk) => { buffer += chunk; drain(); });
child.stderr.on("data", (c) => process.stderr.write(c));
setTimeout(() => {
  child.kill();
  console.log(`tail ${seconds} s ending ${new Date().toISOString()}`);
  console.log("outcomes", JSON.stringify(outcomes));
  if (wall.length) { const s = wall.slice().sort((a, b) => a - b); console.log(`alarm wallTime ms: n ${s.length} min ${s[0]} median ${s[s.length >> 1]} p95 ${s[Math.floor(s.length * 0.95)]} max ${s[s.length - 1]}`); }
  console.log("errors", errors.length);
  for (const e of errors.slice(0, 10)) console.log(e);
  process.exit(0);
}, seconds * 1000);
