// Physics.kt: a position-based-dynamics simulator that knows nothing about space.
import { randomFromLong, type Random } from "./kotlinRandom.ts";
import { f, Vec2 } from "./vec2.ts";

export const TIME_SCALE = 1;
export const MAX_VALID_DT = 1;

export interface Entity {
  update(sim: Simulator, dt: number): void;
  postUpdate(sim: Simulator, dt: number): void;
}

export interface Removable {
  canBeRemoved(): boolean;
}

export const isRemovable = (value: unknown): value is Removable =>
  typeof (value as Removable).canBeRemoved === "function";

export class Fuse implements Removable {
  lifetime: number;

  constructor(lifetime: number) {
    this.lifetime = lifetime;
  }

  update(dt: number): void {
    this.lifetime = f(this.lifetime - dt);
  }

  canBeRemoved(): boolean {
    return this.lifetime < 0;
  }
}

export class Body implements Entity {
  pos = Vec2.Zero;
  opos = Vec2.Zero;
  velocity = Vec2.Zero;

  mass = 0;
  angle = 0;
  radius = 0;

  collides = true;
  oangle = 0;
  name: string;

  constructor(name = "Unknown") {
    this.name = name;
  }

  get omega(): number {
    return f(this.angle - this.oangle);
  }

  set omega(value: number) {
    this.oangle = f(this.angle - value);
  }

  update(sim: Simulator, dt: number): void {
    if (dt <= 0) return;
    const vscaled = this.velocity.times(dt);
    this.opos = this.pos;
    this.pos = this.pos.plus(vscaled);
  }

  postUpdate(sim: Simulator, dt: number): void {
    if (dt <= 0) return;
    this.velocity = this.pos.minus(this.opos).div(dt);
  }
}

export interface Constraint {
  solve(sim: Simulator, dt: number): void;
}

export class Container implements Constraint {
  private readonly list = new Set<Body>();
  private readonly softness = 0;
  readonly radius: number;

  constructor(radius: number) {
    this.radius = radius;
  }

  add(p: Body): void {
    this.list.add(p);
  }

  remove(p: Body): void {
    this.list.delete(p);
  }

  solve(sim: Simulator, dt: number): void {
    for (const p of this.list) {
      if (f(p.pos.mag() + p.radius) > this.radius) {
        p.pos = p.pos
          .times(this.softness)
          .plus(Vec2.makeWithAngleMag(p.pos.angle(), f(this.radius - p.radius)).times(f(1 - this.softness)));
      }
    }
  }
}

// Entities and constraints iterate in insertion order. The Kotlin ArraySet iterates in hash
// order, which varies from run to run; the README states when the order matters.
export class Simulator {
  private wallClockNanos = 0n;
  now = 0;
  dt = 0;
  readonly rng: Random;
  readonly entities = new Set<Entity>();
  readonly constraints = new Set<Constraint>();
  readonly randomSeed: bigint | number;

  constructor(randomSeed: bigint | number) {
    this.randomSeed = randomSeed;
    this.rng = randomFromLong(randomSeed);
  }

  add(e: Entity): void {
    this.entities.add(e);
  }

  remove(e: Entity): void {
    this.entities.delete(e);
  }

  addConstraint(c: Constraint): void {
    this.constraints.add(c);
  }

  removeConstraint(c: Constraint): void {
    this.constraints.delete(c);
  }

  updateAll(dt: number, entities: Entity[]): void {
    for (const e of entities) e.update(this, dt);
  }

  solveAll(dt: number, constraints: Constraint[]): void {
    for (const c of constraints) c.solve(this, dt);
  }

  postUpdateAll(dt: number, entities: Entity[]): void {
    for (const e of entities) e.postUpdate(this, dt);
  }

  step(nanos: bigint): void {
    const firstFrame = this.wallClockNanos === 0n;

    // (nanos - wallClockNanos) / 1_000_000_000f: a Long converted to Float, then a Float division.
    this.dt = f(f(f(Number(nanos - this.wallClockNanos)) / 1e9) * TIME_SCALE);
    this.wallClockNanos = nanos;

    if (firstFrame || this.dt > MAX_VALID_DT) return;

    this.now = f(this.now + this.dt);

    const localEntities = [...this.entities];
    const localConstraints = [...this.constraints];

    this.updateAll(this.dt, localEntities);
    this.solveAll(this.dt, localConstraints);
    this.postUpdateAll(this.dt, localEntities);
  }
}
