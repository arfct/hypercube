// Reports which sim paths the fixture flights exercise (TS side only, for the README).
// Run: node scripts/coverage.ts
import { Autopilot } from "../src/autopilot.ts";
import { DT_NANOS, SEED_COUNT, STEPS, scriptedInput } from "../src/fixture.ts";
import { Namer } from "../src/namer.ts";
import { Spark, Universe } from "../src/universe.ts";

const fly = (seed: number, withAutopilot: boolean) => {
  const u = new Universe(new Namer(), seed);
  u.initRandom();
  const a0 = u.ship.angle;
  if (withAutopilot) {
    const autopilot = new Autopilot(u.ship, u);
    u.add(autopilot);
    autopilot.enabled = true;
  }
  let impacts = 0;
  let landings = 0;
  let exhaust = 0;
  let transit = 0;
  let fenced = 0;
  const seen = new Set<Spark>();
  u.step(DT_NANOS);
  for (let k = 0; k < STEPS; k++) {
    if (!withAutopilot) scriptedInput(u, a0, k);
    const landingBefore = u.ship.landing;
    u.step(BigInt(k + 2) * DT_NANOS);
    if (u.ship.landing !== null && u.ship.landing !== landingBefore) landings++;
    if (u.ship.transit) transit++;
    if (u.ship.pos.mag() + u.ship.radius >= 200_000 - 1) fenced++;
    let dots = 0;
    for (const e of u.entities) {
      if (e instanceof Spark && !seen.has(e)) {
        seen.add(e);
        if (e.style === "DOT") dots++;
        else exhaust++;
      }
    }
    impacts += dots / 10;
  }
  return { impacts, landings, exhaust, transit, fenced };
};

for (const withAutopilot of [false, true]) {
  const totals = { impacts: 0, landings: 0, exhaust: 0, transit: 0, fenced: 0 };
  const seedsWith = { impacts: 0, landings: 0, transit: 0, fenced: 0 };
  for (let seed = 0; seed < SEED_COUNT; seed++) {
    const r = fly(seed, withAutopilot);
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += r[key];
    for (const key of Object.keys(seedsWith) as (keyof typeof seedsWith)[]) if (r[key] > 0) seedsWith[key]++;
  }
  console.log(withAutopilot ? "autopilot" : "scripted", JSON.stringify({ totals, seedsWith }));
}
