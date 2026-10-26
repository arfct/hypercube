// Builds the fixture record for a seed. Mirrors kotlin/harness/Main.kt field for field.
// No Node APIs: this module runs in a Worker.
import { Autopilot } from "./autopilot.ts";
import { randomFromLong } from "./kotlinRandom.ts";
import { Namer } from "./namer.ts";
import { type Planet, Universe } from "./universe.ts";
import { f, PIf, Vec2 } from "./vec2.ts";

export const SEED_COUNT = 50;
export const DT_NANOS = 16_666_667n;
export const STEPS = 3600;

export interface PlanetRecord {
  name: string;
  description: string;
  atmosphere: string;
  flora: string;
  fauna: string;
  radius: number;
  orbitRadius: number;
  speed: number;
  mass: number;
  x: number;
  y: number;
}

export interface FlightRecord {
  now: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  thrustX: number;
  thrustY: number;
  landedOn: string | null;
  landingText: string | null;
  explored: number;
  entities: number;
  constraints: number;
  planets: { x: number; y: number }[];
}

export interface AutopilotRecord extends FlightRecord {
  strategy: string;
  target: string | null;
  brakingDistance: number;
  allExplored: boolean;
}

export interface SeedRecord {
  seed: number;
  rng: { ints: number[]; floats: number[]; ranged: number[] };
  generated: {
    systemName: string;
    starClass: string;
    starRadius: number;
    starMass: number;
    planetCount: number;
    planets: PlanetRecord[];
    shipX: number;
    shipY: number;
    shipAngle: number;
  };
  scripted: FlightRecord;
  autopilot: AutopilotRecord;
}

export interface Fixture {
  generator: string;
  dtNanos: number;
  steps: number;
  seeds: SeedRecord[];
}

const planetRecord = (p: Planet): PlanetRecord => ({
  name: p.name,
  description: p.description,
  atmosphere: p.atmosphere,
  flora: p.flora,
  fauna: p.fauna,
  radius: p.radius,
  orbitRadius: p.pos.distance(p.orbitCenter),
  speed: p.speed,
  mass: p.mass,
  x: p.pos.x,
  y: p.pos.y,
});

const flightRecord = (u: Universe): FlightRecord => {
  const ship = u.ship;
  return {
    now: u.now,
    x: ship.pos.x,
    y: ship.pos.y,
    vx: ship.velocity.x,
    vy: ship.velocity.y,
    angle: ship.angle,
    thrustX: ship.thrust.x,
    thrustY: ship.thrust.y,
    landedOn: ship.landing?.planet.name ?? null,
    landingText: ship.landing?.text ?? null,
    explored: u.planets.filter((p) => p.explored).length,
    entities: u.entities.size,
    constraints: u.constraints.size,
    planets: u.planets.map((p) => ({ x: p.pos.x, y: p.pos.y })),
  };
};

const runSteps = (u: Universe, beforeStep: (k: number) => void): void => {
  u.step(DT_NANOS);
  for (let k = 0; k < STEPS; k++) {
    beforeStep(k);
    u.step(BigInt(k + 2) * DT_NANOS);
  }
};

export const scriptedInput = (u: Universe, a0: number, k: number): void => {
  const ship = u.ship;
  if (k < 600) {
    ship.angle = a0;
    ship.thrust = Vec2.makeWithAngleMag(ship.angle, 1);
  } else if (k < 1200) {
    ship.thrust = Vec2.Zero;
  } else if (k < 2100) {
    ship.angle = f(a0 + f(PIf / 2));
    ship.thrust = Vec2.makeWithAngleMag(ship.angle, f(0.5));
  } else if (k < 2400) {
    ship.thrust = Vec2.Zero;
  } else if (k < 3000) {
    ship.angle = f(a0 + PIf);
    ship.thrust = Vec2.makeWithAngleMag(ship.angle, f(0.25));
  } else {
    ship.thrust = Vec2.Zero;
  }
};

const rngCheck = (seed: number): SeedRecord["rng"] => {
  const r = randomFromLong(seed);
  const ints = [1, 2, 3, 4].map(() => r.nextInt());
  const floats = [1, 2, 3, 4].map(() => r.nextFloat());
  const ranged = [r.nextIntRange(0, 26), r.nextIntRange(2, 5039), r.nextIntUntil(7), r.nextIntUntil(10), r.nextIntRange(1, 11)];
  return { ints, floats, ranged };
};

export const seedRecord = (seed: number): SeedRecord => {
  const u = new Universe(new Namer(), seed);
  u.initRandom();
  const a0 = u.ship.angle;

  const generated: SeedRecord["generated"] = {
    systemName: u.star.name,
    starClass: u.star.cls,
    starRadius: u.star.radius,
    starMass: u.star.mass,
    planetCount: u.planets.length,
    planets: u.planets.map(planetRecord),
    shipX: u.ship.pos.x,
    shipY: u.ship.pos.y,
    shipAngle: a0,
  };

  runSteps(u, (k) => scriptedInput(u, a0, k));
  const scripted = flightRecord(u);

  const ua = new Universe(new Namer(), seed);
  ua.initRandom();
  const autopilot = new Autopilot(ua.ship, ua);
  ua.ship.autopilot = autopilot;
  ua.add(autopilot);
  autopilot.enabled = true;
  runSteps(ua, () => {});
  const auto: AutopilotRecord = {
    ...flightRecord(ua),
    strategy: autopilot.strategy,
    target: autopilot.target?.name ?? null,
    brakingDistance: autopilot.brakingDistance,
    allExplored: ua.planets.every((p) => p.explored),
  };

  return { seed, rng: rngCheck(seed), generated, scripted, autopilot: auto };
};

export const buildFixture = (): Fixture => ({
  generator: "ts",
  dtNanos: Number(DT_NANOS),
  steps: STEPS,
  seeds: Array.from({ length: SEED_COUNT }, (_, seed) => seedRecord(seed)),
});
