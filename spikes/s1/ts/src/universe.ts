// Universe.kt: seeded generation, gravity, landing and impact, the spacecraft.
import { lerp } from "./maths.ts";
import { Namer } from "./namer.ts";
import { Body, Container, type Constraint, type Entity, Fuse, isRemovable, type Removable, Simulator } from "./physics.ts";
import { choose, nextFloatInRange } from "./randomness.ts";
import { absf, coerceIn, f, PI2f, PIf, powf, sqrtf, Vec2 } from "./vec2.ts";

export const UNIVERSE_RANGE = 200_000;

export const NUM_PLANETS_RANGE = { first: 1, last: 10 };
export const STAR_RADIUS_RANGE = { start: 1_000, endInclusive: 8_000 };
export const PLANET_RADIUS_RANGE = { start: 50, endInclusive: 2_000 };
export const PLANET_ORBIT_RANGE = {
  start: f(STAR_RADIUS_RANGE.endInclusive * 2),
  endInclusive: f(UNIVERSE_RANGE * 0.75),
};

export const GRAVITATION = f(1e-2);
export const KEPLER_CONSTANT = 50;

export const PLANETARY_DENSITY = f(2.5);
export const STELLAR_DENSITY = f(0.5);

export const SPACECRAFT_MASS = 10;

export const CRAFT_SPEED_LIMIT = 5_000;
export const MAIN_ENGINE_ACCEL = 1000;
export const LAUNCH_MECO = 2;

export const LANDING_REMOVAL_TIME = 60 * 15;

export const SCALED_THRUST = true;

export type Color = number;
const WHITE: Color = 0xffffffff;
const EIGENGRAU4: Color = 0xffa7a7ca;

// 4 / 3 in Kotlin is integer division, so the mass formula is PI * r^3 * density.
const sphereMass = (radius: number, density: number): number => f(f(f(1 * PIf) * powf(radius, 3)) * density);

export class Planet extends Body {
  atmosphere = "";
  description = "";
  flora = "";
  fauna = "";
  explored = false;
  readonly orbitRadius: number;
  readonly orbitCenter: Vec2;
  speed: number;
  color: Color;

  constructor(orbitCenter: Vec2, radius: number, pos: Vec2, speed: number, color: Color = WHITE) {
    super();
    this.orbitCenter = orbitCenter;
    this.speed = speed;
    this.color = color;
    this.radius = radius;
    this.pos = pos;
    this.orbitRadius = pos.distance(orbitCenter);
    this.mass = sphereMass(radius, PLANETARY_DENSITY);
  }

  override update(sim: Simulator, dt: number): void {
    const orbitAngle = this.pos.minus(this.orbitCenter).angle();
    this.velocity = Vec2.makeWithAngleMag(f(orbitAngle + f(PIf / 2)), this.speed);
    super.update(sim, dt);
  }

  override postUpdate(sim: Simulator, dt: number): void {
    const orbitAngle = this.pos.minus(this.orbitCenter).angle();
    this.pos = this.orbitCenter.plus(Vec2.makeWithAngleMag(orbitAngle, this.orbitRadius));
    super.postUpdate(sim, dt);
  }
}

export const STAR_CLASSES = ["O", "B", "A", "F", "G", "K", "M"] as const;
export type StarClass = (typeof STAR_CLASSES)[number];

export const starColor = (cls: StarClass): Color =>
  ({
    O: 0xff6666ff,
    B: 0xffccccff,
    A: 0xffeeeeff,
    F: 0xffffffff,
    G: 0xffffff66,
    K: 0xffffcc33,
    M: 0xffff8800,
  })[cls];

export class Star extends Planet {
  anim = 0;
  readonly cls: StarClass;

  constructor(cls: StarClass, radius: number) {
    super(Vec2.Zero, radius, Vec2.Zero, 0);
    this.cls = cls;
    this.pos = Vec2.Zero;
    this.mass = sphereMass(radius, STELLAR_DENSITY);
    this.color = starColor(cls);
    this.collides = false;
  }

  override update(sim: Simulator, dt: number): void {
    this.anim = f(this.anim + dt);
  }
}

export class Universe extends Simulator {
  latestDiscovery: Planet | null = null;
  star!: Star;
  ship!: Spacecraft;
  readonly planets: Planet[] = [];
  follow: Body | null = null;
  readonly ringfence = new Container(UNIVERSE_RANGE);
  readonly namer: Namer;

  constructor(namer: Namer, randomSeed: bigint | number) {
    super(randomSeed);
    this.namer = namer;
  }

