// The sector: a star at the origin, planets on circular orbits whose position is a function of
// time, a rim point outside the outermost orbit. Every body is a polyhedron from the seed that spins at its own
// rate, a function of time too. Generated from one seed; nothing here ticks.
import * as K from "./constants.js";
import { hashSeed, makeRng } from "./rng.js";
import { Namer } from "./namer.js";
import { surfaceType } from "./surface.js";
export const STAR_COLORS = { O: "#6666FF", B: "#CCCCFF", A: "#EEEEFF", F: "#FFFFFF", G: "#FFFF66", K: "#FFCC33", M: "#FF8800" };
// The polyhedra a body can be (plan 10): the five Platonic solids, ten Archimedean solids and
// their Catalan duals, with their face counts. The weights make most bodies land under 24 faces.
// A solid whose faces differ in area by more than 4 times is left out (plan 54): the truncated
// cube, cuboctahedron, dodecahedron and icosidodecahedron.
export const SHAPES = [
    { name: "tetrahedron", faces: 4, weight: 6 }, { name: "cube", faces: 6, weight: 10 }, { name: "octahedron", faces: 8, weight: 8 },
    { name: "dodecahedron", faces: 12, weight: 8 }, { name: "rhombic dodecahedron", faces: 12, weight: 6 }, { name: "cuboctahedron", faces: 14, weight: 6 },
    { name: "truncated octahedron", faces: 14, weight: 5 }, { name: "icosahedron", faces: 20, weight: 8 },
    { name: "tetrakis hexahedron", faces: 24, weight: 3 }, { name: "triakis octahedron", faces: 24, weight: 3 }, { name: "deltoidal icositetrahedron", faces: 24, weight: 3 },
    { name: "rhombicuboctahedron", faces: 26, weight: 3 }, { name: "rhombic triacontahedron", faces: 30, weight: 2 },
    { name: "icosidodecahedron", faces: 32, weight: 2 }, { name: "truncated icosahedron", faces: 32, weight: 2 },
    { name: "disdyakis dodecahedron", faces: 48, weight: 1 }, { name: "pentakis dodecahedron", faces: 60, weight: 1 }, { name: "triakis icosahedron", faces: 60, weight: 1 },
    { name: "deltoidal hexecontahedron", faces: 60, weight: 1 }, { name: "rhombicosidodecahedron", faces: 62, weight: 1 },
    { name: "disdyakis triacontahedron", faces: 120, weight: 1 },
];
function pickShape(rng, maxFaces = Infinity) {
    const shapes = SHAPES.filter((s) => s.faces <= maxFaces), total = shapes.reduce((n, s) => n + s.weight, 0);
    let r = rng.next() * total;
    for (const s of shapes) {
        r -= s.weight;
        if (r < 0)
            return s.name;
    }
    return shapes[0].name;
}
// Spin in radians per second of sim time: a turn in two to eight minutes, either way.
function pickSpin(rng) { return ((2 * Math.PI) / (120 + rng.next() * 360)) * (rng.next() < 0.5 ? 1 : -1); }
// Orbit radii in ascending order with every adjacent pair at least ORBIT_MIN_GAP apart: sorted
// uniforms over the range less the gaps, then the gaps added back, so the layout stays random
// where the gaps leave room.
// A planet's name (2026-11-15): its system's initials, a dash and its number from the star, as SO-5 for
// Sagittarius Omega's fifth. A word made of digits is kept whole ("Untitled-1" gives U1); a one-word system keeps
// its first two letters (Leo gives LE-2). Moons add a letter (SO-5a).
export function systemInitials(system) {
    const words = system.split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (words.length === 1 && /^[A-Za-z]/.test(words[0]))
        return words[0].slice(0, 2).toUpperCase();
    return words.map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase())).join("") || "X";
}
export function bodyName(system, n) { return `${systemInitials(system)}-${n}`; }
export function spacedOrbits(rng, count, lo, hi) {
    const span = Math.max(0, hi - lo - K.ORBIT_MIN_GAP * (count - 1));
    const u = Array.from({ length: count }, () => rng.next()).sort((a, b) => a - b);
    return u.map((x, i) => lo + i * K.ORBIT_MIN_GAP + x * span);
}
// The first draws of a sector's seed: its name and star class, which the galaxy map shows before
// anyone has entered it (plan 41). generateSector continues from the same generator.
function sectorHead(seed) {
    const rng = makeRng(hashSeed(seed));
    const namer = new Namer();
    const name = namer.nameSystem(rng, makeRng(hashSeed(`${seed}/name`)));
    const cls = rng.pick(["O", "B", "A", "F", "G", "K", "M"]);
    return { rng, namer, name, cls };
}
export function starOf(seed) { const { name, cls } = sectorHead(seed); return { name, cls }; }
// idPrefix keeps planet ids unique across the sectors of one world: the home sector's are p1..,
// another sector's s<index>p1.. (plan 41).
export function generateSector(seed, idPrefix = "") {
    const { rng, namer, name, cls } = sectorHead(seed);
    const starRadius = rng.range(...K.STAR_RADIUS_RANGE);
    const star = { name, cls, radius: starRadius, mass: (4 / 3) * Math.PI * starRadius ** 3 * K.STELLAR_DENSITY, color: STAR_COLORS[cls], shape: pickShape(rng), spin: pickSpin(rng) };
    const count = rng.int(...K.NUM_PLANETS_RANGE);
    const orbits = spacedOrbits(rng, count, Math.max(K.PLANET_ORBIT_RANGE[0], starRadius * K.INNER_ORBIT_STAR_RADII), K.PLANET_ORBIT_RANGE[1]);
    const planets = [];
    for (let i = 0; i < count; i++) {
        const radius = rng.range(...K.PLANET_RADIUS_RANGE);
        const orbit = orbits[i];
        const period = orbitPeriod(orbit, orbits[0]);
        planets.push({
            id: "", name: "", radius, mass: (4 / 3) * Math.PI * radius ** 3 * K.PLANETARY_DENSITY, orbit, period,
            speed: (2 * Math.PI * orbit) / period, phase: rng.next(),
            richness: rng.int(1, 15), type: namer.describePlanet(rng), atmo: namer.describeAtmo(rng),
            fauna: namer.describeLife(rng), flora: namer.describeLife(rng), ring: rng.next() < 0.3, shape: pickShape(rng), spin: pickSpin(rng),
            explored: false,
        });
    }
    planets.sort((a, b) => a.orbit - b.orbit);
    planets.forEach((p, i) => { p.id = `${idPrefix}p${i + 1}`; p.name = bodyName(name, i + 1); });
    const outer = planets[planets.length - 1].orbit * 1.12 + K.RIM_GAP;
    const rim = { x: -outer, y: outer * 0.12 };
    return { seed, name, star, planets, moons: generateMoons(seed, planets), rim };
}
// Moons (plan 18) come from their own generator per planet, seeded by the sector's seed and the
// planet's id, so the planets' draws are untouched and a world made before moons gets the same ones.
// The outermost planet and the home planet each have at least one moon (plan 36).
export function generateMoons(seed, planets) {
    return planets.flatMap((p, i) => moonsOf(seed, p, i === planets.length - 1 || !!p.home));
}
export function moonCount(radius, u) {
    if (radius < 600)
        return u < 0.7 ? 0 : 1;
    if (radius < 1300)
        return u < 0.4 ? 0 : u < 0.8 ? 1 : 2;
    return u < 0.5 ? 1 : 2;
}
function moonsOf(seed, p, atLeastOne) {
    const rng = makeRng(hashSeed(`${seed}:${p.id}:moons`));
    const n = Math.max(atLeastOne ? 1 : 0, moonCount(p.radius, rng.next())), bands = K.MOON_ORBIT_BANDS[n];
    const [inner, outer] = [bands[0]?.[0] ?? 0, bands[n - 1]?.[1] ?? 1], [day0, day1] = K.MOON_PERIOD_RANGE;
    return bands.map(([lo, hi], i) => {
        const radii = rng.range(lo, hi), orbit = p.radius * radii, radius = Math.max(K.MOON_MIN_RADIUS, p.radius * rng.range(...K.MOON_RADIUS_RANGE));
        const period = (day0 + ((radii - inner) / (outer - inner)) * (day1 - day0)) * rng.range(0.9, 1.1);
        // A terran planet's first moon is a terran moon (plan 36: Tungsten ore within reach of a terran home).
        const ground = (i === 0 && surfaceType(p) === "terran") || rng.next() < 0.5 ? "moon terran" : "moon exotic";
        return {
            id: `${p.id}m${i + 1}`, name: `${p.name}${String.fromCharCode(97 + i)}`, radius, mass: (4 / 3) * Math.PI * radius ** 3 * K.PLANETARY_DENSITY,
            orbit, period, speed: (2 * Math.PI * orbit) / period, phase: rng.next(), richness: rng.int(1, 15),
            type: ground === "moon terran" ? "terran moon" : "exotic moon", atmo: "none", fauna: "none", flora: "none", ring: false,
            shape: pickShape(rng, 20), spin: Math.abs(pickSpin(rng)) * Math.sign(p.spin || 1), explored: false,
            parent: p.id, host: { orbit: p.orbit, speed: p.speed, phase: p.phase }, ground,
        };
    });
}
// Copies each moon's planet's orbit into it, after anything that re-times the planets.
export function hostMoons(sector) {
    for (const m of sector.moons) {
        const p = sector.planets.find((q) => q.id === m.parent);
        if (p)
            m.host = { orbit: p.orbit, speed: p.speed, phase: p.phase };
    }
}
export function orbitPeriod(orbit, innermost) { return K.INNER_ORBIT_PERIOD * (orbit / innermost) ** 1.5; }
// Sets each planet's period and speed from its orbit (the list sorted innermost first).
export function timeOrbits(planets) {
    for (const p of planets) {
        p.period = orbitPeriod(p.orbit, planets[0].orbit);
        p.speed = (2 * Math.PI * p.orbit) / p.period;
    }
}
// A circular orbit at Landroid's speed (decision 15): the angle is the phase plus the arc run
// at the orbital speed over the radius, so the position is a function of time.
// A moon's is its circle round its planet added to its planet's round the star.
export function planetAt(p, t) {
    const own = circleAt(p, t);
    if (!p.host)
        return own;
    const h = circleAt(p.host, t);
    return { pos: { x: h.pos.x + own.pos.x, y: h.pos.y + own.pos.y }, vel: { x: h.vel.x + own.vel.x, y: h.vel.y + own.vel.y } };
}
function circleAt(c, t) {
    const R = c.orbit, a = c.phase * 2 * Math.PI + (c.speed / R) * t;
    return { pos: { x: R * Math.cos(a), y: R * Math.sin(a) }, vel: { x: -c.speed * Math.sin(a), y: c.speed * Math.cos(a) } };
}
// A body's turn about its own axis at time t, in radians: every body, star, planet or moon,
// turns once a minute of sim time, the sign from the seed; the per-body magnitude is not used.
export function spinAt(body, t) { return (body.phase ?? 0) * 2 * Math.PI + Math.sign(body.spin || 1) * K.SPIN_RATE * t; }
export function gravityAt(sector, t, at) {
    const g = { x: 0, y: 0 };
    const pull = (pos, mass, radius) => {
        const dx = pos.x - at.x, dy = pos.y - at.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        if (d < radius || d === 0)
            return;
        const a = (K.GRAVITATION * K.SPACECRAFT_MASS * mass) / d2;
        g.x += (dx / d) * a;
        g.y += (dy / d) * a;
    };
    pull({ x: 0, y: 0 }, sector.star.mass, sector.star.radius);
    for (const p of sector.planets)
        pull(planetAt(p, t).pos, p.mass, p.radius);
    return g;
}
