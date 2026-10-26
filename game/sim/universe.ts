// The sector: a star at the origin, planets on square orbits whose position is a function of
// time, a hub at a fixed point. Generated from one seed; nothing here ticks.
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import { Namer } from "./namer.js";

export type StarClass = "O" | "B" | "A" | "F" | "G" | "K" | "M";
export const STAR_COLORS: Record<StarClass, string> = { O: "#6666FF", B: "#CCCCFF", A: "#EEEEFF", F: "#FFFFFF", G: "#FFFF66", K: "#FFCC33", M: "#FF8800" };

export type Star = { name: string; cls: StarClass; radius: number; mass: number; color: string };
export type Planet = {
  id: string; name: string; radius: number; mass: number; orbit: number; period: number; speed: number; phase: number;
  richness: number; type: string; atmo: string; fauna: string; flora: string; ring: boolean;
  explored: boolean;
  extractor: { by: string; builtAt: number; acc: number } | null;
};
export type Hub = { x: number; y: number; pile: number };
export type Sector = { seed: string; name: string; star: Star; planets: Planet[]; hub: Hub };

export type Vec = { x: number; y: number };

export function generateSector(seed: string): Sector {
  const rng = makeRng(hashSeed(seed));
  const namer = new Namer();
  const name = namer.nameSystem(rng);
  const cls = rng.pick(["O", "B", "A", "F", "G", "K", "M"] as StarClass[]);
  const starRadius = rng.range(...K.STAR_RADIUS_RANGE);
  const star: Star = { name, cls, radius: starRadius, mass: (4 / 3) * Math.PI * starRadius ** 3 * K.STELLAR_DENSITY, color: STAR_COLORS[cls] };
  const count = rng.int(...K.NUM_PLANETS_RANGE);
  const planets: Planet[] = [];
  for (let i = 0; i < count; i++) {
    const radius = rng.range(...K.PLANET_RADIUS_RANGE);
    const orbit = rng.range(K.PLANET_ORBIT_RANGE[0], K.PLANET_ORBIT_RANGE[1]);
    const period = Math.sqrt(orbit ** 3 / star.mass) * K.KEPLER_CONSTANT;
    planets.push({
      id: "", name: "", radius, mass: (4 / 3) * Math.PI * radius ** 3 * K.PLANETARY_DENSITY, orbit, period,
      speed: (2 * Math.PI * orbit) / period, phase: rng.next(),
      richness: rng.int(1, 15), type: namer.describePlanet(rng), atmo: namer.describeAtmo(rng),
      fauna: namer.describeLife(rng), flora: namer.describeLife(rng), ring: rng.next() < 0.3,
      explored: false, extractor: null,
    });
  }
  planets.sort((a, b) => a.orbit - b.orbit);
  planets.forEach((p, i) => { p.id = `p${i + 1}`; p.name = `${name} ${i + 1}`; });
  const outer = planets[planets.length - 1].orbit * 1.12 + K.HUB_GAP;
  const hub: Hub = { x: -outer, y: outer * 0.12, pile: 0 };
  return { seed, name, star, planets, hub };
}

// Keplerian timing on a square path (plan 20, proposal 4): the planet runs the square's
// perimeter at the speed the circle would give it. Side order: south, east, north, west in
// sim coordinates, starting at the corner (-R, -R).
export function planetAt(p: Planet, t: number): { pos: Vec; vel: Vec } {
  const R = p.orbit, side = 2 * R, perim = 4 * side;
  let s = ((p.phase * perim + p.speed * t) % perim + perim) % perim;
  if (s < side) return { pos: { x: -R + s, y: -R }, vel: { x: p.speed, y: 0 } };
  s -= side;
  if (s < side) return { pos: { x: R, y: -R + s }, vel: { x: 0, y: p.speed } };
  s -= side;
  if (s < side) return { pos: { x: R - s, y: R }, vel: { x: -p.speed, y: 0 } };
  s -= side;
  return { pos: { x: -R, y: R - s }, vel: { x: 0, y: -p.speed } };
}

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
