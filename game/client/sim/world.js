// The world: a sector plus ships, loose ore and the log. step() advances it one fixed tick;
// fastForward() covers the time nobody was connected, in closed form where it can.
import * as K from "./constants.js";
import { generateSector, planetAt, gravityAt } from "./universe.js";
const MECO = 2;
const LAUNCH_THRUST_TIME = 3;
const BRAKE_ACCEL = K.MAIN_ENGINE_ACCEL * K.AUTOPILOT_BRAKE_FRACTION;
export function createWorld(seed, now) {
    return { v: 1, sector: generateSector(seed), t: 0, ships: [], ore: [], log: [`SECTOR ${seed.toUpperCase()} GENERATED`], nextId: 1, savedAt: now };
}
export function log(state, line) {
    state.log.push(line.toUpperCase());
    if (state.log.length > K.LOG_CAP)
        state.log.splice(0, state.log.length - K.LOG_CAP);
}
export function planetById(state, id) {
    return state.sector.planets.find((p) => p.id === id);
}
export function findShip(state, name) {
    return state.ships.find((s) => s.name === name);
}
export function spawnShip(state, name) {
    const hub = state.sector.hub, n = state.ships.length;
    const ship = {
        id: `s${state.nextId++}`, name, x: hub.x + K.HUB_RADIUS * 1.6 * Math.cos(n * 1.3), y: hub.y + K.HUB_RADIUS * 1.6 * Math.sin(n * 1.3),
        vx: 0, vy: 0, heading: 0, thrust: 0, cargo: 0, landed: "hub", launchedAt: -1e9, order: null, pilot: null, damping: true, online: true, lastSeen: state.t,
    };
    state.ships.push(ship);
    log(state, `${name} docked a new ship at the hub`);
    return ship;
}
export function giveOrder(state, ship, o) {
    const needsPlanet = o.kind === "go" || o.kind === "build" || o.kind === "scoop";
    const planet = needsPlanet ? planetById(state, o.target ?? null) : undefined;
    if (needsPlanet && !planet)
        return "NO SUCH BODY";
    if (o.kind === "build" && planet.extractor)
        return "EXTRACTOR ALREADY THERE";
    if (o.kind === "scoop" && ship.cargo >= K.CARGO_CAP)
        return "CARGO FULL";
    ship.pilot = null;
    ship.order = { kind: o.kind, target: planet?.id ?? null, issuedAt: state.t, exe: "SELECTING" };
    return null;
}
export function setPilot(state, ship, on, turn, thrust, aim = null) {
    if (!on) {
        ship.pilot = null;
        ship.thrust = 0;
        return;
    }
    ship.order = null;
    ship.pilot = { turn: clamp(turn, -1, 1), thrust: clamp(thrust, 0, 1), aim: Number.isFinite(aim) ? norm(aim) : null, at: state.t };
}
export function setDamping(ship, on) { ship.damping = on; }
// Ships stored before the damping field existed coast as if it were on. A sector stored before
// bodies had shapes and spins, and before orbits were circles, takes them from a fresh generation
// of its seed; one stored before orbits were spaced takes the fresh orbits and hub as well. Landed
// and docked ships are re-seated on their planets' and the hub's new positions.
export function upgradeState(state) {
    for (const s of state.ships)
        if (typeof s.damping !== "boolean")
            s.damping = true;
    const sector = state.sector;
    const shaped = sector.planets.every((p) => typeof p.shape === "string");
    const spaced = sector.planets.every((p, i) => (i === 0 ? p.orbit >= sector.star.radius * K.INNER_ORBIT_STAR_RADII : p.orbit - sector.planets[i - 1].orbit >= K.ORBIT_MIN_GAP - 1));
    if (shaped && spaced)
        return;
    const fresh = generateSector(sector.seed);
    if (!shaped) {
        sector.star.shape = fresh.star.shape;
        sector.star.spin = fresh.star.spin;
        sector.planets.forEach((p, i) => { const f = fresh.planets[i] ?? fresh.planets[0]; p.shape = f.shape; p.spin = f.spin; });
    }
    if (!spaced) {
        sector.planets.forEach((p, i) => { const f = fresh.planets[i] ?? fresh.planets[fresh.planets.length - 1]; p.orbit = f.orbit; p.period = f.period; p.speed = f.speed; });
        sector.hub.x = fresh.hub.x;
        sector.hub.y = fresh.hub.y;
    }
    for (const s of state.ships) {
        if (s.landed === "hub") {
            s.x = sector.hub.x + K.HUB_RADIUS * 1.6 * Math.cos(s.heading);
            s.y = sector.hub.y + K.HUB_RADIUS * 1.6 * Math.sin(s.heading);
            s.vx = s.vy = 0;
            continue;
        }
        const p = s.landed ? planetById(state, s.landed) : undefined;
        if (!p)
            continue;
        const { pos, vel } = planetAt(p, state.t);
        s.x = pos.x + Math.cos(s.heading) * (p.radius + K.SHIP_RADIUS);
        s.y = pos.y + Math.sin(s.heading) * (p.radius + K.SHIP_RADIUS);
        s.vx = vel.x;
        s.vy = vel.y;
    }
}
// The time the autopilot's profile takes over a straight distance from a closing speed: accelerate
// at the main engine to the limit, cruise, brake at the braking rate (plan 13, proposal 6). Gravity
// and the detour round the star are ignored, so this is a floor.
export function flightEta(dist, closingSpeed) {
    const a = K.MAIN_ENGINE_ACCEL, b = BRAKE_ACCEL, vmax = K.CRAFT_SPEED_LIMIT;
    const v = clamp(closingSpeed, 0, vmax);
    const accelDist = (vmax * vmax - v * v) / (2 * a), brakeDist = (vmax * vmax) / (2 * b);
    if (accelDist + brakeDist >= dist) {
        const peak = Math.sqrt((2 * a * b * dist + b * v * v) / (a + b));
        return Math.max(0, (peak - v) / a) + peak / b;
    }
    return (vmax - v) / a + (dist - accelDist - brakeDist) / vmax + vmax / b;
}
export function orePos(state, ore, t = state.t) {
    const p = planetById(state, ore.planet);
    if (!p)
        return null;
    const { pos, vel } = planetAt(p, t);
    const r = ore.r0 + K.ORE_DRIFT * (t - ore.born);
    return { pos: { x: pos.x + Math.cos(ore.angle) * r, y: pos.y + Math.sin(ore.angle) * r }, vel, r };
}
// ---- one tick ----
export function step(state, dt) {
    const t = state.t;
    for (const ship of state.ships)
        controlShip(state, ship, dt);
    for (const ship of state.ships)
        moveShip(state, ship, dt);
    spillOre(state, dt, false);
    dropLostOre(state);
    for (const ship of state.ships)
        scoopNearby(state, ship, false);
    state.t = t + dt;
}
function controlShip(state, ship, dt) {
    if (ship.pilot) {
        if (state.t - ship.pilot.at > K.PILOT_DEADMAN)
            ship.pilot.thrust = 0;
        ship.heading = ship.pilot.aim !== null ? ship.pilot.aim : norm(ship.heading + ship.pilot.turn * K.TURN_RATE * dt);
        ship.thrust = ship.pilot.thrust;
        if (ship.landed && ship.thrust > 0)
            launch(state, ship);
        return;
    }
    if (!ship.order) {
        ship.thrust = 0;
        return;
    }
    autopilot(state, ship, ship.order, dt);
}
function launch(state, ship, towards) {
    if (ship.landed && ship.landed !== "hub") {
        const p = planetById(state, ship.landed), { pos } = planetAt(p, state.t);
        ship.heading = Math.atan2(ship.y - pos.y, ship.x - pos.x);
    }
    else if (towards) {
        ship.heading = Math.atan2(towards.y - ship.y, towards.x - ship.x);
    }
    ship.landed = null;
    ship.launchedAt = state.t;
}
// A straight line that crosses the star's well is bent round it: the target for direction
// becomes a waypoint beside the star, while braking still measures the real distance.
function avoidStar(state, ship, target) {
    const avoid = state.sector.star.radius * 2.5;
    const dx = target.x - ship.x, dy = target.y - ship.y, dist = Math.hypot(dx, dy);
    if (dist < 1)
        return target;
    const ux = dx / dist, uy = dy / dist;
    const proj = clamp(-(ship.x * ux + ship.y * uy), 0, dist);
    const cx = ship.x + ux * proj, cy = ship.y + uy * proj, cd = Math.hypot(cx, cy);
    if (cd >= avoid || proj <= 0 || proj >= dist || Math.hypot(ship.x, ship.y) < avoid)
        return target;
    const side = cd > 1 ? { x: cx / cd, y: cy / cd } : { x: -uy, y: ux };
    return { x: side.x * avoid * 1.3, y: side.y * avoid * 1.3 };
}
function autopilot(state, ship, order, dt) {
    const hub = state.sector.hub;
    const finish = (line) => { ship.order = null; ship.thrust = 0; if (line)
        log(state, line); };
    const planet = planetById(state, order.target);
    if (order.kind === "go" || order.kind === "build") {
        if (!planet)
            return finish();
        if (ship.landed === planet.id) {
            if (order.kind === "build") {
                planet.extractor = { by: ship.name, builtAt: state.t, acc: 0 };
                return finish(`${ship.name} built an extractor at ${planet.name}`);
            }
            return finish(`${ship.name} landed at ${planet.name}`);
        }
        const { pos, vel } = planetAt(planet, state.t);
        steer(state, ship, order, pos, vel, planet.radius - 50, dt);
        return;
    }
    if (order.kind === "scoop") {
        if (!planet)
            return finish();
        if (ship.cargo >= K.CARGO_CAP)
            return finish(`${ship.name} cargo full at ${planet.name}`);
        const chunk = nearestOre(state, ship, planet.id);
        if (!chunk)
            return finish(`${ship.name} found no ore at ${planet.name}`);
        const at = orePos(state, chunk);
        steer(state, ship, order, at.pos, at.vel, K.SCOOP_RADIUS * 0.5, dt, true);
        return;
    }
    if (ship.landed === "hub") {
        if (order.kind === "haul" && ship.cargo > 0) {
            hub.pile += ship.cargo;
            const n = ship.cargo;
            ship.cargo = 0;
            return finish(`${ship.name} unloaded ${n} ore at the hub`);
        }
        return finish(`${ship.name} docked at the hub`);
    }
    steer(state, ship, order, { x: hub.x, y: hub.y }, { x: 0, y: 0 }, K.DOCK_RADIUS * 0.6, dt);
}
function nearestOre(state, ship, planetId) {
    let best = null, bestD = Infinity;
    for (const o of state.ore) {
        if (o.planet !== planetId)
            continue;
        const at = orePos(state, o);
        if (!at)
            continue;
        const d = Math.hypot(at.pos.x - ship.x, at.pos.y - ship.y);
        if (d < bestD) {
            bestD = d;
            best = o;
        }
    }
    return best;
}
// Landroid's autopilot in spirit: lead the target, brake inside the braking distance, launch
// first if landed. Gravity is fed forward so the thrust command cancels the local well.
function steer(state, ship, order, target, targetVel, arrive, dt, scooping = false) {
    if (ship.landed)
        launch(state, ship, target);
    if (state.t < ship.launchedAt + LAUNCH_THRUST_TIME) {
        ship.thrust = 1;
        order.exe = "LAUNCHING";
        return;
    }
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    const vmax = Math.min(K.CRAFT_SPEED_LIMIT, Math.sqrt(2 * BRAKE_ACCEL * Math.max(dist - arrive, 0)));
    const way = avoidStar(state, ship, target);
    const wx = way.x - ship.x, wy = way.y - ship.y, wd = Math.hypot(wx, wy);
    const ux = wd > 0 ? wx / wd : 0, uy = wd > 0 ? wy / wd : 0;
    const dvx = ux * vmax + targetVel.x - ship.vx, dvy = uy * vmax + targetVel.y - ship.vy;
    const g = state.t > ship.launchedAt + MECO ? gravityAt(state.sector, state.t, ship) : { x: 0, y: 0 };
    const cx = dvx / K.AUTOPILOT_RESPONSE - g.x, cy = dvy / K.AUTOPILOT_RESPONSE - g.y;
    const mag = Math.hypot(cx, cy);
    ship.heading = mag > 1 ? Math.atan2(cy, cx) : ship.heading;
    ship.thrust = clamp(mag / K.MAIN_ENGINE_ACCEL, 0, 1);
    const relSpeed = Math.hypot(ship.vx - targetVel.x, ship.vy - targetVel.y);
    const braking = (relSpeed * relSpeed) / (2 * BRAKE_ACCEL);
    order.exe = scooping ? "SCOOPING" : dist - arrive > braking ? "CHASING" : "APPROACHING";
}
function moveShip(state, ship, dt) {
    const t = state.t, sector = state.sector;
    if (ship.landed === "hub") {
        ship.vx = ship.vy = 0;
        ship.thrust = 0;
        return;
    }
    if (ship.landed) {
        const p = planetById(state, ship.landed);
        if (!p) {
            ship.landed = null;
            return;
        }
        const before = planetAt(p, t).pos, after = planetAt(p, t + dt);
        ship.x += after.pos.x - before.x;
        ship.y += after.pos.y - before.y;
        ship.vx = after.vel.x;
        ship.vy = after.vel.y;
        ship.thrust = 0;
        return;
    }
    if (t > ship.launchedAt + MECO) {
        const g = gravityAt(sector, t, ship);
        ship.vx += g.x * dt;
        ship.vy += g.y * dt;
    }
    if (ship.thrust > 0) {
        const a = K.MAIN_ENGINE_ACCEL * ship.thrust * dt;
        ship.vx += Math.cos(ship.heading) * a;
        ship.vy += Math.sin(ship.heading) * a;
    }
    if (ship.damping && ship.thrust === 0) {
        const drag = Math.max(0, 1 - K.DAMPING_DRAG * dt);
        ship.vx *= drag;
        ship.vy *= drag;
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > K.CRAFT_SPEED_LIMIT) {
        ship.vx *= K.CRAFT_SPEED_LIMIT / speed;
        ship.vy *= K.CRAFT_SPEED_LIMIT / speed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    collide(state, ship);
}
function collide(state, ship) {
    const { star, planets, hub } = state.sector, t = state.t;
    const ds = Math.hypot(ship.x, ship.y);
    if (ds < star.radius + K.SHIP_RADIUS) {
        const k = (star.radius + K.SHIP_RADIUS) / Math.max(ds, 1);
        ship.x *= k;
        ship.y *= k;
        ship.vx = ship.vy = 0;
    }
    for (const p of planets) {
        const { pos, vel } = planetAt(p, t);
        const dx = ship.x - pos.x, dy = ship.y - pos.y, d = Math.hypot(dx, dy), gap = d - p.radius - K.SHIP_RADIUS;
        if (gap >= 0)
            continue;
        const nx = dx / Math.max(d, 1), ny = dy / Math.max(d, 1);
        ship.x = pos.x + nx * (p.radius + K.SHIP_RADIUS);
        ship.y = pos.y + ny * (p.radius + K.SHIP_RADIUS);
        const relSpeed = Math.hypot(ship.vx - vel.x, ship.vy - vel.y);
        const wantsToLand = ship.order && (ship.order.kind === "go" || ship.order.kind === "build") && ship.order.target === p.id;
        if (wantsToLand || relSpeed < K.LAND_SPEED) {
            ship.landed = p.id;
            ship.vx = vel.x;
            ship.vy = vel.y;
            ship.thrust = 0;
            ship.heading = Math.atan2(ny, nx);
            if (!p.explored) {
                p.explored = true;
                log(state, `${ship.name} discovered ${p.name}`);
            }
            if (ship.pilot)
                log(state, `${ship.name} landed at ${p.name}`);
        }
        else {
            const rvx = ship.vx - vel.x, rvy = ship.vy - vel.y, into = rvx * nx + rvy * ny;
            ship.vx = vel.x + (rvx - 1.3 * into * nx) * 0.5;
            ship.vy = vel.y + (rvy - 1.3 * into * ny) * 0.5;
        }
    }
    const dh = Math.hypot(ship.x - hub.x, ship.y - hub.y);
    if (dh < K.HUB_RADIUS) {
        const k = K.HUB_RADIUS / Math.max(dh, 1);
        ship.x = hub.x + (ship.x - hub.x) * k;
        ship.y = hub.y + (ship.y - hub.y) * k;
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    const wantsToDock = ship.order ? ship.order.kind === "haul" || ship.order.kind === "return" : ship.thrust === 0;
    if (dh < K.DOCK_RADIUS && speed < K.DOCK_SPEED && wantsToDock && t > ship.launchedAt + MECO + LAUNCH_THRUST_TIME) {
        ship.landed = "hub";
        ship.vx = ship.vy = 0;
        if (ship.pilot)
            log(state, `${ship.name} docked at the hub`);
    }
}
// Extractors spill ore at Richness per minute. Chunks are born on the planet's surface and drift
// outward at a constant rate, so their position is a function of time (plan 31, drift).
function spillOre(state, elapsed, bulk) {
    const lines = [];
    for (const p of state.sector.planets) {
        if (!p.extractor)
            continue;
        p.extractor.acc += p.richness * K.ORE_PER_RICHNESS_PER_SECOND * elapsed;
        const n = Math.floor(p.extractor.acc);
        if (n <= 0)
            continue;
        p.extractor.acc -= n;
        let spawned = 0, here = state.ore.filter((o) => o.planet === p.id).length;
        const lifetime = K.ORE_LOSE_RANGE / K.ORE_DRIFT, window = Math.min(elapsed, lifetime);
        for (let k = 0; k < n && here < K.ORE_CHUNK_CAP; k++, here++) {
            const born = bulk ? state.t + elapsed - window + ((k + 0.5) / Math.min(n, K.ORE_CHUNK_CAP)) * window : state.t;
            const angle = ((state.nextId * 2.399) % (2 * Math.PI));
            state.ore.push({ id: `o${state.nextId++}`, planet: p.id, angle, r0: p.radius * 1.5 + K.ORE_SPAWN_GAP, born });
            spawned++;
        }
        if (bulk)
            lines.push(`extractor at ${p.name} spilled ${n} ore, ${spawned} still loose`);
    }
    return lines;
}
function dropLostOre(state) {
    const before = state.ore.length;
    state.ore = state.ore.filter((o) => {
        const p = planetById(state, o.planet);
        if (!p)
            return false;
        const r = o.r0 + K.ORE_DRIFT * (state.t - o.born);
        return r < p.radius + K.ORE_LOSE_RANGE;
    });
    return before - state.ore.length;
}
function scoopNearby(state, ship, bulk) {
    if (ship.landed || ship.cargo >= K.CARGO_CAP)
        return 0;
    let took = 0;
    state.ore = state.ore.filter((o) => {
        if (ship.cargo >= K.CARGO_CAP)
            return true;
        const at = orePos(state, o);
        if (!at)
            return false;
        if (Math.hypot(at.pos.x - ship.x, at.pos.y - ship.y) > K.SCOOP_RADIUS)
            return true;
        ship.cargo++;
        took++;
        return false;
    });
    if (took && bulk)
        log(state, `${ship.name} scooped ${took} ore`);
    return took;
}
// ---- fast-forward ----
export function fastForward(state, elapsed) {
    if (elapsed <= 0)
        return [];
    const lines = [`away ${formatDuration(elapsed)}`];
    for (const s of state.ships)
        if (s.pilot) {
            s.pilot = null;
            s.thrust = 0;
            lines.push(`${s.name} stick released`);
        }
    if (elapsed <= K.FAST_FORWARD_TICK_LIMIT) {
        const before = state.log.length;
        for (let n = Math.round(elapsed / K.DT); n > 0; n--)
            step(state, K.DT);
        lines.push(...state.log.slice(before).map((l) => l.toLowerCase()));
        state.log.splice(before);
    }
    else {
        const t1 = state.t + elapsed;
        lines.push(...spillOre(state, elapsed, true));
        for (const ship of state.ships) {
            if (ship.landed && ship.landed !== "hub") {
                const p = planetById(state, ship.landed);
                if (p) {
                    const a = planetAt(p, state.t).pos, b = planetAt(p, t1).pos;
                    ship.x += b.x - a.x;
                    ship.y += b.y - a.y;
                }
            }
            if (ship.order)
                lines.push(...completeOrder(state, ship, ship.order, elapsed, t1));
        }
        state.t = t1;
        const lost = dropLostOre(state);
        if (lost)
            lines.push(`${lost} ore drifted off`);
    }
    // A gap under ten seconds is a hibernation wake, not an absence: apply it, say nothing.
    if (elapsed < 10)
        return [];
    for (const l of lines)
        log(state, l);
    return lines.map((l) => l.toUpperCase());
}
function completeOrder(state, ship, order, elapsed, t1) {
    const hub = state.sector.hub, planet = planetById(state, order.target);
    const flightTime = (to) => 2 * Math.sqrt(Math.hypot(to.x - ship.x, to.y - ship.y) / BRAKE_ACCEL) * 1.3 + LAUNCH_THRUST_TIME + 5;
    const settle = (at, landed, vel) => { ship.x = at.x; ship.y = at.y; ship.vx = vel.x; ship.vy = vel.y; ship.landed = landed; ship.thrust = 0; ship.order = null; };
    if (order.kind === "go" || order.kind === "build") {
        if (!planet) {
            ship.order = null;
            return [];
        }
        const eta = flightTime(planetAt(planet, state.t).pos);
        if (elapsed < eta)
            return [`${ship.name} still under way to ${planet.name}`];
        const { pos, vel } = planetAt(planet, t1);
        const a = Math.atan2(ship.y - pos.y, ship.x - pos.x);
        settle({ x: pos.x + Math.cos(a) * (planet.radius + K.SHIP_RADIUS), y: pos.y + Math.sin(a) * (planet.radius + K.SHIP_RADIUS) }, planet.id, vel);
        planet.explored = true;
        if (order.kind === "build" && !planet.extractor) {
            planet.extractor = { by: ship.name, builtAt: state.t + eta, acc: 0 };
            const lines = [`${ship.name} built an extractor at ${planet.name}`];
            lines.push(...spillOre(state, Math.max(0, elapsed - eta), true));
            return lines;
        }
        return [`${ship.name} landed at ${planet.name}`];
    }
    if (order.kind === "scoop") {
        if (!planet) {
            ship.order = null;
            return [];
        }
        const chunks = state.ore.filter((o) => o.planet === planet.id);
        const room = K.CARGO_CAP - ship.cargo;
        const take = Math.min(room, chunks.length);
        const eta = flightTime(planetAt(planet, state.t).pos) + take * 10;
        if (elapsed < eta)
            return [`${ship.name} still scooping at ${planet.name}`];
        const taken = new Set(chunks.slice(0, take).map((o) => o.id));
        state.ore = state.ore.filter((o) => !taken.has(o.id));
        ship.cargo += take;
        const { pos, vel } = planetAt(planet, t1);
        settle({ x: pos.x + planet.radius * 1.5 + K.ORE_SPAWN_GAP, y: pos.y }, null, vel);
        return [`${ship.name} scooped ${take} ore at ${planet.name}`];
    }
    const eta = flightTime(hub);
    if (elapsed < eta)
        return [`${ship.name} still under way to the hub`];
    settle({ x: hub.x + K.HUB_RADIUS * 1.6, y: hub.y }, "hub", { x: 0, y: 0 });
    if (order.kind === "haul" && ship.cargo > 0) {
        const n = ship.cargo;
        hub.pile += n;
        ship.cargo = 0;
        return [`${ship.name} unloaded ${n} ore at the hub`];
    }
    return [`${ship.name} docked at the hub`];
}
export function formatDuration(s) {
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function norm(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
