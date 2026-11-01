// The sector: a star at the origin, planets on circular orbits whose position is a function of
// time, a hub at a fixed point. Every body is a polyhedron from the seed that spins at its own
// rate, a function of time too. Generated from one seed; nothing here ticks.
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import { Namer } from "./namer.js";

export type StarClass = "O" | "B" | "A" | "F" | "G" | "K" | "M";
export const STAR_COLORS: Record<StarClass, string> = { O: "#6666FF", B: "#CCCCFF", A: "#EEEEFF", F: "#FFFFFF", G: "#FFFF66", K: "#FFCC33", M: "#FF8800" };

// The polyhedra a body can be (plan 10): the five Platonic solids, ten Archimedean solids and
// their Catalan duals, with their face counts. The weights make most bodies land under 24 faces.
export const SHAPES: { name: string; faces: number; weight: number }[] = [
  { name: "tetrahedron", faces: 4, weight: 6 }, { name: "cube", faces: 6, weight: 10 }, { name: "octahedron", faces: 8, weight: 8 },
  { name: "dodecahedron", faces: 12, weight: 8 }, { name: "rhombic dodecahedron", faces: 12, weight: 6 }, { name: "cuboctahedron", faces: 14, weight: 6 },
  { name: "truncated octahedron", faces: 14, weight: 5 }, { name: "truncated cube", faces: 14, weight: 5 }, { name: "icosahedron", faces: 20, weight: 8 },
  { name: "tetrakis hexahedron", faces: 24, weight: 3 }, { name: "triakis octahedron", faces: 24, weight: 3 }, { name: "deltoidal icositetrahedron", faces: 24, weight: 3 },
  { name: "rhombicuboctahedron", faces: 26, weight: 3 }, { name: "truncated cuboctahedron", faces: 26, weight: 2 }, { name: "rhombic triacontahedron", faces: 30, weight: 2 },
  { name: "icosidodecahedron", faces: 32, weight: 2 }, { name: "truncated icosahedron", faces: 32, weight: 2 }, { name: "truncated dodecahedron", faces: 32, weight: 2 },
  { name: "disdyakis dodecahedron", faces: 48, weight: 1 }, { name: "pentakis dodecahedron", faces: 60, weight: 1 }, { name: "triakis icosahedron", faces: 60, weight: 1 },
  { name: "deltoidal hexecontahedron", faces: 60, weight: 1 }, { name: "rhombicosidodecahedron", faces: 62, weight: 1 }, { name: "truncated icosidodecahedron", faces: 62, weight: 1 },
  { name: "disdyakis triacontahedron", faces: 120, weight: 1 },
];
function pickShape(rng: { next(): number }): string {
  const total = SHAPES.reduce((n, s) => n + s.weight, 0);
  let r = rng.next() * total;
  for (const s of SHAPES) { r -= s.weight; if (r < 0) return s.name; }
  return SHAPES[0].name;
}
// Spin in radians per second of sim time: a turn in two to eight minutes, either way.
function pickSpin(rng: { next(): number }): number { return ((2 * Math.PI) / (120 + rng.next() * 360)) * (rng.next() < 0.5 ? 1 : -1); }
// Orbit radii in ascending order with every adjacent pair at least ORBIT_MIN_GAP apart: sorted
// uniforms over the range less the gaps, then the gaps added back, so the layout stays random
// where the gaps leave room.
export function spacedOrbits(rng: { next(): number }, count: number, lo: number, hi: number): number[] {
  const span = Math.max(0, hi - lo - K.ORBIT_MIN_GAP * (count - 1));
  const u = Array.from({ length: count }, () => rng.next()).sort((a, b) => a - b);
  return u.map((x, i) => lo + i * K.ORBIT_MIN_GAP + x * span);
}

export type Star = { name: string; cls: StarClass; radius: number; mass: number; color: string; shape: string; spin: number };
export type Planet = {
  id: string; name: string; radius: number; mass: number; orbit: number; period: number; speed: number; phase: number;
  richness: number; type: string; atmo: string; fauna: string; flora: string; ring: boolean; shape: string; spin: number;
  explored: boolean;
};
export type Hub = { x: number; y: number };
export type Sector = { seed: string; name: string; star: Star; planets: Planet[]; hub: Hub };

export type Vec = { x: number; y: number };

