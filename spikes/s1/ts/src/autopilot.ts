// Autopilot.kt: an entity that steers the ship by writing its thrust and angle.
import { randomFromLong, type Random } from "./kotlinRandom.ts";
import { expSmooth } from "./maths.ts";
import type { Entity, Simulator } from "./physics.ts";
import { MAIN_ENGINE_ACCEL, type Planet, type Spacecraft, type Universe } from "./universe.ts";
import { f, minf, signf, Vec2 } from "./vec2.ts";

export class Autopilot implements Entity {
  readonly BRAKING_TIME = 5;
  readonly SIGHTSEEING_TIME = 15;
  readonly LAUNCH_THRUST_TIME = 5;
  readonly STRATEGY_MIN_TIME = f(0.5);

  enabled = false;
  target: Planet | null = null;
  landingAltitude = 0;
  nextStrategyTime = 0;
  brakingDistance = 0;
  leadingPos = Vec2.Zero;
  leadingVector = Vec2.Zero;
  strategy = "NONE";
  private debug = "";

  readonly ship: Spacecraft;
  readonly universe: Universe;
  private readonly fallbackRng: Random;

  constructor(ship: Spacecraft, universe: Universe) {
    this.ship = ship;
    this.universe = universe;
    this.fallbackRng = randomFromLong(universe.randomSeed);
  }

  get telemetry(): string {
    if (!this.enabled) return "";
    return [
      "---- AUTOPILOT ENGAGED ----",
      "TGT: " + (this.target?.name.toUpperCase() ?? "SELECTING..."),
      `EXE: ${this.strategy}` + (this.debug.length > 0 ? ` (${this.debug})` : ""),
    ].join("\n");
  }

  update(sim: Simulator, dt: number): void {
    if (!this.enabled) return;
    if (sim.now < this.nextStrategyTime) return;

    const currentStrategy = this.strategy;
    const ship = this.ship;

    if (ship.landing !== null) {
      if (this.target !== null) {
        this.strategy = "LANDED";
        this.debug = "";
        this.target = null;
        this.landingAltitude = 0;
        this.nextStrategyTime = f(sim.now + this.SIGHTSEEING_TIME);
      } else {
        ship.thrust = Vec2.makeWithAngleMag(ship.angle, 1);
        this.strategy = "LAUNCHING";
        this.debug = "";
        this.nextStrategyTime = f(sim.now + this.LAUNCH_THRUST_TIME);
      }
      return;
    }

    if (this.target === null) {
      const byDistance = this.universe.planets
        .map((planet, index) => ({ planet, index, key: planet.pos.minus(ship.pos).mag() }))
        .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.index - b.index));
      this.target = byDistance.find((entry) => !entry.planet.explored)?.planet ?? null;
      this.brakingDistance = 0;

      // The Kotlin uses kotlin.random.Random.Default here, which is unseeded, so no port can
      // reproduce the choice. A separate generator keeps the sim's own stream in step with the
      // Kotlin; the choice is forced anyway when the system has one planet.
      if (this.target === null) {
        const planets = this.universe.planets;
        this.target = planets[this.fallbackRng.nextIntUntil(planets.length)];
      }
    }

    const target = this.target;
    if (target !== null) {
      const shipV = ship.velocity;
      const targetV = target.velocity;
      const targetVector = target.pos.minus(ship.pos);
      const altitude = f(targetVector.mag() - target.radius);

      this.landingAltitude = minf(target.radius, 100);

      const relativeV = shipV.minus(targetV);
      const projection = relativeV.dot(targetVector.div(targetVector.mag()));
      const relativeSpeed = f(relativeV.mag() * signf(projection));
      const timeToTarget = relativeSpeed !== 0 ? f(altitude / relativeSpeed) : 1_000;

      const newBrakingDistance = f(this.BRAKING_TIME * (relativeSpeed > 0 ? relativeSpeed : MAIN_ENGINE_ACCEL));
      this.brakingDistance = expSmooth(this.brakingDistance, newBrakingDistance, sim.dt, 5);

      this.leadingPos = target.pos.plus(
        Vec2.makeWithAngleMag(target.velocity.angle(), minf(f(altitude / 2), target.velocity.mag())),
      );
      this.leadingVector = this.leadingPos.minus(ship.pos);

      if (altitude < this.landingAltitude) {
        this.strategy = "LANDING";
        ship.angle = ship.pos.minus(target.pos).angle();
        ship.thrust = Vec2.Zero;
      } else if (relativeSpeed < 0 || altitude > this.brakingDistance) {
        this.strategy = "CHASING";
        ship.angle = this.leadingVector.angle();
        ship.thrust = Vec2.makeWithAngleMag(ship.angle, 1);
      } else {
        this.strategy = "APPROACHING";
        ship.angle = ship.velocity.neg().angle();
        const decel = f(relativeSpeed / timeToTarget);
        const decelThrust = f(f(decel / MAIN_ENGINE_ACCEL) * f(0.9));
        ship.thrust = Vec2.makeWithAngleMag(ship.angle, decelThrust);
      }
      this.debug = `DV=${relativeSpeed.toFixed(0)} D=${altitude.toFixed(0)} T${timeToTarget >= 0 ? "+" : ""}${timeToTarget.toFixed(1)}`;
    }
    if (this.strategy !== currentStrategy) {
      this.nextStrategyTime = f(sim.now + this.STRATEGY_MIN_TIME);
    }
  }

  postUpdate(sim: Simulator, dt: number): void {
    if (!this.enabled) return;
  }
}
