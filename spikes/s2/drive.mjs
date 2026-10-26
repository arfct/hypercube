// Drives the S2 worlds once: two WebSocket clients on each world for CONNECT
// seconds, disconnect, wait ABSENCE seconds, reconnect, and record every
// status JSON with wall times. Usage:
//   node drive.mjs [baseUrl] [runId] [connectSeconds] [absenceSeconds]
import { writeFileSync, mkdirSync } from "node:fs";
import { initial, tick, ORBIT_RATE, SHIP_SPEED } from "./src/sim.mjs";

const [, , base = "https://exo-space-s2.arfct.workers.dev", runId = `run-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`, connectArg = "60", absenceArg = "600"] = process.argv;
const CONNECT = Number(connectArg) * 1000;
const ABSENCE = Number(absenceArg) * 1000;
const wsBase = base.replace(/^http/, "ws");
const record = { runId, base, startedAt: new Date().toISOString(), events: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

function note(label, data = {}) {
  const entry = { at: now(), label, ...data };
  record.events.push(entry);
  console.log(`${entry.at} ${label}`, JSON.stringify(data).slice(0, 200));
  return entry;
}

async function status(world) {
  const started = performance.now();
  const res = await fetch(`${base}/parties/world-${world}/${runId}/status`);
  const body = await res.json();
  return { ...body, roundTripMs: Math.round(performance.now() - started) };
}

async function reset(world, epoch) {
  const res = await fetch(`${base}/parties/world-${world}/${runId}/reset?epoch=${epoch}`, { method: "POST" });
  return res.json();
}

function connect(world, tag) {
  const started = performance.now();
  const ws = new WebSocket(`${wsBase}/parties/world-${world}/${runId}`);
  const client = { world, tag, ws, hello: null, helloMs: null, ticks: 0 };
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "hello") {
        client.helloMs = Math.round(performance.now() - started);
        client.hello = msg;
        resolve(client);
      } else if (msg.type === "tick") client.ticks += 1;
    });
    ws.addEventListener("error", reject);
    ws.addEventListener("close", () => (client.closedAt = now()));
  });
  return ready;
}

async function roundTrip(path) {
  const started = performance.now();
  const res = await fetch(`${base}${path}`);
  const body = await res.json();
  return { ms: performance.now() - started, body };
}

// Tick-replay cost measured two ways: inside the Durable Object by round
// trip difference (its clock is frozen during a request), and locally in Node.
async function bench() {
  const sizes = [100000, 1000000];
  const remote = {};
  for (const n of sizes) {
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push((await roundTrip(`/parties/world-b/${runId}/bench?ticks=${n}`)).ms);
    remote[n] = Math.min(...runs);
  }
  const baseline = Math.min(...(await Promise.all([1, 2, 3].map(() => roundTrip(`/parties/world-b/${runId}/status`).then((r) => r.ms)))));
  const perTickRemoteNs = ((remote[1000000] - remote[100000]) / 900000) * 1e6;
  const local = initial(0);
  const started = performance.now();
  for (let i = 0; i < 1000000; i++) tick(local);
  const perTickLocalNs = ((performance.now() - started) / 1000000) * 1e6;
  const extrapolate = (ns) => Object.fromEntries([["1h", 3600], ["24h", 86400], ["72h", 259200]].map(([k, s]) => [k, { ticksAt1Hz: s, msAt1Hz: +((s * ns) / 1e6).toFixed(1), ticksAt60Hz: s * 60, msAt60Hz: +((s * 60 * ns) / 1e6).toFixed(0) }]));
  return { remoteRoundTripMs: { ...remote, statusBaseline: baseline }, perTickRemoteNs: +perTickRemoteNs.toFixed(1), perTickLocalNs: +perTickLocalNs.toFixed(1), replayRemote: extrapolate(perTickRemoteNs), replayLocal: extrapolate(perTickLocalNs) };
}

function compare(a, b) {
  const dAngle = Math.abs(a.state.bodyAngle - b.state.bodyAngle);
  const angleDiff = Math.min(dAngle, 2 * Math.PI - dAngle);
  const shipDiff = Math.hypot(a.state.ship[0] - b.state.ship[0], a.state.ship[1] - b.state.ship[1]);
  return {
    simTimeA: a.simTime, simTimeB: b.simTime, simTimeDiff: a.simTime - b.simTime,
    angleDiff, angleWithinOneTick: angleDiff <= ORBIT_RATE + 1e-9,
    shipDiff, shipWithinOneTick: shipDiff <= SHIP_SPEED + 1e-9,
    arrivalsA: a.state.arrivals, arrivalsB: b.state.arrivals,
    logA: a.log, logB: b.log,
  };
}

const epoch = Date.now();
note("reset", { epoch: new Date(epoch).toISOString(), a: await reset("a", epoch), b: await reset("b", epoch) });

const clients = [];
for (const world of ["a", "b"]) for (const tag of [1, 2]) {
  const c = await connect(world, tag);
  clients.push(c);
  note(`connect ${world}${tag}`, { helloMs: c.helloMs, fastForwarded: c.hello.fastForwarded, elapsed: c.hello.elapsed, ticks: c.hello.ticks });
}
await sleep(CONNECT / 2);
note("mid-connect status", { a: await status("a"), b: await status("b") });
await sleep(CONNECT / 2);
note("connected status", { a: await status("a"), b: await status("b") });
for (const c of clients) c?.ws.close();
note("disconnected", { ticksSeen: clients.map((c) => c?.ticks) });
await sleep(ABSENCE / 2);
note("mid-absence status", { a: await status("a"), b: await status("b") });
await sleep(ABSENCE / 2);

const wakeB = await connect("b", "wake");
note("reconnect b", { helloMs: wakeB.helloMs, fastForwarded: wakeB.hello.fastForwarded, elapsed: wakeB.hello.elapsed, lines: wakeB.hello.lines, lastWake: wakeB.hello.lastWake, wakes: wakeB.hello.wakes });
const wakeA = await connect("a", "wake");
note("reconnect a", { helloMs: wakeA.helloMs, caughtUp: wakeA.hello.caughtUp, lastWake: wakeA.hello.lastWake, wakes: wakeA.hello.wakes, alarms: wakeA.hello.alarms });
await sleep(2000);
const [sa, sb] = await Promise.all([status("a"), status("b")]);
note("after-wake status", { a: sa, b: sb });
note("compare", compare(sa, sb));
note("bench", await bench());
await sleep(5000);
wakeB.ws.close();
wakeA.ws.close();
await sleep(1500);
note("final status", { a: await status("a"), b: await status("b") });
record.finishedAt = now();
mkdirSync("results", { recursive: true });
const file = `results/${runId}.json`;
writeFileSync(file, JSON.stringify(record, null, 1));
console.log("wrote", file);
process.exit(0);