// The first draws of a sector's seed: its name and star class, which the galaxy map shows before
// anyone has entered it (plan 41). generateSector continues from the same generator.
function sectorHead(seed: string) {
  const rng = makeRng(hashSeed(seed));
  const namer = new Namer();
  const name = namer.nameSystem(rng);
  const cls = rng.pick(["O", "B", "A", "F", "G", "K", "M"] as StarClass[]);
  return { rng, namer, name, cls };
}
export function starOf(seed: string): { name: string; cls: StarClass } { const { name, cls } = sectorHead(seed); return { name, cls }; }

// idPrefix keeps planet ids unique across the sectors of one world: the home sector's are p1..,
// another sector's s<index>p1.. (plan 41).
export function generateSector(seed: string, idPrefix = ""): Sector {
  const { rng, namer, name, cls } = sectorHead(seed);
  const starRadius = rng.range(...K.STAR_RADIUS_RANGE);
  const star: Star = { name, cls, radius: starRadius, mass: (4 / 3) * Math.PI * starRadius ** 3 * K.STELLAR_DENSITY, color: STAR_COLORS[cls], shape: pickShape(rng), spin: pickSpin(rng) };
  const count = rng.int(...K.NUM_PLANETS_RANGE);
  const orbits = spacedOrbits(rng, count, Math.max(K.PLANET_ORBIT_RANGE[0], starRadius * K.INNER_ORBIT_STAR_RADII), K.PLANET_ORBIT_RANGE[1]);
  const planets: Planet[] = [];
  for (let i = 0; i < count; i++) {
    const radius = rng.range(...K.PLANET_RADIUS_RANGE);
    const orbit = orbits[i];
    const period = orbitPeriod(orbit, orbits[0]);
    planets.push({
      id: "", name: "", radius, mass: (4 / 3) * Math.PI * radius ** 3 * K.PLANETARY_DENSITY, orbit, period,
      speed: (2 * Math.PI * orbit) / period, phase: rng.next(),
      richness: rng.int(1, 15), type: namer.describePlanet(rng), atmo: namer.describeAtmo(rng),
      fauna: namer.describeLife(rng), flora: namer.describeLife(rng), ring: rng.next() < 0.3, shape: pickShape(rng), spin: pickSpin(rng),
      explored: false,
    });
  }
  planets.sort((a, b) => a.orbit - b.orbit);
  planets.forEach((p, i) => { p.id = `${idPrefix}p${i + 1}`; p.name = `${name} ${i + 1}`; });
  const outer = planets[planets.length - 1].orbit * 1.12 + K.HUB_GAP;
  const hub: Hub = { x: -outer, y: outer * 0.12 };
  return { seed, name, star, planets, hub };
}

export function orbitPeriod(orbit: number, innermost: number): number { return K.INNER_ORBIT_PERIOD * (orbit / innermost) ** 1.5; }

// Sets each planet's period and speed from its orbit (the list sorted innermost first).
export function timeOrbits(planets: Planet[]): void {
  for (const p of planets) { p.period = orbitPeriod(p.orbit, planets[0].orbit); p.speed = (2 * Math.PI * p.orbit) / p.period; }
}

// A circular orbit at Landroid's speed (decision 15): the angle is the phase plus the arc run
// at the orbital speed over the radius, so the position is a function of time.
export function planetAt(p: Planet, t: number): { pos: Vec; vel: Vec } {
  const R = p.orbit, a = p.phase * 2 * Math.PI + (p.speed / R) * t;
  return { pos: { x: R * Math.cos(a), y: R * Math.sin(a) }, vel: { x: -p.speed * Math.sin(a), y: p.speed * Math.cos(a) } };
}

// A body's turn about its own axis at time t, in radians: every body, star, planet or moon,
// turns once a minute of sim time, the sign from the seed; the per-body magnitude is not used.
export function spinAt(body: { spin: number; phase?: number }, t: number): number { return (body.phase ?? 0) * 2 * Math.PI + Math.sign(body.spin || 1) * K.SPIN_RATE * t; }

export function gravityAt(sector: Sector, t: number, at: Vec): Vec {
  const g = { x: 0, y: 0 };
  const pull = (pos: Vec, mass: number, radius: number) => {
    const dx = pos.x - at.x, dy = pos.y - at.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
    if (d < radius || d === 0) return;
    const a = (K.GRAVITATION * K.SPACECRAFT_MASS * mass) / d2;
    g.x += (dx / d) * a;
    g.y += (dy / d) * a;
  };
  pull({ x: 0, y: 0 }, sector.star.mass, sector.star.radius);
  for (const p of sector.planets) pull(planetAt(p, t).pos, p.mass, p.radius);
  return g;
}
