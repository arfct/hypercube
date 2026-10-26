// Debug trace: per-step entity count and ship state for one seed's autopilot flight.
// Run: node scripts/trace.ts <seed>
import { Autopilot } from "../src/autopilot.ts";
import { DT_NANOS, STEPS } from "../src/fixture.ts";
import { Namer } from "../src/namer.ts";
import { Spark, Universe } from "../src/universe.ts";

const seed = Number(process.argv[2] ?? "0");
const bits = (v: number): number => {
  const buf = new DataView(new ArrayBuffer(4));
  buf.setFloat32(0, v);
  return buf.getInt32(0);
};
const ua = new Universe(new Namer(), seed);
let drawIndex = -1;
const rng = ua.rng as { nextInt(): number };
const original = rng.nextInt.bind(rng);
const logFrom = Number(process.argv[3] ?? "-1");
let stepNow = -1;
rng.nextInt = () => {
  drawIndex++;
  if (logFrom >= 0 && drawIndex >= logFrom && drawIndex < logFrom + 12) {
    console.log(`draw ${drawIndex} at step ${stepNow}\n` + new Error().stack!.split("\n").slice(2, 6).join("\n"));
  }
  return original();
};
ua.initRandom();
const autopilot = new Autopilot(ua.ship, ua);
ua.ship.autopilot = autopilot;
ua.add(autopilot);
autopilot.enabled = true;
ua.step(DT_NANOS);
for (let k = 0; k < STEPS; k++) {
  stepNow = k;
  ua.step(BigInt(k + 2) * DT_NANOS);
  const sparks = [...ua.entities].filter((e) => e instanceof Spark);
  console.log(
    `${k} ${ua.entities.size} ${autopilot.strategy} ${ua.ship.pos.x} ${ua.ship.pos.y} landing=${ua.ship.landing !== null} angle=${bits(ua.ship.angle)} tx=${bits(ua.ship.thrust.x)} ty=${bits(ua.ship.thrust.y)} mag=${bits(ua.ship.thrust.mag())} sparkTtl=${sparks.map((s) => s.fuse.lifetime).join(",")}`,
  );
}
