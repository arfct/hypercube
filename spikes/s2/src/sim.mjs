// Toy sim shared by the two Durable Object worlds and by drive.mjs.
// One body on a circular orbit, one ship flying a loop of waypoints at
// constant speed. Time is whole seconds. Plain JS so Node imports it too.

export const DT = 1;
export const ORBIT_PERIOD = 600;
export const ORBIT_RATE = (2 * Math.PI) / ORBIT_PERIOD;
export const ORBIT_RADIUS = 100;
export const SHIP_SPEED = 2;
export const WAYPOINTS = [
  [800, 0],
  [800, 600],
  [0, 600],
  [0, 0],
];

export function initial(epochMs) {
  const state = {
    epochMs,
    t: 0,
    body: { angle: 0 },
    ship: { x: 0, y: 0, leg: 0, order: null },
    log: [],
  };
  issueOrder(state, 0);
  return state;
}

function issueOrder(state, startT) {
  const ship = state.ship;
  const target = WAYPOINTS[ship.leg % WAYPOINTS.length];
  const dx = target[0] - ship.x;
  const dy = target[1] - ship.y;
  const dist = Math.hypot(dx, dy);
  ship.order = {
    from: [ship.x, ship.y],
    target,
    startT,
    eta: startT + dist / SHIP_SPEED,
    dist,
  };
}

function arrive(state, atT) {
  const ship = state.ship;
  const order = ship.order;
  ship.x = order.target[0];
  ship.y = order.target[1];
  state.log.push({ t: atT, event: "arrive", leg: ship.leg, at: order.target });
  ship.leg += 1;
  issueOrder(state, atT);
}

export function tick(state) {
  state.t += DT;
  state.body.angle = (state.body.angle + ORBIT_RATE * DT) % (2 * Math.PI);
  const ship = state.ship;
  const order = ship.order;
  const dx = order.target[0] - ship.x;
  const dy = order.target[1] - ship.y;
  const remaining = Math.hypot(dx, dy);
  const step = SHIP_SPEED * DT;
  if (remaining <= step + 1e-9) {
    arrive(state, state.t);
  } else {
    ship.x += (dx / remaining) * step;
    ship.y += (dy / remaining) * step;
  }
  return state;
}

// Closed form: orbit angle is rate times elapsed; an order whose ETA passed
// completes at its ETA, and the next leg starts from there. Returns the log
// lines the fast-forward produced.
export function fastForward(state, elapsedSeconds) {
  const before = state.log.length;
  const endT = state.t + elapsedSeconds;
  state.body.angle = (state.body.angle + ORBIT_RATE * elapsedSeconds) % (2 * Math.PI);
  const ship = state.ship;
  while (ship.order.eta <= endT) arrive(state, ship.order.eta);
  const order = ship.order;
  const travelled = Math.min(SHIP_SPEED * (endT - order.startT), order.dist);
  const f = order.dist === 0 ? 1 : travelled / order.dist;
  ship.x = order.from[0] + (order.target[0] - order.from[0]) * f;
  ship.y = order.from[1] + (order.target[1] - order.from[1]) * f;
  state.t = endT;
  return state.log.slice(before);
}

export function bodyPosition(state) {
  return [ORBIT_RADIUS * Math.cos(state.body.angle), ORBIT_RADIUS * Math.sin(state.body.angle)];
}

export function summary(state) {
  const [bx, by] = bodyPosition(state);
  return {
    t: state.t,
    bodyAngle: state.body.angle,
    body: [bx, by],
    ship: [state.ship.x, state.ship.y],
    leg: state.ship.leg,
    eta: state.ship.order.eta,
    arrivals: state.log.length,
  };
}

export function clone(state) {
  return JSON.parse(JSON.stringify(state));
}
