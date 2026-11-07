// The client's side of the netcode (docs/netcode.md): the clock everything is drawn at, the
// prediction of your own ship from your stick and the shared sim step, and the smoothing that
// eases every ship from where it was drawn to where a new server state puts it.
import { stepShip, setPilot, setDamping, planetById, planetAt, DT } from "./sim/index.js";

// The client clock: the server time at which a message sent now takes effect, so your own ship and
// the bodies are drawn where your input will meet them. The server's sim clock need not run at the
// wall clock's rate (its tick timer drifts under load; 0.82 to 0.89 measured on a local worker), so
// the rate is fitted over the last WINDOW_MS of states, and the server's time now is the
// least-delayed of those states carried forward at that rate; the round trip is added on top. The
// clock advances every frame at the fitted rate, slewed by at most MAX_SLEW toward that target, so
// it never runs backward; it jumps forward only when more than JUMP_S behind (the first state, a tab
// woken from the background).
// LEAD_MARGIN_S keeps the clock a step ahead of the newest state, so a state never lands in the
// clock's future when the server's tick rate wobbles.
const WINDOW_MS = 4000, MIN_FIT_MS = 1000, MAX_SLEW = 0.1, SLEW_GAIN = 0.5, JUMP_S = 1, DEFAULT_RTT_S = 0.1, LEAD_MARGIN_S = DT;
export function createClock() {
  let samples = [], rtt = null, rate = 1, t = null, at = 0;
  const fit = () => {
    const n = samples.length, span = n ? samples[n - 1][0] - samples[0][0] : 0;
    if (span < MIN_FIT_MS) return 1;
    const mr = samples.reduce((a, s) => a + s[0], 0) / n, ms = samples.reduce((a, s) => a + s[1], 0) / n;
    let num = 0, den = 0;
    for (const [r, s] of samples) { num += (r - mr) * (s - ms); den += (r - mr) ** 2; }
    return Math.min(1.5, Math.max(0.5, (num / den) * 1000));
  };
  const serverNow = (nowMs) => Math.max(...samples.map(([r, s]) => s + (rate * (nowMs - r)) / 1000));
  const target = (nowMs) => serverNow(nowMs) + ((rtt ?? DEFAULT_RTT_S) + LEAD_MARGIN_S) * rate;
  return {
    onState(serverT, nowMs) {
      samples.push([nowMs, serverT]);
      samples = samples.filter((s) => nowMs - s[0] <= WINDOW_MS);
      rate = fit();
    },
    onPong(ms) { rtt = rtt === null ? ms / 1000 : rtt * 0.7 + (ms / 1000) * 0.3; },
    now(nowMs) {
      if (!samples.length) return null;
      if (t !== null && nowMs <= at) return t;
      const goal = target(nowMs);
      if (t === null || goal - t > JUMP_S) { t = goal; at = nowMs; return t; }
      const dt = Math.max(0, (nowMs - at) / 1000), err = goal - (t + dt * rate);
      t += dt * rate * Math.min(1 + MAX_SLEW, Math.max(1 - MAX_SLEW, 1 + err * SLEW_GAIN));
      at = nowMs;
      return t;
    },
    rtt: () => rtt,
    rate: () => rate,
    lead: (nowMs) => (samples.length && t !== null ? t - serverNow(nowMs) : null),
  };
}

