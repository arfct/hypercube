// The rules accounts share between the Worker, the world's Durable Object and the client: what a
// ship name (and so a handle) may be, and which per-user settings exist, with their defaults.
// A setting not listed in SETTINGS is never stored; a new one is added here and nowhere else.

// A name as typed: 1 to 16 letters, digits, space, - or _. It is stored trimmed and uppercased.
export const NAME_RE = /^[A-Za-z0-9 _-]{1,16}$/;

// The stored form of a typed name or handle, or null when it is not one.
export function normalizeName(raw: unknown): string | null {
  if (typeof raw !== "string" || !NAME_RE.test(raw)) return null;
  const name = raw.trim().toUpperCase();
  return name ? name : null;
}

export type Settings = { steering: "turn" | "direct"; damping: boolean };

const SPEC: { [K in keyof Settings]: { fallback: Settings[K]; valid: (v: unknown) => v is Settings[K] } } = {
  steering: { fallback: "turn", valid: (v): v is Settings["steering"] => v === "turn" || v === "direct" },
  damping: { fallback: true, valid: (v): v is boolean => typeof v === "boolean" },
};
export const SETTING_KEYS = Object.keys(SPEC) as (keyof Settings)[];

export function defaultSettings(): Settings {
  return { steering: SPEC.steering.fallback, damping: SPEC.damping.fallback };
}

// Stored settings read back: known keys with valid values, the default for anything else.
export function readSettings(stored: unknown): Settings {
  const out = defaultSettings() as Record<string, unknown>;
  if (stored && typeof stored === "object") for (const k of SETTING_KEYS) if (SPEC[k].valid((stored as Record<string, unknown>)[k])) out[k] = (stored as Record<string, unknown>)[k];
  return out as Settings;
}

// A partial update: the known keys it carries, or an error naming the first invalid one. Unknown
// keys are dropped, so an older or newer client cannot store what this build does not know.
export function settingsPatch(body: unknown): { patch: Partial<Settings> } | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "settings must be an object" };
  const patch: Record<string, unknown> = {};
  for (const k of SETTING_KEYS) {
    if (!(k in body)) continue;
    const v = (body as Record<string, unknown>)[k];
    if (!SPEC[k].valid(v)) return { error: `invalid ${k}` };
    patch[k] = v;
  }
  return { patch: patch as Partial<Settings> };
}

// Who sees which ship (plan 03, "Who sees which ship"): your own ship always; another only while
// its player is signed in (an account owns it) and online. The server sends a viewer only the
// ships this allows. Plan 23's access extends this one rule: a crewmate (a ship sharing a base with
// the viewer as owner or member, sim/access.ts crewmatesOf) stays visible while offline, parked where it was left.
export function canSee(viewerShipId: string | null | undefined, ship: { id: string; online: boolean }, signedIn: boolean, crewmate = false): boolean {
  return ship.id === viewerShipId || (signedIn && (ship.online || crewmate));
}