  initRandom(): void {
    const rng = this.rng;
    const systemName = this.namer.nameSystem(rng);
    this.star = new Star(choose(rng, STAR_CLASSES), nextFloatInRange(rng, STAR_RADIUS_RANGE.start, STAR_RADIUS_RANGE.endInclusive));
    this.star.name = systemName;
    const count = rng.nextIntRange(NUM_PLANETS_RANGE.first, NUM_PLANETS_RANGE.last + 1);
    for (let i = 0; i < count; i++) {
      const radius = nextFloatInRange(rng, PLANET_RADIUS_RANGE.start, PLANET_RADIUS_RANGE.endInclusive);
      const orbitRadius = lerp(PLANET_ORBIT_RANGE.start, PLANET_ORBIT_RANGE.endInclusive, powf(rng.nextFloat(), 1));

      const period = f(sqrtf(f(powf(orbitRadius, 3) / this.star.mass)) * KEPLER_CONSTANT);
      const speed = f(f(f(2 * PIf) * orbitRadius) / period);

      const p = new Planet(
        this.star.pos,
        radius,
        this.star.pos.plus(Vec2.makeWithAngleMag(f(rng.nextFloat() * PI2f), orbitRadius)),
        speed,
        EIGENGRAU4,
      );
      p.description = this.namer.describePlanet(rng);
      p.atmosphere = this.namer.describeAtmo(rng);
      p.flora = this.namer.describeLife(rng);
      p.fauna = this.namer.describeLife(rng);
      this.planets.push(p);
      this.add(p);
    }
    sortBy(this.planets, (p) => p.pos.distance(this.star.pos));
    this.planets.forEach((planet, idx) => {
      planet.name = `${systemName} ${idx + 1}`;
    });
    this.add(this.star);

    this.ship = new Spacecraft();
    this.ship.pos = this.star.pos.plus(
      Vec2.makeWithAngleMag(
        f(rng.nextFloat() * PI2f),
        nextFloatInRange(rng, PLANET_ORBIT_RANGE.start, PLANET_ORBIT_RANGE.endInclusive),
      ),
    );
    this.ship.angle = f(rng.nextFloat() * PI2f);
    this.add(this.ship);

    this.ringfence.add(this.ship);
    this.addConstraint(this.ringfence);

    this.follow = this.ship;
  }

  override updateAll(dt: number, entities: Entity[]): void {
    const ship = this.ship;
    ship.transit = false;

    for (const planet of [...this.planets, this.star]) {
      const vector = planet.pos.minus(ship.pos);
      const d = vector.mag();
      if (d < planet.radius) {
        if (planet instanceof Star) ship.transit = true;
      } else if (this.now > f(ship.launchClock + LAUNCH_MECO)) {
        ship.velocity = ship.velocity.plus(
          Vec2.makeWithAngleMag(vector.angle(), f(f(GRAVITATION * f(ship.mass * planet.mass)) / powf(d, 2))).times(dt),
        );
      }
    }

    super.updateAll(dt, entities);
  }

  closestPlanet(): Planet {
    const bodies = [...this.planets, this.star].map((planet) => [planet.pos.minus(this.ship.pos), planet] as const);
    sortBy(bodies, (entry) => entry[0].mag());
    return bodies[0][1];
  }

  override solveAll(dt: number, constraints: Constraint[]): void {
    const ship = this.ship;
    if (ship.landing === null) {
      const planet = this.closestPlanet();

      if (planet.collides) {
        const d = f(f(ship.pos.minus(planet.pos).mag() - ship.radius) - planet.radius);
        const a = ship.pos.minus(planet.pos).angle();

        if (d < 0) {
          const aDiff = absf(f(ship.angle - a));

          if (aDiff < f(PIf / 4)) {
            const landing = new Landing(ship, planet, a, this.namer.describeActivity(this.rng, planet));
            if (!ship.thrust.equals(Vec2.Zero)) {
              ship.thrust = Vec2.Zero;
            }
            ship.landing = landing;
            ship.velocity = planet.velocity;
            this.addConstraint(landing);

            planet.explored = true;
            this.latestDiscovery = planet;
          } else {
            const impact = planet.pos.plus(Vec2.makeWithAngleMag(a, planet.radius));
            ship.pos = planet.pos.plus(Vec2.makeWithAngleMag(a, f(f(planet.radius + ship.radius) - d)));

            for (let i = 1; i <= 10; i++) {
              const spark = new Spark(nextFloatInRange(this.rng, 0.5, 2), false, 0, "DOT", WHITE, 1);
              spark.pos = impact.plus(
                Vec2.makeWithAngleMag(
                  nextFloatInRange(this.rng, 0, f(2 * PIf)),
                  nextFloatInRange(this.rng, f(0.1), f(0.5)),
                ),
              );
              spark.opos = spark.pos;
              spark.velocity = ship.velocity
                .times(f(0.8))
                .plus(
                  Vec2.makeWithAngleMag(
                    nextFloatInRange(this.rng, 0, f(2 * PIf)),
                    nextFloatInRange(this.rng, f(0.1), f(0.5)),
                  ),
                );
              this.add(spark);
            }
          }
        }
      }
    }

    super.solveAll(dt, constraints);
  }

  override postUpdateAll(dt: number, entities: Entity[]): void {
    super.postUpdateAll(dt, entities);

    for (const e of entities) {
      if (isRemovable(e) && e.canBeRemoved()) this.remove(e);
    }
    for (const c of [...this.constraints]) {
      if (isRemovable(c) && c.canBeRemoved()) this.removeConstraint(c);
    }
  }
}

