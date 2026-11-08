// Access at a base's Core (plans 23 and 50): who may dock, edit and take from the pool. A base has
// an owner (the ship that founded it), members with a role, and an "open to all" switch. Roles:
// crew docks, builds and takes from the pool; a visitor only docks. With the base open, anyone is
// crew. An NPC base (plan 49) has no owner and is open. Ships are named by id, so a handle change keeps
// its places; the name beside each id is the one shown, refreshed when the ship is seen.
// This module imports only types and constants from the rest of the sim, so world.ts can call it.
import type { Ship, Structure, WorldState } from "./world.js";
import * as K from "./constants.js";
import { hashSeed } from "./rng.js";

// A player's colour for pings and chat, the same on every client: a line colour by the ship id.
export const PLAYER_COLORS = ["#6FE3E0", "#FFC79A", "#FFB7D5", "#B7B7FF", "#C6FF00"];
export function playerColor(shipId: string): string { return PLAYER_COLORS[hashSeed(String(shipId)) % PLAYER_COLORS.length]; }

export type Role = "owner" | "crew" | "visitor";
export type MemberRole = "crew" | "visitor";
export type Member = { name: string; role: MemberRole };
export type Access = { crew: string | null; members: Record<string, Member>; open: boolean };

export const MEMBER_ROLES: MemberRole[] = ["crew", "visitor"];
const RANK: Record<Role, number> = { visitor: 1, crew: 2, owner: 3 };
const up = (s: string) => s.toUpperCase();

// A new base's access: its founder owns it and it starts open to all (plan 23, Proposed 7).
export function newAccess(founder: Ship | undefined): Access {
  return { crew: founder?.id ?? null, members: {}, open: true };
}
const OPEN: Access = { crew: null, members: {}, open: true };
export function accessOf(s: Structure): Access { return s.access ?? OPEN; }

// The ship's role at a base: owner (crew founder), a member's role, crew while the base is open, else null.
export function roleOf(s: Structure, ship: Ship): Role | null {
  const a = accessOf(s);
  if (a.crew && ship.crew?.crewId === a.crew) return "owner";
  const m = a.members[ship.id];
  if (a.open) return "crew";
  return m ? m.role : null;
}
const atLeast = (s: Structure, ship: Ship, role: Role) => { const r = roleOf(s, ship); return !!r && RANK[r] >= RANK[role]; };
export function mayDock(s: Structure, ship: Ship): boolean { return atLeast(s, ship, "visitor"); }
export function mayEdit(s: Structure, ship: Ship): boolean { return atLeast(s, ship, "crew"); }
// Taking from the pool: building from it, a ship's edit drawing on its docked base, unloading into it.
export function mayTake(s: Structure, ship: Ship): boolean { return atLeast(s, ship, "crew"); }
export function dockRefusal(s: Structure, ship: Ship): string | null { return mayDock(s, ship) ? null : `${up(s.name)} IS CLOSED`; }
export function editRefusal(s: Structure, ship: Ship): string | null {
  if (mayEdit(s, ship)) return null;
  return roleOf(s, ship) === "visitor" ? `VISITORS DO NOT BUILD AT ${up(s.name)}` : `NOT CREW AT ${up(s.name)}`;
}

export function takeRefusal(s: Structure, ship: Ship): string | null { return mayTake(s, ship) ? null : `ONLY CREW TAKE FROM ${up(s.name)}`; }

