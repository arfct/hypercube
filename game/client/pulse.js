// Block status (plan 62), pure: the half-beat scheduler shared by a production's pulse and its tone, the pulse's
// envelope, a running machine's breathing, and the dealing of a grid's cargo pool over its bins. No DOM, no audio:
// importable by node tests (scripts/pulse-path.mjs).

// The music's grid (plan 25): the beat is a quarter at `tempo` bpm, the half beat an eighth, 30 / tempo seconds.
export const halfBeat = (tempo) => 30 / tempo;
// Song time's origin: plan 25's song time is wall seconds mod 86400, so the grid starts at each UTC midnight.
export const dayEpoch = (now) => Math.floor(now / 86400) * 86400;
// Lead: a production seen closer than this to a half beat waits for the next one, so the tone can still be scheduled.
export const LEAD = 0.02;
// The first half beat at least `lead` after `now` (wall seconds), on the grid that starts at `epoch`.
export function nextHalfBeat(now, tempo, epoch = dayEpoch(now), lead = LEAD) {
  const h = halfBeat(tempo);
  return epoch + Math.ceil((now - epoch + lead) / h) * h;
}

// The pulse (Proposed 7): up to PEAK over ATTACK, then an exponential fall with time constant FALL, gone at END.
export const PULSE = { PEAK: 0.14, ATTACK: 0.06, FALL: 0.12, END: 0.5 };
// k: the flash's strength 0..1; scale: the block's scale (1 under reduced motion).
export function envelope(dt, reduced = false) {
  if (!(dt >= 0) || dt >= PULSE.END) return { k: 0, scale: 1 };
  const k = dt < PULSE.ATTACK ? dt / PULSE.ATTACK : Math.exp(-(dt - PULSE.ATTACK) / PULSE.FALL);
  return { k, scale: reduced ? 1 : 1 + PULSE.PEAK * k };
}
// A running machine's overlay opacity (Proposed 8): 0.1 to 0.35 once per beat, in phase with the grid (brightest
// on the beat); held at 0.25 under reduced motion.
export function breathe(now, tempo, epoch = dayEpoch(now), reduced = false) {
  if (reduced) return 0.25;
  const beat = 2 * halfBeat(tempo), ph = (((now - epoch) / beat) % 1 + 1) % 1;
  return 0.1 + 0.25 * (0.5 + 0.5 * Math.cos(2 * Math.PI * ph));
}

// One scheduler for pulses and tones: schedule() stamps each production with the one time both use; pulseOf()
// reads a block's current pulse. Keys are `${owner}|${piece}`.
export function createScheduler() {
  const pulses = new Map();
  return {
    // events: [{ owner, piece, item, ... }] seen at wall time `now`; returns them with `at`, all on one half beat.
    schedule(events, now, tempo, epoch = dayEpoch(now)) {
      const at = nextHalfBeat(now, tempo, epoch);
      return events.map((e) => { const s = { ...e, at }; if (e.piece != null) pulses.set(`${e.owner}|${e.piece}`, s); return s; });
    },
    // The pulse a block shows at `now`: { at, item, k, scale } or null.
    pulseOf(owner, piece, now, reduced = false) {
      const p = pulses.get(`${owner}|${piece}`); if (!p) return null;
      if (now - p.at >= PULSE.END) { pulses.delete(`${owner}|${piece}`); return null; }
      return { ...p, ...envelope(now - p.at, reduced) };
    },
    // Whether any pulse is scheduled or playing (the frame loop redraws while one is).
    active(now) { for (const [k, p] of pulses) { if (now - p.at < PULSE.END) return true; pulses.delete(k); } return false; },
    pending() { return [...pulses.values()]; },
  };
}

// The bins that draw contents (Proposed 1): their capacity and their tray's slots.
export const BINS = { cargo: { cap: 10, trays: [9] }, storage: { cap: 50, trays: [4, 4, 4, 4] } };
// The order a 3 x 3 tray fills its slots, centre first, then the edges' middles, then the corners, so a nearly empty
// bin's cubes sit where its walls hide them least; the cubes list is in this order (render/blockmodels.js lays it).
export const TRAY_ORDER = { 9: [4, 1, 3, 5, 7, 0, 2, 6, 8], 4: [0, 1, 2, 3] };
// Deals a pool (items by kind) over the welded bins in piece order (Proposed 2): kinds sorted by count, most first,
// then by name, laid end to end. Returns Map(piece id -> trays), a tray per bin of the block (Storage has four):
// { fill 0..1, cubes: [item, ...] }, ceil(slots x fill) cubes, each the kind at its place in the run.
export function dealContents(items, pieces) {
  const run = Object.entries(items ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const kindAt = (u) => { let acc = 0; for (const [k, n] of run) { acc += n; if (u < acc) return k; } return run.length ? run[run.length - 1][0] : null; };
  let left = run.reduce((a, [, n]) => a + n, 0), offset = 0;
  const out = new Map();
  for (const q of pieces ?? []) {
    const b = BINS[q.block]; if (!b || !q.welded) continue;
    const per = b.cap / b.trays.length, trays = [];
    for (const slots of b.trays) {
      const held = Math.max(0, Math.min(per, left)), fill = held / per, count = Math.ceil(slots * fill - 1e-9), cubes = [];
      for (let i = 0; i < count; i++) cubes.push(kindAt(offset + Math.min(held - 1e-9, ((i + 0.5) / slots) * per)));
      trays.push({ fill, cubes }); left -= held; offset += held;
    }
    out.set(q.id, trays);
  }
  return out;
}
// A short key of the dealt contents, for the station's redraw key.
export const contentsKey = (dealt) => [...dealt].map(([id, t]) => id + ":" + t.map((x) => x.cubes.join("+") + "@" + x.fill.toFixed(2)).join("/")).join(",");
