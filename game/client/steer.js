// Steering modes (plan 38): a mapping layer between the input and the sim's pilot message.
// TURN: left and right turn the ship, up thrusts along its heading, down brakes (the sim's own
// interface). DIRECT: the input vector is a direction to thrust in, taken in screen space; the
// ship turns toward it at its turn rate and thrusts once it faces within THRUST_CONE of it, so
// it still moves like a ship and not a puck. The choice is kept in localStorage, Turn by default.
export const STEERING_KEY = "exo.steering";
export const STEERINGS = ["turn", "direct"];
export const THRUST_CONE = Math.PI / 4;
// Seconds the proportional turn looks ahead: about two stick sends plus a tick of latency, so
// the ship settles on the wanted heading without hunting round it.
export const TURN_HORIZON = 0.25;
const DEADBAND = (1.5 * Math.PI) / 180;

export function loadSteering() { const v = localStorage.getItem(STEERING_KEY); return STEERINGS.includes(v) ? v : "turn"; }
export function saveSteering(mode) { localStorage.setItem(STEERING_KEY, mode); }

// The signed angle from `from` to `to`, in (-pi, pi].
export function angleTo(from, to) { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d <= -Math.PI) d += 2 * Math.PI; return d; }

// The pilot message for Direct steering: a turn toward the wanted heading, proportional so it
// stops there, and thrust only once the ship faces near enough. `turnRate` is the ship's in rad/s.
export function directStick(heading, want, strength, turnRate) {
  const d = angleTo(heading, want);
  const turn = Math.abs(d) < DEADBAND ? 0 : Math.max(-1, Math.min(1, d / (turnRate * TURN_HORIZON)));
  const thrust = Math.abs(d) <= THRUST_CONE ? Math.max(0, Math.min(1, strength)) : 0;
  return { turn, thrust };
}
