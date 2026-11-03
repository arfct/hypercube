// The world's collaboration relays (plan 23, Access and crew): pings now, the chat and invites
// later. Nothing here is world state: a ping is relayed and forgotten. The World Durable Object
// hands each message to handle() before the sim's act(); true means it was taken here.
import type { Connection } from "partyserver";
import type { Ship, WorldState } from "../sim/world.js";
import { playerColor } from "../sim/access.js";

export type CoopHost = { state(): WorldState; connections(): Iterable<Connection<{ shipId?: string }>>; shipOf(conn: Connection<{ shipId?: string }>): Ship | undefined };
type Msg = { type: string; [k: string]: unknown };

const MARK_KINDS = new Set(["planet", "hub", "structure", "ore", "ship"]);
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
// At most one ping a second a player.
const MARK_EVERY_MS = 1000;

export class CoopRelay {
  lastMark = new Map<string, number>();
  constructor(private host: CoopHost) {}

  handle(conn: Connection<{ shipId?: string }>, msg: Msg): boolean {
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

  // To every connection playing a ship (everyone signed in sees everyone online, canSee).
  broadcast(msg: object): void {
    const payload = JSON.stringify(msg);
    for (const c of this.host.connections()) if (c.state?.shipId) c.send(payload);
  }
}
