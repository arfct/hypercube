// The galaxy (plan 41): a disc of sectors laid out from the world seed and joined by fold lanes.
// Nothing here is stored; the client and the server derive the same layout from the seed. Positions
// are in lane units: a Poisson disc by dart throwing (no two sectors closer than one unit), denser
// toward the centre by a radial falloff; the home sector is the one nearest the rim in a seeded
// direction; the lanes are the relative neighbourhood graph (two sectors are joined when no third
// is closer to both than they are to each other), which gives two to five lanes a sector, no
// crossings and one connected graph; a lane's length in units is its warp time at 10 s a unit.
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import { starOf, type StarClass } from "./universe.js";

export type Region = "rim" | "middle" | "core";
export type GalaxySector = { index: number; seed: string; name: string; cls: StarClass; x: number; y: number; region: Region };
// [from, to, length in lane units], from < to.
export type Lane = [number, number, number];
export type Galaxy = { seed: string; count: number; radius: number; home: number; sectors: GalaxySector[]; lanes: Lane[] };

const cache = new Map<string, Galaxy>();
const DART_TRIES_PER_SECTOR = 2000;

// The seed of a sector: the world seed itself for the home sector (so a world made before the
// galaxy keeps its system), the world seed with the index for the rest.
export function sectorSeed(worldSeed: string, index: number, home: number): string { return index === home ? worldSeed : `${worldSeed}/${index}`; }

export function galaxyOf(worldSeed: string, count = K.GALAXY_SECTORS): Galaxy {
  const key = `${count}\n${worldSeed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const rng = makeRng(hashSeed(`${worldSeed}:galaxy`));
  const radius = Math.sqrt(count) * 1.15;
  const pts: { x: number; y: number }[] = [];
  for (let tries = 0; pts.length < count && tries < count * DART_TRIES_PER_SECTOR; tries++) {
    const r = radius * Math.pow(rng.next(), 0.7), a = rng.next() * 2 * Math.PI;
    const x = r * Math.cos(a), y = r * Math.sin(a);
    if (pts.every((p) => Math.hypot(p.x - x, p.y - y) >= 1)) pts.push({ x, y });
  }
  const dir = rng.next() * 2 * Math.PI;
  let home = 0, best = -Infinity;
  pts.forEach((p, i) => { const along = p.x * Math.cos(dir) + p.y * Math.sin(dir); if (along > best) { best = along; home = i; } });
  const sectors: GalaxySector[] = pts.map((p, i) => {
    const seed = sectorSeed(worldSeed, i, home), { name, cls } = starOf(seed), rr = Math.hypot(p.x, p.y) / radius;
    return { index: i, seed, name, cls, x: p.x, y: p.y, region: rr > K.GALAXY_REGIONS[0] ? "rim" : rr > K.GALAXY_REGIONS[1] ? "middle" : "core" };
  });
  const lanes: Lane[] = [];
  const d = (i: number, j: number) => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dij = d(i, j);
    let blocked = false;
    for (let k = 0; k < pts.length && !blocked; k++) if (k !== i && k !== j && Math.max(d(i, k), d(j, k)) < dij) blocked = true;
    if (!blocked) lanes.push([i, j, dij]);
  }
  const g: Galaxy = { seed: worldSeed, count: pts.length, radius, home, sectors, lanes };
  cache.set(key, g);
  return g;
}

export function lanesFrom(g: Galaxy, i: number): Lane[] { return g.lanes.filter((l) => l[0] === i || l[1] === i); }
export function laneBetween(g: Galaxy, i: number, j: number): Lane | null { return g.lanes.find((l) => (l[0] === i && l[1] === j) || (l[0] === j && l[1] === i)) ?? null; }
export function neighboursOf(g: Galaxy, i: number): number[] { return lanesFrom(g, i).map((l) => (l[0] === i ? l[1] : l[0])); }
export function warpSeconds(lane: Lane): number { return lane[2] * K.WARP_SECONDS_PER_UNIT; }
