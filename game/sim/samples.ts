// Samples (plan 56): finds laid on a surface by the seed, in fog until seen. The figure walks to one
// and brings it back; the ship carries its worth as unread Data until it sets down at a base with a
// Computer (research.ts readUnread). A taken sample regrows on its cell one sim day later.
import type { WorldState } from "./world.js";
import type { Planet } from "./universe.js";
import { layoutOf, surfaceStateOf, groundAt, surfaceKey } from "./world.js";
import { homePlanet } from "./home.js";
import { CLEAR, homeFace } from "./surface.js";
import { hashSeed, makeRng } from "./rng.js";
import { SAMPLE_WORTH } from "./research.js";

export const SAMPLE_DAY_SECONDS = 86400;
export const SAMPLES_HOME = 12, SAMPLES_ELSEWHERE = 8;

const cache = new Map<string, number[]>();
// The sample cells of a face (indices y * side + x), from the seed: clear ground, off every field
// cell, at least 3 cells apart; 12 on the home planet and its moon, 8 elsewhere.
export function sampleCells(state: WorldState, p: Planet, face = homeFace(p)): number[] {
  const key = `${state.seed}|${surfaceKey(p.id, face)}`;
  const had = cache.get(key);
  if (had) return had;
  const layout = layoutOf(state, p, face), side = layout.side, rng = makeRng(hashSeed(`${key}:samples`));
  const want = p.home || p.homeMoon ? SAMPLES_HOME : SAMPLES_ELSEWHERE;
  const fieldCells = new Set<number>();
  for (const f of layout.fields) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fieldCells.add((f.y + dy) * side + f.x + dx);
  const out: number[] = [];
  for (let tries = 0; out.length < want && tries < 4000; tries++) {
    const x = rng.int(0, side - 1), y = rng.int(0, side - 1), i = y * side + x;
    if (layout.ground(x, y) !== CLEAR || fieldCells.has(i)) continue;
    if (out.some((j) => Math.hypot((j % side) - x, Math.floor(j / side) - y) < 3)) continue;
    out.push(i);
  }
  cache.set(key, out);
  return out;
}
// Whether a sample stands on this cell now (laid there and not taken within the last day).
export function sampleAt(state: WorldState, p: Planet, face: number, x: number, y: number): boolean {
  const side = layoutOf(state, p, face).side, i = y * side + x;
  if (!sampleCells(state, p, face).includes(i)) return false;
  const takenAt = surfaceStateOf(state, p, face).samples?.[i];
  return takenAt === undefined || state.t - takenAt >= SAMPLE_DAY_SECONDS;
}
export function takeSample(state: WorldState, p: Planet, face: number, cell: number): void {
  const st = surfaceStateOf(state, p, face);
  (st.samples ??= {})[cell] = state.t;
}
// What a sample on this surface is worth (plan 56, Worth by stage of place).
export function sampleWorth(state: WorldState, p: Planet, face: number): number {
  const home = homePlanet(state);
  if (p.id === home.id) return face === homeFace(p) ? SAMPLE_WORTH.landing : SAMPLE_WORTH.face;
  if (p.homeMoon) return SAMPLE_WORTH.moon;
  const inHome = state.sectors[state.galaxy.home]?.planets.some((q) => q.id === p.id) || state.sectors[state.galaxy.home]?.moons?.some((m) => m.id === p.id);
  return inHome ? SAMPLE_WORTH.system : SAMPLE_WORTH.far;
}
// The samples a client draws for a face: every cell and whether it stands now.
export function samplesFor(state: WorldState, p: Planet, face: number): { x: number; y: number; up: boolean }[] {
  const side = layoutOf(state, p, face).side, ground = groundAt(state, p, face);
  return sampleCells(state, p, face).filter((i) => ground(i % side, Math.floor(i / side)) === CLEAR).map((i) => ({ x: i % side, y: Math.floor(i / side), up: sampleAt(state, p, face, i % side, Math.floor(i / side)) }));
}