// The owner's switches. Each returns the refusal, or null.
function ownerRefusal(s: Structure | undefined, ship: Ship, state?: WorldState): string | null {
  if (!s) return "NO SUCH STRUCTURE";
  const a = accessOf(s);
  if (!a.crew) return null; // NPC base or no crew
  const crew = state ? state.crews.find((c) => c.id === a.crew) : undefined;
  return ship.crew?.crewId === a.crew ? null : `ONLY ${up(crew?.name ?? "ITS CREW")} SETS ACCESS`;
}
export function setOpen(state: WorldState, ship: Ship, s: Structure | undefined, on: boolean): string | null {
  const why = ownerRefusal(s, ship, state);
  if (why) return why;
  s!.access!.open = on;
  logLine(state, `${ship.name} ${on ? "opened" : "closed"} ${s!.name} ${on ? "to all" : "to members"}`);
  return null;
}
// The owner renames the base: 1 to 20 letters, digits, space, ., - or _, stored uppercased, and not
// another base's name in this world (names find bases in the log and the jobs).
export const BASE_NAME_RE = /^[A-Za-z0-9 ._-]{1,20}$/;
export function renameBase(state: WorldState, ship: Ship, s: Structure | undefined, raw: unknown): string | null {
  if (!s) return "NO SUCH STRUCTURE";
  const a = accessOf(s);
  if (!a.crew || ship.crew?.crewId !== a.crew) { const crew = state.crews.find((c) => c.id === a.crew); return `ONLY ${up(crew?.name ?? "ITS CREW")} RENAMES ${up(s.name)}`; }
  const name = typeof raw === "string" && BASE_NAME_RE.test(raw) ? raw.trim().toUpperCase() : "";
  if (!name) return "NAME: 1 TO 20 LETTERS, DIGITS, SPACE, . - OR _";
  if (name === s!.name) return null;
  if (state.structures.some((o) => o !== s && o.name === name)) return `${name} IS TAKEN`;
  logLine(state, `${ship.name} renamed ${s!.name} to ${name}`);
  s!.name = name;
  return null;
}
// Sets a member's role, or removes them with role null. The member is a ship in the world, by id.
export function setMember(state: WorldState, ship: Ship, s: Structure | undefined, memberId: string, role: MemberRole | null): string | null {
  const why = ownerRefusal(s, ship, state);
  if (why) return why;
  const who = state.ships.find((q) => q.id === memberId);
  if (!who) return "NO SUCH PLAYER";
  if (who.id === ship.id) return "YOU OWN IT";
  const a = s!.access!;
  if (role === null) {
    if (!a.members[who.id]) return null;
    delete a.members[who.id];
    logLine(state, `${ship.name} took ${who.name} off ${s!.name}`);
    return null;
  }
  if (!MEMBER_ROLES.includes(role)) return "NO SUCH ROLE";
  if (a.members[who.id]?.role === role) return null;
  a.members[who.id] = { name: who.name, role };
  logLine(state, `${ship.name} made ${who.name} ${role} at ${s!.name}`);
  return null;
}
// Joining by an invite (the server checks the code): crew, unless already owner or crew.
export function joinAsCrew(state: WorldState, ship: Ship, s: Structure): string | null {
  const a = s.access ??= newAccess(undefined);
  if (!a.crew || ship.crew?.crewId !== a.crew) return "NOT CREW HERE";
  if (a.members[ship.id]?.role === "crew") return null;
  a.members[ship.id] = { name: ship.name, role: "crew" };
  logLine(state, `${ship.name} joined ${s.name} as crew`);
  return null;
}

// The ships that share a base with this one as owner or member (not through "open"): crewmates,
// whose ships stay visible to each other while offline (canSee).
export function crewmatesOf(state: WorldState, shipId: string): Set<string> {
  const out = new Set<string>();
  for (const s of state.structures) {
    const a = s.access;
    if (!a) continue;
    if (a.crew && state.ships.find((sh) => sh.id === shipId)?.crew?.crewId !== a.crew) continue;
    const ids = [...Object.keys(a.members)];
    if (ids.includes(shipId)) for (const id of ids) if (id !== shipId) out.add(id);
  }
  return out;
}

// Names follow the ships: a renamed ship's owner and member entries take the new name.
export function refreshNames(state: WorldState): void {
  const names = new Map(state.ships.map((q) => [q.id, q.name]));
  for (const s of state.structures) {
    const a = s.access;
    if (!a) continue;
    for (const [id, m] of Object.entries(a.members)) if (names.has(id)) m.name = names.get(id)!;
  }
}

// v11 to v12: every base gets access, owned by the ship named as its founder, open to
// all, so an old world plays as before. Checks the field, so it is safe to run on any version.
export function migrateAccess(state: WorldState): void {
  for (const s of state.structures) {
    if (s.access && typeof s.access === "object") continue;
    s.access = newAccess(state.ships.find((q) => q.name === s.by));
  }
}

// Contribution (plan 15): a weld at a base the welder does not own is logged by name, and a run of
// welds of one block by one ship at one base folds into one line with a count.
const WELD_RE = /^(.+) WELDED (\d+) (.+) AT (.+)$/;
export function noteContribution(state: WorldState, ship: Ship, s: Structure, blockName: string): void {
  const a = accessOf(s);
  if (a.crew && ship.crew?.crewId === a.crew) return;
  const who = up(ship.name), what = up(blockName), where = up(s.name), last = state.log.at(-1);
  const m = last ? WELD_RE.exec(last) : null;
  if (m && m[1] === who && m[3] === what && m[4] === where) { state.log[state.log.length - 1] = `${who} WELDED ${Number(m[2]) + 1} ${what} AT ${where}`; return; }
  logLine(state, `${who} welded 1 ${what} at ${where}`);
}
function logLine(state: WorldState, line: string): void {
  state.log.push(line.toUpperCase());
  if (state.log.length > K.LOG_CAP) state.log.splice(0, state.log.length - K.LOG_CAP);
}
