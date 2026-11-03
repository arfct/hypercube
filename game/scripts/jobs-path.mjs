// The hub's carry jobs (plan 34, sim/jobs.ts), headless: three open at once from the seed, the
// delivery from the cargo then the hub's pool and its refusals, the pay, the repost delay, the
// templates following the climb, and the v16 to v17 migration. Usage: node scripts/jobs-path.mjs
import { createWorld, spawnShip, step, act, upgradeState, canDeliver, JOBS_OPEN, JOB_REPOST, JOB_TEMPLATES, DT } from "../client/sim/index.js";

let failures = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` (${extra})` : ""}`); if (!ok) failures++; };
const run = (state, seconds) => { for (let n = Math.round(seconds / DT); n > 0; n--) step(state, DT); };
const hubOf = (state) => state.structures.find((s) => s.id === "hub");

const state = createWorld("jobs", Date.now()), ship = spawnShip(state, "CARRIER");
run(state, 1.1);
const open = state.jobs.open;
check(`a new world's hub posts ${JOBS_OPEN} jobs`, open.length === JOBS_OPEN && state.log.filter((l) => l.startsWith("JOB AT THE HUB: BRING")).length === JOBS_OPEN, state.log.slice(-3).join(" | "));
check("each asks for a different item", new Set(open.map((j) => j.item)).size === open.length);
const first = JOB_TEMPLATES[0].asks.map(([i]) => i);
check("before a Furnace every job asks for a universal material", open.every((j) => first.includes(j.item)), open.map((j) => `${j.n} ${j.item}`).join(", "));
const again = createWorld("jobs", 0); run(again, 1.1);
check("the same seed posts the same jobs", JSON.stringify(again.jobs.open.map((j) => [j.item, j.n, j.pays])) === JSON.stringify(open.map((j) => [j.item, j.n, j.pays])));

const job = open[0];
ship.landed = null; ship.x += 50000;
check("delivering away from the hub is refused", act(state, ship, { type: "job", id: job.id }) === "DOCK AT THE HUB TO DELIVER");
ship.landed = "hub";
const pool = { ...hubOf(state).items };
hubOf(state).items = {};
check("docked and short, the reason names the shortfall", canDeliver(state, ship, job.id) === `NEED ${job.n} ${job.item.toUpperCase()}, HAVE ${job.item === "Carbon" ? 0 : 0}`, canDeliver(state, ship, job.id));
check("an unknown job is refused", act(state, ship, { type: "job", id: "j999" }) === "NO SUCH JOB");
ship.items[job.item] = (ship.items[job.item] || 0) + job.n;
const before = { ...ship.items };
check("with the goods in the cargo it is delivered", act(state, ship, { type: "job", id: job.id }) === null);
check("the goods leave the cargo and the pay arrives", (ship.items[job.item] || 0) === before[job.item] - job.n && Object.entries(job.pays).every(([k, n]) => (ship.items[k] || 0) >= n), JSON.stringify(ship.items));
check("the log names it", state.log.at(-1).startsWith(`JOB DONE: ${job.n} ${job.item.toUpperCase()} BY CARRIER. PAID`), state.log.at(-1));
check("the job is gone and counted", state.jobs.open.length === JOBS_OPEN - 1 && state.jobs.done === 1 && !state.jobs.open.includes(job));
run(state, JOB_REPOST - 2);
check("its replacement waits for the repost time", state.jobs.open.length === JOBS_OPEN - 1);
run(state, 3);
check("then a new job is posted", state.jobs.open.length === JOBS_OPEN && state.jobs.posted === JOBS_OPEN + 1);

// From the hub's pool, and the fuel reserve kept out of it.
{
  const j = state.jobs.open[0], hub = hubOf(state);
  hub.items = { ...pool, [j.item]: j.n };
  ship.items = { Carbon: 6 };
  check("the hub's pool counts toward a delivery", act(state, ship, { type: "job", id: j.id }) === null && !hub.items[j.item]);
  run(state, JOB_REPOST + 1);
  const carbon = state.jobs.open.find((q) => q.item === "Carbon");
  if (carbon) { ship.items = { Carbon: 6 + carbon.n - 1 }; hub.items = {}; check("a fuel ship keeps its reserve out of a Carbon job", canDeliver(state, ship, carbon.id) === `NEED ${carbon.n} CARBON, HAVE ${carbon.n - 1}`); }
}

// The templates follow the climb: after a Chemistry Lab, composites for an exotic appear.
{
  state.unlocked.push("furnace", "lab");
  const seen = new Set();
  for (let k = 0; k < 40; k++) {
    const j = state.jobs.open[0];
    if (!j) { run(state, JOB_REPOST + 1); continue; }
    seen.add(j.item);
    ship.items = {}; hubOf(state).items = { [j.item]: j.n };
    act(state, ship, { type: "job", id: j.id });
    run(state, JOB_REPOST + 1);
  }
  const top = JOB_TEMPLATES[2].asks.map(([i]) => i);
  check("after a Chemistry Lab most jobs ask for composites", [...seen].some((i) => top.includes(i)), [...seen].join(", "));
  check("and an Isotope is among the pays a job can give", JOB_TEMPLATES[2].pays.some((p) => p.Isotope));
}

// v16 to v17.
{
  const old = structuredClone(state); old.v = 16; delete old.jobs;
  upgradeState(old);
  const v = createWorld("v", 0).v;
  check("a v16 state gets an empty job board", old.v === v && old.jobs && old.jobs.open.length === 0);
  upgradeState(old);
  check("the migration is idempotent", old.v === v && old.jobs.open.length === 0);
  run(old, 1.1);
  check("and the first tick posts the jobs", old.jobs.open.length === JOBS_OPEN);
}

console.log(failures ? `${failures} failures` : "all jobs checks pass");
process.exitCode = failures ? 1 : 0;
