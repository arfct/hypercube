// Game controllers (plan 38): navigator.getGamepads() polled once a frame, the standard mapping
// (Xbox, PlayStation, Backbone and Kishi phone controllers alike). The poll reports the left
// stick, the triggers and the bumpers as a flight stick, and each button's press edge. A press or
// a deflection makes the controller the active input; a touch on the view hands it back (the
// caller clears `active`). No remapping yet.
const DEADZONE = 0.15, TRIGGER_ON = 0.1;
// A held D-pad direction repeats: a step every REPEAT_MS after REPEAT_DELAY_MS (plan 38).
const REPEAT_DELAY_MS = 400, REPEAT_MS = 150;
// Standard-mapping button indices.
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const dead = (v) => (Math.abs(v) < DEADZONE ? 0 : Math.sign(v) * ((Math.abs(v) - DEADZONE) / (1 - DEADZONE)));

export function createGamepad({ onPress, onConnect } = {}) {
  const pad = { connected: false, id: "", active: false, turn: 0, thrust: 0, x: 0, y: 0, rx: 0, ry: 0, pressed: new Set() };
  const heldAt = new Map();
  addEventListener("gamepadconnected", (e) => { pad.connected = true; pad.id = shortId(e.gamepad.id); onConnect?.(true, pad.id); });
  addEventListener("gamepaddisconnected", () => { if (!first()) { pad.connected = false; pad.active = false; onConnect?.(false, pad.id); } });
  function first() { const list = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of list) if (g && g.connected) return g; return null; }
  // Reads the first connected controller: the stick values and the button edges since the last poll.
  function poll() {
    const g = first();
    if (!g) { if (pad.connected) { pad.connected = false; pad.active = false; pad.turn = pad.thrust = pad.x = pad.y = 0; onConnect?.(false, pad.id); } return pad; }
    if (!pad.connected) { pad.connected = true; pad.id = shortId(g.id); onConnect?.(true, pad.id); }
    const ax = g.axes, b = (i) => g.buttons[i] ? g.buttons[i].value || (g.buttons[i].pressed ? 1 : 0) : 0;
    const lx = dead(ax[0] || 0), ly = dead(ax[1] || 0);
    pad.rx = dead(ax[2] || 0); pad.ry = dead(ax[3] || 0);
    const rt = b(BTN.RT), lt = b(BTN.LT);
    // Forward on the stick or the right trigger thrusts; the left trigger brakes when nothing thrusts.
    const forward = Math.max(rt > TRIGGER_ON ? rt : 0, Math.max(0, -ly));
    pad.thrust = forward > 0 ? Math.min(1, forward) : lt > TRIGGER_ON ? -Math.min(1, lt) : 0;
    pad.turn = lx; pad.x = lx; pad.y = ly;
    let moved = lx !== 0 || ly !== 0 || pad.rx !== 0 || pad.ry !== 0 || rt > TRIGGER_ON || lt > TRIGGER_ON;
    for (let i = 0; i < g.buttons.length; i++) {
      const down = g.buttons[i].pressed || g.buttons[i].value > 0.5;
      if (down && !pad.pressed.has(i)) { pad.pressed.add(i); moved = true; heldAt.set(i, performance.now() + REPEAT_DELAY_MS); onPress?.(i, pad, false); }
      else if (down && i >= BTN.UP && heldAt.get(i) <= performance.now()) { heldAt.set(i, performance.now() + REPEAT_MS); onPress?.(i, pad, true); }
      else if (!down && pad.pressed.has(i)) pad.pressed.delete(i);
    }
    if (moved) pad.active = true;
    return pad;
  }
  return { pad, poll, release: () => { pad.active = false; } };
}
// "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)" reads as XBOX WIRELESS CONTROLLER.
function shortId(id) { return String(id || "CONTROLLER").replace(/\(.*$/, "").trim().toUpperCase().slice(0, 24) || "CONTROLLER"; }
