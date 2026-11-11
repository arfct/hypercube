// The world's collaboration relays (plan 23, Access and crew): pings, the world chat and invites.
// Nothing here is world state: a ping is relayed and forgotten; the chat's last CHAT_KEEP lines are
// kept in the Durable Object's storage beside the world, not in it. The World Durable Object hands
// each message to handle() before the sim's act(); true means it was taken here.
import type { Connection } from "partyserver";
import type { Ship, WorldState } from "../sim/world.js";
import { playerColor, joinAsCrew, accessOf } from "../sim/access.js";

export type CoopHost = { state(): WorldState; storage: DurableObjectStorage; changed?: () => void; connections(): Iterable<Connection<{ shipId?: string }>>; shipOf(conn: Connection<{ shipId?: string }>): Ship | undefined };
type Msg = { type: string; [k: string]: unknown };

const MARK_KINDS = new Set(["planet", "structure", "ore", "ship"]);
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
// At most one ping a second a player.
const MARK_EVERY_MS = 1000;

// The chat (plan 23, Proposed 8): one line of at most CHAT_MAX characters, CHAT_BURST lines in
// CHAT_WINDOW_MS a player, the last CHAT_KEEP kept and sent to each connection as it opens.
export const CHAT_MAX = 120, CHAT_BURST = 5, CHAT_WINDOW_MS = 10_000, CHAT_KEEP = 50;
const CHAT_KEY = "chat";
// Invites (plan 23, Proposed 8): a code per base, made by its owner, kept here and never in the
// state; one stays valid until the owner makes a new one for that base.
const INVITES_KEY = "invites", CODE_RE = /^[a-z0-9]{8,24}$/;
function newCode(): string { const b = new Uint8Array(8); crypto.getRandomValues(b); return [...b].map((x) => x.toString(36).padStart(2, "0")).join("").slice(0, 12); }
export type ChatLine = { from: string; name: string; color: string; text: string; at: number };
// What a typed line is stored as: printable, single spaces, trimmed, cut to CHAT_MAX; empty is nothing.
export function cleanChat(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
}

export class CoopRelay {
  lastMark = new Map<string, number>();
  said = new Map<string, number[]>();
  chat: ChatLine[] = [];
  invites: Record<string, string> = {};
  constructor(private host: CoopHost) {}

  async load(): Promise<void> {
    this.chat = (await this.host.storage.get<ChatLine[]>(CHAT_KEY)) ?? [];
    this.invites = (await this.host.storage.get<Record<string, string>>(INVITES_KEY)) ?? {};
  }
  // Sent after hello, so a socket that is refused never reads the chat.
  onConnect(conn: Connection<{ shipId?: string }>): void { conn.send(JSON.stringify({ type: "chatlog", lines: this.chat })); }

  handle(conn: Connection<{ shipId?: string }>, msg: Msg): boolean {
    if (msg.type === "say") { this.say(conn, msg); return true; }
    if (msg.type === "invite" || msg.type === "invitecheck" || msg.type === "join") { this.invite(conn, msg); return true; }
    if (msg.type !== "mark") return false;
    const ship = this.host.shipOf(conn);
    const error = (text: string) => conn.send(JSON.stringify({ type: "error", text }));
    if (!ship) return true;
    if (typeof msg.kind !== "string" || !MARK_KINDS.has(msg.kind) || typeof msg.id !== "string" || !ID_RE.test(msg.id)) { error("NOTHING TO PING"); return true; }
    const now = Date.now();
    if (now - (this.lastMark.get(ship.id) ?? 0) < MARK_EVERY_MS) { error("ONE PING A SECOND"); return true; }
    this.lastMark.set(ship.id, now);
    this.broadcast({ type: "mark", kind: msg.kind, id: msg.id, from: ship.id, name: ship.name, color: playerColor(ship.id) });
    return true;
  }

  // via: the agent's mark beside the player's name (server/agent-world.ts) when the line is the agent's.
  say(conn: Connection<{ shipId?: string; via?: string }>, msg: Msg): void {
    const ship = this.host.shipOf(conn);
    if (!ship) return;
    const text = cleanChat(msg.text);
    if (!text) return;
    const now = Date.now(), recent = (this.said.get(ship.id) ?? []).filter((t) => now - t < CHAT_WINDOW_MS);
    if (recent.length >= CHAT_BURST) { conn.send(JSON.stringify({ type: "error", text: "SLOW DOWN: FIVE LINES IN TEN SECONDS" })); return; }
    recent.push(now); this.said.set(ship.id, recent);
    const line: ChatLine = { from: ship.id, name: ship.name + (conn.state?.via ?? ""), color: playerColor(ship.id), text, at: now };
    this.chat.push(line);
    if (this.chat.length > CHAT_KEEP) this.chat.splice(0, this.chat.length - CHAT_KEEP);
    void this.host.storage.put(CHAT_KEY, this.chat);
    this.broadcast({ type: "chat", line });
  }

  // invite {structure, renew?}: the owner's code for the base (a new one with renew, which ends the old).
  // invitecheck {code}: what the code joins, for the joiner's question. join {code}: crew at that base.
  invite(conn: Connection<{ shipId?: string }>, msg: Msg): void {
    const ship = this.host.shipOf(conn), state = this.host.state();
    if (!ship) return;
    const reply = (m: object) => conn.send(JSON.stringify(m)), error = (text: string) => reply({ type: "error", text });
    if (msg.type === "invite") {
      const s = state.structures.find((q) => q.id === msg.structure);
      if (!s) return error("NO SUCH STRUCTURE");
      const a = accessOf(s);
      if (!a.crew || ship.crew?.crewId !== a.crew) return error(`ONLY ${(state.crews.find((c) => c.id === a.crew)?.name ?? "ITS CREW").toUpperCase()} INVITES`);
      let code = Object.keys(this.invites).find((c) => this.invites[c] === s.id);
      if (code && msg.renew === true) { delete this.invites[code]; code = undefined; }
      if (!code) { code = newCode(); this.invites[code] = s.id; void this.host.storage.put(INVITES_KEY, this.invites); }
      return reply({ type: "invite", structure: s.id, code });
    }
    const code = typeof msg.code === "string" && CODE_RE.test(msg.code) ? msg.code : "";
    const s = code ? state.structures.find((q) => q.id === this.invites[code]) : undefined;
    if (!s) return error("THAT INVITE HAS EXPIRED");
    const a = accessOf(s);
    if (msg.type === "invitecheck") return reply({ type: "invited", code, structure: s.id, name: s.name, owner: state.crews.find((c) => c.id === a.crew)?.name ?? "", member: ship.crew?.crewId === a.crew || accessOf(s).members[ship.id]?.role === "crew" });
    const why = joinAsCrew(state, ship, s);
    if (why) return error(why);
    reply({ type: "joined", structure: s.id, name: s.name });
    this.host.changed?.();
  }

  // To every connection playing a ship (everyone signed in sees everyone online, canSee).
  broadcast(msg: object): void {
    const payload = JSON.stringify(msg);
    for (const c of this.host.connections()) if (c.state?.shipId) c.send(payload);
  }
}
