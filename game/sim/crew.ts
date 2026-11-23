// Crews (plan 57): a named group of ships with one record. Every ship is in exactly one crew. The
// world is made with one default crew whose home is plan 22's landing site; a ship arriving with
// an invite joins that base's crew, without one the default crew. Data, known blocks and firsts
// (plan 56), standing per NPC base and the visited sectors live on the crew; fog is keyed by it.
// `newcrew` and `leave` are not built: newCrew is exported for tests and the later message.
import type { Ship, WorldState } from "./world.js";
import { landingSite, setDownHome } from "./home.js";
import { homeFace } from "./surface.js";
import { STARTER_KNOWN } from "./research.js";
import { unionRevealed } from "./fog.js";

export type CrewHome = { sector: number; body: string; face: number; site: [number, number] };
export type Crew = {
  id: string; name: string; founder: string | null; home: CrewHome; members: string[];
  data: number; known: string[]; firsts: string[];
  standing: Record<string, number>; visited: number[]; foundedAt: number;
  // The block the crew is learning (plan 72, Decision 1; sim/research.ts): its Data is spent at t0 and it is known at t1. One at a time.
  research?: { block: string; t0: number; t1: number } | null;
};

const up = (s: string) => s.toUpperCase();
export function newCrew(state: WorldState, id: string, name: string, home: CrewHome, founder: Ship | null = null): Crew {
  const crew: Crew = { id, name: up(name), founder: founder?.id ?? null, home, members: [], data: 0, known: [...STARTER_KNOWN], firsts: [], standing: {}, visited: [home.sector], foundedAt: state.t };
  state.crews.push(crew);
  if (founder) joinCrew(state, founder, crew);
  return crew;
}
export function crewOf(state: WorldState, shipId: string | null | undefined): Crew | undefined {
  if (!shipId) return undefined;
  const id = state.ships.find((s) => s.id === shipId)?.crew?.crewId;
  return (id && state.crews.find((c) => c.id === id)) || state.crews.find((c) => c.members.includes(shipId));
}
export function crewById(state: WorldState, id: string | null | undefined): Crew | undefined { return id ? state.crews.find((c) => c.id === id) : undefined; }
export function defaultCrew(state: WorldState): Crew { return crewById(state, state.defaultCrew) ?? createDefaultCrew(state); }
export function crewName(state: WorldState, ship: Ship): string { return crewOf(state, ship.id)?.name ?? "NO CREW"; }
// The home of the world's default crew: the home planet's landing site, on its home face.
function worldHome(state: WorldState): CrewHome {
  const site = landingSite(state);
  return { sector: state.galaxy.home, body: site.planet.id, face: homeFace(site.planet), site: [site.x, site.y] };
}
export function createDefaultCrew(state: WorldState): Crew {
  state.crews ??= [];
  const had = crewById(state, state.defaultCrew);
  if (had) return had;
  const home = worldHome(state), crew = newCrew(state, "crew-1", landingSite(state).planet.name, home);
  state.defaultCrew = crew.id;
  return crew;
}
// A new ship joins the crew it was invited to, else the default crew; the first ship in founds it.
export function arriveInCrew(state: WorldState, ship: Ship, crewId: string | null = null): Crew {
  const crew = crewById(state, crewId) ?? defaultCrew(state);
  joinCrew(state, ship, crew);
  return crew;
}
// Joining moves the ship between crews; nothing merges. A ship outside the new crew's home body is
// set down at the crew's landing site with its cargo (plan 57, Settled 4).
export function joinCrew(state: WorldState, ship: Ship, crew: Crew): string | null {
  const old = crewOf(state, ship.id);
  if (old?.id === crew.id) { if (!crew.members.includes(ship.id)) crew.members.push(ship.id); ship.crew = { crewId: crew.id }; return null; }
  if (old) old.members = old.members.filter((id) => id !== ship.id);
  crew.members.push(ship.id);
  crew.founder ??= ship.id;
  ship.crew = { crewId: crew.id };
  const atHome = ship.surface === crew.home.body || ship.holding === crew.home.body || ship.landed === crew.home.body;
  if (old && !atHome) {
    if (crew.home.body === landingSite(state).planet.id) setDownHome(state, ship);
    else Object.assign(ship, { x: crew.home.site[0], y: crew.home.site[1], vx: 0, vy: 0, thrust: 0, landed: null, holding: null, surface: crew.home.body, face: crew.home.face, mode: "drive", mining: 0, figure: null, pad: null, order: null, pilot: null, sectorIndex: crew.home.sector, warp: null });
  }
  return null;
}
// The crew's own name, set by its founder (`crewname {text}`), cleaned like a base name.
export function renameCrew(state: WorldState, ship: Ship, raw: string): string | null {
  const crew = crewOf(state, ship.id);
  if (!crew) return "NO CREW";
  if (crew.founder !== ship.id) return `ONLY ${up(state.ships.find((s) => s.id === crew.founder)?.name ?? "THE FOUNDER")} NAMES THE CREW`;
  const name = up(String(raw ?? "").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim()).slice(0, 20);
  if (!name) return "NAME: 1 TO 20 LETTERS";
  if (state.crews.some((c) => c.id !== crew.id && c.name === name)) return `${name} IS TAKEN`;
  crew.name = name;
  return null;
}
// Crewmates: the other ships of the crew.
export function crewmatesOf(state: WorldState, shipId: string): Set<string> {
  const crew = crewOf(state, shipId);
  return new Set(crew ? crew.members.filter((id) => id !== shipId) : []);
}
export function noteVisited(state: WorldState, ship: Ship, index: number): void {
  const crew = crewOf(state, ship.id);
  if (crew && !crew.visited.includes(index)) crew.visited.push(index);
}

// v20 to v21: one default crew holding every ship and base; standing (per base per ship name) and
// fog (per ship) unioned onto it; the world's welded-once set becomes what the crew knows. Safe to
// run twice: a state with crews is left alone.
export function migrateCrews(state: WorldState): void {
  state.crews ??= [];
  if (state.crews.length) { for (const ship of state.ships) if (!ship.crew) joinCrew(state, ship, defaultCrew(state)); return; }
  const crew = createDefaultCrew(state);
  for (const ship of state.ships) { crew.members.push(ship.id); ship.crew = { crewId: crew.id }; }
  crew.founder = state.ships[0]?.id ?? null;
  for (const s of state.structures) if (s.access && !s.access.crew) s.access.crew = crew.id;
  for (const [baseId, byName] of Object.entries(state.trade?.standing ?? {})) {
    const best = Math.max(0, ...Object.values(byName));
    state.trade.standing[baseId] = { [crew.id]: best };
    if (best) crew.standing[baseId] = best;
  }
  for (const st of Object.values(state.surfaces ?? {})) {
    if (!st.revealed) continue;
    const all = Object.values(st.revealed);
    st.revealed = all.length ? { [crew.id]: unionRevealed(all) } : {};
  }
  const legacy = state as unknown as { unlocked?: string[] };
  crew.known = [...new Set([...crew.known, ...(legacy.unlocked ?? [])])];
  delete legacy.unlocked;
}