// Your own ship, predicted: the last server state of it replayed on a scratch copy of the world
// with the sim's own step, applying each stick message you sent after that state at the clock
// time it was sent (when the server will apply it), then stepped every frame. Inputs older than
// the state are already in it. An order hands the ship to the server's autopilot, so pending stick
// inputs are dropped and the replay follows the state.
const MAX_STEPS = 40, EXTRAPOLATE_S = 0.25;
export function createOwnShip() {
  let inputs = [], scratch = null, ship = null, applied = null;
  const scratchWorld = (state, own) => ({
    ...state, ships: state.ships.map((s) => (s.id === own.id ? own : s)), log: [], ore: state.ore.slice(),
    surfaces: structuredClone(state.surfaces), sectors: { ...state.sectors }, galaxy: { ...state.galaxy, visited: state.galaxy.visited.slice() },
  });
  const apply = (t) => {
    let input = null;
    for (const i of inputs) if (i.at <= t) input = i;
    if (!input) return;
    if (input !== applied) {
      applied = input;
      const m = input.msg;
      if (typeof m.damping === "boolean") setDamping(ship, m.damping);
      setPilot(scratch, ship, !!m.on, Number(m.turn) || 0, Number(m.thrust) || 0, typeof m.aim === "number" ? m.aim : null, !!m.scoop, !!m.fast);
    }
    if (ship.pilot) ship.pilot.at = t;
  };
  const advance = (t) => {
    if (!ship) return;
    for (let n = 0; n < MAX_STEPS && scratch.t + DT <= t; n++) { apply(scratch.t); stepShip(scratch, ship, DT); }
  };
  return {
    input(msg, at) {
      if (msg.type === "order") { inputs = []; return; }
      if (at !== null) inputs.push({ at, msg });
    },
    rebase(state, serverShip, t) {
      if (!serverShip || serverShip.warp) { ship = null; return; }
      inputs = inputs.filter((i) => i.at > state.t);
      ship = structuredClone(serverShip); scratch = scratchWorld(state, ship); scratch.t = state.t; applied = null;
      advance(t);
    },
    clear() { ship = null; },
    pose(t) {
      if (!ship) return null;
      advance(t);
      return { ...motion(scratch, ship, t - scratch.t, EXTRAPOLATE_S), heading: ship.heading, thrust: ship.thrust };
    },
    ship: () => ship,
  };
}

// Where a ship's state carries it dt seconds on: still when docked or in a lane, riding its planet
// when holding, along its velocity otherwise (in space and on a surface, per second in both).
export function motion(state, ship, dt, cap) {
  const k = Math.min(Math.max(dt, 0), cap);
  if (ship.landed || ship.warp || ship.pad) return { x: ship.x, y: ship.y };
  if (ship.holding) {
    const p = planetById(state, ship.holding);
    if (!p) return { x: ship.x, y: ship.y };
    const a = planetAt(p, state.t).pos, b = planetAt(p, state.t + k).pos;
    return { x: ship.x + b.x - a.x, y: ship.y + b.y - a.y };
  }
  return { x: ship.x + ship.vx * k, y: ship.y + ship.vy * k };
}

// Drawn = model + offset. At each new state the offset is set to keep the drawn pose where it
// was, and then returns to zero as a critically damped spring with time constant TAU_S: its rate
// carries over from before the state, so a correction changes neither the drawn position nor its
// speed at once, and is eased in over a few frames. A change of frame (another surface, sector, a
// lane) or an offset past SNAP_UNITS is taken at once.
const TAU_S = 0.15, SNAP_UNITS = 2000, KEYS = ["x", "y", "h"];
export function createSmoother() {
  const springs = new Map();
  const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // The offset and its rate s seconds after it was set: (o0 + B s) e^(-s/τ), B = v0 + o0/τ.
  const at = (sp, nowMs) => {
    const s = Math.max(0, nowMs - sp.at) / 1000, e = Math.exp(-s / TAU_S), o = {}, v = {};
    for (const k of KEYS) { const b = sp.v[k] + sp.o[k] / TAU_S; o[k] = (sp.o[k] + b * s) * e; v[k] = (sp.v[k] - (b * s) / TAU_S) * e; }
    return { o, v };
  };
  return {
    rebase(id, frame, before, model, nowMs) {
      const sp = springs.get(id);
      if (!before || before.frame !== frame || Math.hypot(before.x - model.x, before.y - model.y) > SNAP_UNITS) { springs.set(id, null); return; }
      const rate = sp ? at(sp, nowMs).v : { x: 0, y: 0, h: 0 };
      springs.set(id, { o: { x: before.x - model.x, y: before.y - model.y, h: angle(before.heading - model.heading) }, v: rate, at: nowMs });
    },
    apply(id, frame, model, nowMs) {
      const sp = springs.get(id);
      if (!sp) return { ...model, frame };
      const { o } = at(sp, nowMs);
      return { ...model, x: model.x + o.x, y: model.y + o.y, heading: model.heading + o.h, frame };
    },
  };
}