// Stable sort by a float key, as Kotlin's sortBy.
const sortBy = <T>(items: T[], key: (item: T) => number): void => {
  const keyed = items.map((item, index) => ({ item, index, key: key(item) }));
  keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.index - b.index));
  keyed.forEach((entry, i) => {
    items[i] = entry.item;
  });
};

export class Landing implements Constraint, Removable {
  ship: Spacecraft | null;
  readonly planet: Planet;
  readonly angle: number;
  readonly text: string;
  private readonly fuse: Fuse;

  constructor(ship: Spacecraft | null, planet: Planet, angle: number, text = "", fuse = new Fuse(LANDING_REMOVAL_TIME)) {
    this.ship = ship;
    this.planet = planet;
    this.angle = angle;
    this.text = text;
    this.fuse = fuse;
  }

  solve(sim: Simulator, dt: number): void {
    const ship = this.ship;
    if (ship !== null) {
      const landingVector = Vec2.makeWithAngleMag(this.angle, f(ship.radius + this.planet.radius));
      const desiredPos = this.planet.pos.plus(landingVector);
      ship.pos = ship.pos.times(f(0.5)).plus(desiredPos.times(f(0.5)));
      ship.angle = this.angle;
    }
    this.fuse.update(dt);
  }

  canBeRemoved(): boolean {
    return this.fuse.canBeRemoved();
  }
}

export type SparkStyle = "LINE" | "LINE_ABSOLUTE" | "DOT" | "DOT_ABSOLUTE" | "RING";

export class Spark extends Body implements Removable {
  readonly fuse: Fuse;
  ttl: number;
  readonly style: SparkStyle;
  readonly color: Color;
  readonly size: number;

  constructor(ttl: number, collides = false, mass = 0, style: SparkStyle = "LINE", color: Color = 0xff888888, size = 2, fuse?: Fuse) {
    super("Spark");
    this.ttl = ttl;
    this.style = style;
    this.color = color;
    this.size = size;
    this.fuse = fuse ?? new Fuse(ttl);
    this.collides = collides;
    this.mass = mass;
  }

  override update(sim: Simulator, dt: number): void {
    super.update(sim, dt);
    this.fuse.update(dt);
  }

  canBeRemoved(): boolean {
    return this.fuse.canBeRemoved();
  }
}

export const TRACK_LENGTH = 10_000;

export class Track {
  readonly positions: Vec2[] = [];
  private readonly angles: number[] = [];

  add(x: number, y: number, a: number): void {
    if (this.positions.length >= TRACK_LENGTH - 1) {
      this.positions.splice(0, 2);
      this.angles.splice(0, 2);
    }
    this.positions.push(new Vec2(x, y));
    this.angles.push(a);
  }
}

export interface Pilot extends Entity {
  enabled: boolean;
}

export class Spacecraft extends Body {
  thrust = Vec2.Zero;
  launchClock = 0;
  transit = false;
  readonly track = new Track();
  landing: Landing | null = null;
  autopilot: Pilot | null = null;

  constructor() {
    super();
    this.mass = SPACECRAFT_MASS;
    this.radius = 12;
  }

  override update(sim: Simulator, dt: number): void {
    const thrustMag = this.thrust.mag();
    if (thrustMag > 0) {
      let deltaV = f(MAIN_ENGINE_ACCEL * dt);
      if (SCALED_THRUST) deltaV = f(deltaV * coerceIn(thrustMag, 0, 1));

      const landing = this.landing;
      if (landing !== null) {
        if (this.launchClock === 0) this.launchClock = f(sim.now + 1);

        if (sim.now > this.launchClock) {
          landing.ship = null;
          this.landing = null;
        } else {
          deltaV = 0;
        }
      }

      this.velocity = this.velocity.plus(Vec2.makeWithAngleMag(this.angle, deltaV));
    } else {
      if (this.launchClock !== 0) this.launchClock = 0;
    }

    if (this.velocity.mag() > CRAFT_SPEED_LIMIT) {
      this.velocity = Vec2.makeWithAngleMag(this.velocity.angle(), CRAFT_SPEED_LIMIT);
    }

    super.update(sim, dt);
  }

  override postUpdate(sim: Simulator, dt: number): void {
    super.postUpdate(sim, dt);

    this.track.add(this.pos.x, this.pos.y, this.angle);

    const mag = this.thrust.mag();
    if (sim.rng.nextFloat() < mag) {
      const spark = new Spark(nextFloatInRange(sim.rng, f(0.5), 1), true, 1, "RING", 0x40ffffff, 1);
      spark.pos = this.pos;
      spark.opos = this.pos;
      spark.velocity = this.velocity.plus(
        Vec2.makeWithAngleMag(
          f(this.angle + nextFloatInRange(sim.rng, f(-0.2), f(0.2))),
          f(f(f(-MAIN_ENGINE_ACCEL * mag) * 10) * dt),
        ),
      );
      sim.add(spark);
    }
  }
}
