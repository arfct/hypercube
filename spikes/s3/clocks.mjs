// S3 clock modes as pure functions over a toy state. Each mode takes the
// state and a real-time step and returns the new state plus how much sim time
// passed for the map and for the pilot. Run: node --test spikes/s3/
//
// Modes, from page question 01:
//   wall      a small world at wall clock: sim time is real time, always
//   global    one global speed that drops to real time while anyone pilots
//   instance  a piloted encounter runs as its own instance at real time while
//             the map waits at its own speed

export const MAP_SPEED = 60;

export function initial() {
  return { mapTime: 0, encounterTime: 0, piloting: false, encounters: [] };
}

export function wall(state, dt) {
  return { ...state, mapTime: state.mapTime + dt, encounterTime: state.mapTime + dt, mapDt: dt, pilotDt: dt };
}

export function global(state, dt) {
  const speed = state.piloting ? 1 : MAP_SPEED;
  const step = dt * speed;
  return { ...state, mapTime: state.mapTime + step, encounterTime: state.mapTime + step, mapDt: step, pilotDt: step };
}

export function instance(state, dt) {
  const mapStep = dt * MAP_SPEED;
  const pilotStep = state.piloting ? dt : 0;
  return { ...state, mapTime: state.mapTime + mapStep, encounterTime: state.encounterTime + pilotStep, mapDt: mapStep, pilotDt: pilotStep };
}

export const MODES = { wall, global, instance };

// Runs a mode for `seconds` of real time at `dt`, with piloting on between
// pilotFrom and pilotTo. Returns the final state and the map time that passed
// while piloting, which is what the map player sees freeze or run.
export function run(mode, seconds, { dt = 1, pilotFrom = 100, pilotTo = 300 } = {}) {
  let state = initial();
  let mapWhilePiloting = 0;
  for (let t = 0; t < seconds; t += dt) {
    state = { ...state, piloting: t >= pilotFrom && t < pilotTo };
    state = mode(state, dt);
    if (state.piloting) mapWhilePiloting += state.mapDt;
  }
  return { state, mapWhilePiloting };
}
