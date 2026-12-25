import { TRAY_ORDER } from "../pulse.js";

// Simple models for the functional blocks (plan 47): each block is drawn as a few boxes inside its
// one cell, in the piece's colour and the page's line style, so a Furnace reads as a furnace without
// a symbol. Armor keeps its shape (cube, slope, corner, inner); a flat
// block (Pad, Solar panel, Extractor) stands on the cell's floor. Boxes are in cell units: x, y, z
// the corner, w, d, h the size. Shared by the world, the ghost and the picker's thumbnails.

const box = (x, y, z, w, d, h) => ({ kind: "box", dir: "", profile: "straight", x, y, z, w, d, h });
// A sphere of radius r centred at (cx, cy, cz) in eight convex corner pieces (a convex corner is a
// sphere octant, pieces.js). The upper four stand on the equator; the lower four are the same
// pieces mirrored in z and x, a double mirror that keeps the faces' winding so none is culled.
const corner = (dir, x, y, z, w, d, h) => ({ kind: "corner", dir, profile: "convex", x, y, z, w, d, h });
function sphere(cx, cy, cz, r) {
  return [
    corner("SE", cx, cy, cz, r, r, r), corner("SW", cx - r, cy, cz, r, r, r), corner("NE", cx, cy - r, cz, r, r, r), corner("NW", cx - r, cy - r, cz, r, r, r),
    corner("SE", cx, cy, cz, -r, r, -r), corner("SW", cx + r, cy, cz, -r, r, -r), corner("NE", cx, cy - r, cz, -r, r, -r), corner("NW", cx + r, cy - r, cz, -r, r, -r),
  ];
}
const SCREEN = "#6FE3E0";
// A cylinder of radius r round an axis through (a, b) at height cz, from t0 for len along x ("x") or
// y ("y"): four quarter-cylinders, each a convex slope; the lower two are mirrored in z and across the
// axis, a double mirror that keeps the faces' winding (as the sphere's lower corners do).
const slope = (dir, x, y, z, w, d, h) => ({ kind: "slope", dir, profile: "convex", x, y, z, w, d, h });
function cylinder(axis, t0, len, b, cz, r) {
  if (axis === "x") return [slope("S", t0, b, cz, len, r, r), slope("N", t0, b - r, cz, len, r, r), slope("S", t0, b, cz, len, -r, -r), slope("N", t0, b + r, cz, len, -r, -r)];
  return [slope("E", b, t0, cz, r, len, r), slope("W", b - r, t0, cz, r, len, r), slope("E", b, t0, cz, -r, len, -r), slope("W", b + r, t0, cz, -r, len, -r)];
}
// A Wheel (plan 47): an open tyre on its side, its axle across the ship (nose along +x), standing on the floor.
const WHEEL = [{ kind: "tube", dir: "y", profile: "0.6", x: 0.08, y: 0.3, z: 0, w: 0.84, d: 0.4, h: 0.84 }];
// Thrusters (issue #187): each kind its own silhouette and marking, laid along its thrust axis. The
// axis follows the piece's facing (E/W along x, N/S along y) and the nozzle opens opposite its low
// side, so one placed as picked (low side E, the nose's way) fires aft.
// Local coordinates: u along the axis (0 the intake, 1 the nozzle's exit), v across it, z up.
const PEACH = "#FFC79A", PINK = "#FFB7D5";
const axisOf = (dir) => (/[NS]/.test(dir) && !/[EW]/.test(dir) ? "y" : "x");
const signOf = (dir) => (/[ES]/.test(dir) ? -1 : 1);
function frameOf(dir) {
  const axis = axisOf(dir), sign = signOf(dir);
  const u = (u0, lu) => (sign > 0 ? u0 : 1 - u0 - lu);
  return {
    box: (u0, v0, z0, lu, lv, lz, color) => ({ ...(axis === "x" ? box(u(u0, lu), v0, z0, lu, lv, lz) : box(v0, u(u0, lu), z0, lv, lu, lz)), ...(color ? { color } : {}) }),
    cyl: (u0, lu, v, cz, r, color) => cylinder(axis, u(u0, lu), lu, v, cz, r).map((p) => (color ? { ...p, color } : p)),
    // An open nozzle: a round tube along the axis, inner size over outer `inner`.
    bell: (u0, lu, v, cz, r, inner, color) => { const p = { kind: "tube", dir: axis, profile: String(inner), z: cz - r, h: 2 * r, ...(color ? { color } : {}) }; return axis === "x" ? { ...p, x: u(u0, lu), y: v - r, w: lu, d: 2 * r } : { ...p, x: v - r, y: u(u0, lu), w: 2 * r, d: lu }; },
    grid: (u0, lu, v0, lv, z0, lz, inner, color) => { const p = { kind: "tube", dir: axis + "4", profile: String(inner), z: z0, h: lz, ...(color ? { color } : {}) }; return axis === "x" ? { ...p, x: u(u0, lu), y: v0, w: lu, d: lv } : { ...p, x: v0, y: u(u0, lu), w: lv, d: lu }; },
    // The exit's centre in the cell, for the exhaust's scaling.
    exit: (v, cz) => (axis === "x" ? { x: sign > 0 ? 1 : 0, y: v, z: cz } : { x: v, y: sign > 0 ? 1 : 0, z: cz }),
  };
}
const ORBITAL_NOZZLES = [[0.28, 0.27], [0.72, 0.27], [0.28, 0.69], [0.72, 0.69]];
// Hover (the Flight engines): a lift fan, an open round duct on a plinth with a screen-coloured hub,
// blowing down whatever its facing; the Mk2 has a peach rim. Launch: one big stepped bell behind a
// body with a peach fuel band. Orbital (Launch thrusters Mk2): a mount plate and four small nozzles
// with pink bands. Ion: a housing with a screen-coloured collar and a square emitter crossed by a
// screen-coloured grid.
function hover(mk2) {
  return [box(0.04, 0.04, 0, 0.92, 0.92, 0.16), { kind: "tube", dir: "z", profile: "0.78", x: 0.08, y: 0.08, z: 0.16, w: 0.84, d: 0.84, h: 0.5 },
    { ...box(0.46, 0.14, 0.16, 0.08, 0.72, 0.36), color: SCREEN }, { ...box(0.14, 0.46, 0.16, 0.72, 0.08, 0.36), color: SCREEN }, { ...box(0.38, 0.38, 0.16, 0.24, 0.24, 0.44), color: SCREEN },
    ...(mk2 ? [{ kind: "tube", dir: "z", profile: "0.86", x: 0.02, y: 0.02, z: 0.66, w: 0.96, d: 0.96, h: 0.08, color: PEACH }] : [])];
}
function launch(dir) {
  const f = frameOf(dir), cz = 0.47;
  return [...f.cyl(0.02, 0.4, 0.5, cz, 0.26), ...f.cyl(0.28, 0.1, 0.5, cz, 0.3, PEACH), ...f.cyl(0.42, 0.18, 0.5, cz, 0.3), ...f.cyl(0.6, 0.18, 0.5, cz, 0.38), f.bell(0.78, 0.2, 0.5, cz, 0.46, 0.8), ...f.cyl(0.74, 0.04, 0.5, cz, 0.2, SCREEN)];
}
function orbital(dir) {
  const f = frameOf(dir);
  return [f.box(0.02, 0.04, 0.04, 0.28, 0.92, 0.88), ...ORBITAL_NOZZLES.flatMap(([v, cz]) => [...f.cyl(0.3, 0.46, v, cz, 0.15), ...f.cyl(0.48, 0.06, v, cz, 0.18, PINK), f.bell(0.76, 0.22, v, cz, 0.2, 0.7)])];
}
function ion(dir) {
  const f = frameOf(dir), bars = [0.27, 0.5, 0.73];
  return [f.box(0.02, 0.06, 0.04, 0.5, 0.88, 0.84), f.box(0.22, 0.03, 0.02, 0.08, 0.94, 0.9, SCREEN), f.grid(0.52, 0.44, 0.04, 0.92, 0.0, 0.92, 0.84),
    ...bars.map((v) => f.box(0.9, v - 0.02, 0.08, 0.04, 0.04, 0.76, SCREEN)), ...bars.map((t) => f.box(0.9, 0.08, 0.92 * t - 0.02, 0.04, 0.84, 0.04, SCREEN))];
}
const THRUSTER_MODELS = { thruster: () => hover(false), flightThruster: () => hover(true), launchThruster: launch, thrusterMk3: orbital, ion };
const THRUSTERS = new Set(Object.keys(THRUSTER_MODELS));
export const isThruster = (block) => THRUSTERS.has(block);
// A thruster's exhaust while its ship thrusts: line-only parts in its colour past the nozzle (a hover
// fan's a ring lit in its duct and a wash under it), and the point it scales about to flicker. In the piece's cell like blockParts.
const EXHAUST_COLOUR = { thruster: SCREEN, flightThruster: SCREEN, launchThruster: PEACH, thrusterMk3: PINK, ion: "#B7B7FF" };
export function exhaustOf(block, base) {
  if (!THRUSTERS.has(block)) return null;
  const dir = base.dir || "", f = frameOf(dir);
  let parts, at;
  if (block === "thruster" || block === "flightThruster") { parts = [{ kind: "tube", dir: "z", profile: "0.7", x: 0.16, y: 0.16, z: 0.56, w: 0.68, d: 0.68, h: 0.08 }, box(0.2, 0.2, -0.3, 0.6, 0.6, 0.3), box(0.32, 0.32, -0.55, 0.36, 0.36, 0.25)]; at = { x: 0.5, y: 0.5, z: 0.16 }; }
  else if (block === "launchThruster") { parts = [...f.cyl(1, 0.22, 0.5, 0.47, 0.36), ...f.cyl(1.22, 0.22, 0.5, 0.47, 0.25), ...f.cyl(1.44, 0.2, 0.5, 0.47, 0.12)]; at = f.exit(0.5, 0.47); }
  else if (block === "thrusterMk3") { parts = ORBITAL_NOZZLES.flatMap(([v, cz]) => [...f.cyl(1, 0.3, v, cz, 0.13), ...f.cyl(1.3, 0.22, v, cz, 0.06)]); at = f.exit(0.5, 0.48); }
  else { parts = [f.box(1, 0.14, 0.14, 0.5, 0.72, 0.64), f.box(1.5, 0.3, 0.3, 0.4, 0.4, 0.32)]; at = f.exit(0.5, 0.46); }
  const place = (p) => ({ ...p, x: base.x + p.x * base.w, y: base.y + p.y * base.d, z: base.z + p.z * base.h, w: p.w * base.w, d: p.d * base.d, h: p.h * base.h, color: EXHAUST_COLOUR[block], frame: false });
  return { parts: parts.map(place), colour: EXHAUST_COLOUR[block], px: base.x + at.x * base.w, py: base.y + at.y * base.d, pz: base.z + at.z * base.h };
}

// An open bin: a hollow square tube, its walls 8 % of its width (the Cargo bin's).
const bin = (x, y, z, w, d, h) => ({ kind: "tube", dir: "z4", profile: "0.84", x, y, z, w, d, h });
const STORAGE_BINS = [[0.05, 0.05], [0.53, 0.05], [0.05, 0.53], [0.53, 0.53]];

// What a bin holds (plan 62): a tray of item cubes inside each of the block's bins, as boxes in the cell. trays
// come from pulse.js's dealContents ({ fill, cubes: [item] } per bin); colourOf maps an item to its line colour.
// The tray's floor rises with the fill, so a full bin's cubes stand flush with its rim.
const TRAYS = {
  // floor, rim, the inner square's corner and side, per bin; the grid's side (3 x 3 or 2 x 2).
  cargo: { side: 3, bins: [{ x: 0.08, y: 0.08, w: 0.84, floor: 1 / 3, rim: 1 }] },
  storage: { side: 2, bins: STORAGE_BINS.map(([x, y]) => ({ x: x + 0.42 * 0.08, y: y + 0.42 * 0.08, w: 0.42 * 0.84, floor: 0.15, rim: 0.95 })) },
};
export function contentParts(block, base, trays, colourOf) {
  const t = TRAYS[block]; if (!t || !trays) return [];
  const out = [];
  trays.forEach((tray, b) => {
    const g = t.bins[b]; if (!g || !tray.cubes.length) return;
    const pitch = g.w / t.side, c = pitch * 0.8, z = g.floor + (g.rim - g.floor - c) * tray.fill;
    const order = TRAY_ORDER[t.side * t.side];
    tray.cubes.forEach((item, n) => {
      const i = order ? order[n] : n, cx = g.x + (i % t.side) * pitch + (pitch - c) / 2, cy = g.y + Math.floor(i / t.side) * pitch + (pitch - c) / 2;
      out.push({ kind: "box", dir: "", profile: "straight", x: base.x + cx * base.w, y: base.y + cy * base.d, z: base.z + z * base.h, w: c * base.w, d: c * base.d, h: c * base.h, color: colourOf(item), frame: false });
    });
  });
  return out;
}

// A frame the pool cannot pay for (plan 71, Decision 6) keeps its dashes and is drawn dim: the frame's chartreuse
// three fifths of the way to the ground's eigengrau. The symbol of what it lacks is a mark over it (render/marks.js).
export const UNPAID_FRAME = "#5C7311";
export const unpaidParts = (parts) => parts.map((m) => ({ ...m, color: UNPAID_FRAME }));
// A running machine's batch line (plan 71, Proposed 6): a band round the block's cell, a hair outside it so it shows
// on every side the camera sees, at the height of the batch's share done. base is the piece's cell model.
const BAND_OUT = 0.02, BAND_GAP = 0.03;
export function batchLine(base, share) {
  const k = Math.max(0, Math.min(1, share));
  // Two outlines a hair apart read as one line of some weight (a line is a pixel wide whatever the zoom).
  return [0, BAND_GAP].map((up) => ({ kind: "band", dir: "", profile: "straight", x: base.x - BAND_OUT * base.w, y: base.y - BAND_OUT * base.d, z: base.z + Math.min(1, k + up) * base.h, w: base.w * (1 + 2 * BAND_OUT), d: base.d * (1 + 2 * BAND_OUT), h: base.h, color: base.color, frame: false }));
}

// The parts of each block, as boxes in a unit cell.
const PARTS = {
    // A quarter cylinder: flat floor and back, the windshield one arc from the top at the back down to the nose (+x).
  cockpit: [slope("E", 0, 0, 0, 1, 1, 1)],
  // A console: a desk and a raised screen at its back.
  // The base Core (plan 50): a sphere between two plates, a screen on the top plate.
  computer: [box(0.04, 0.04, 0, 0.92, 0.92, 0.12), ...sphere(0.5, 0.5, 0.5, 0.36), box(0.04, 0.04, 0.86, 0.92, 0.92, 0.08), { ...box(0.24, 0.3, 0.94, 0.52, 0.4, 0.04), color: SCREEN }],
  // The higher Cores (plan 50): the Mk.1 model with one screen bar a tier on the top plate.
  computer2: [box(0.04, 0.04, 0, 0.92, 0.92, 0.12), ...sphere(0.5, 0.5, 0.5, 0.36), box(0.04, 0.04, 0.86, 0.92, 0.92, 0.08), { ...box(0.2, 0.3, 0.94, 0.26, 0.4, 0.04), color: SCREEN }, { ...box(0.54, 0.3, 0.94, 0.26, 0.4, 0.04), color: SCREEN }],
  computer3: [box(0.04, 0.04, 0, 0.92, 0.92, 0.12), ...sphere(0.5, 0.5, 0.5, 0.36), box(0.04, 0.04, 0.86, 0.92, 0.92, 0.08), ...[0.14, 0.4, 0.66].map((x) => ({ ...box(x, 0.3, 0.94, 0.2, 0.4, 0.04), color: SCREEN }))],
  computer4: [box(0.04, 0.04, 0, 0.92, 0.92, 0.12), ...sphere(0.5, 0.5, 0.5, 0.36), box(0.04, 0.04, 0.86, 0.92, 0.92, 0.08), ...[0.12, 0.32, 0.52, 0.72].map((x) => ({ ...box(x, 0.3, 0.94, 0.16, 0.4, 0.04), color: SCREEN }))],
  computer5: [box(0.04, 0.04, 0, 0.92, 0.92, 0.12), ...sphere(0.5, 0.5, 0.5, 0.36), box(0.04, 0.04, 0.86, 0.92, 0.92, 0.08), ...[0.1, 0.27, 0.44, 0.61, 0.78].map((x) => ({ ...box(x, 0.3, 0.94, 0.12, 0.4, 0.04), color: SCREEN }))],
  // The Folding Core: a core between two plates, a screen-coloured band round its middle.
  warpDrive: [box(0.1, 0.1, 0, 0.8, 0.8, 0.14), box(0.3, 0.3, 0.14, 0.4, 0.4, 0.72), { ...box(0.18, 0.18, 0.44, 0.64, 0.64, 0.12), color: SCREEN }, box(0.1, 0.1, 0.86, 0.8, 0.8, 0.14)],
  // A bin: a solid base a third of the height, an open square (one hollow square tube) above it.
  cargo: [box(0, 0, 0, 1, 1, 1 / 3), { kind: "tube", dir: "z4", profile: "0.84", x: 0, y: 0, z: 1 / 3, w: 1, d: 1, h: 2 / 3 }],
  // Four open bins on a plinth (plan 62: open, so what they hold shows).
  storage: [box(0, 0, 0, 1, 1, 0.15), ...STORAGE_BINS.map(([x, y]) => bin(x, y, 0.15, 0.42, 0.42, 0.8))],
  // A panel on a post.
  solar: [box(0.42, 0.42, 0, 0.16, 0.16, 0.3), box(0, 0, 0.3, 1, 1, 0.06)],
  // A squat body and a chimney.
  furnace: [box(0, 0, 0, 1, 1, 0.6), box(0.62, 0.62, 0.6, 0.26, 0.26, 0.4)],
  // A cell with two terminals.
  battery: [box(0.1, 0.1, 0, 0.8, 0.8, 0.7), box(0.22, 0.4, 0.7, 0.16, 0.2, 0.15), box(0.62, 0.4, 0.7, 0.16, 0.2, 0.15)],
  largeBattery: [box(0, 0, 0, 1, 1, 0.75), box(0.12, 0.4, 0.75, 0.16, 0.2, 0.15), box(0.42, 0.4, 0.75, 0.16, 0.2, 0.15), box(0.72, 0.4, 0.75, 0.16, 0.2, 0.15)],
  // A base with a drum on top.
  generator: [box(0, 0, 0, 1, 1, 0.45), box(0.2, 0.2, 0.45, 0.6, 0.6, 0.45)],
  // The Alembic (plan 36): a bench, a still's round pot and its head, and a receiving flask.
  alembic: [box(0, 0, 0, 1, 1, 0.3), ...sphere(0.34, 0.5, 0.52, 0.2), box(0.27, 0.43, 0.72, 0.14, 0.14, 0.16), box(0.41, 0.46, 0.8, 0.36, 0.08, 0.06), box(0.68, 0.38, 0.3, 0.22, 0.24, 0.32)],
  // The Fabricator (plan 36): a heavy bed, a gantry over it and a screen-coloured head.
  fabricator: [box(0, 0, 0, 1, 1, 0.35), box(0.06, 0.06, 0.35, 0.12, 0.88, 0.55), box(0.82, 0.06, 0.35, 0.12, 0.88, 0.55), box(0.06, 0.4, 0.9, 0.88, 0.2, 0.1), { ...box(0.38, 0.38, 0.62, 0.24, 0.24, 0.28), color: SCREEN }],
  // A housing with a bit.
  drill: [box(0, 0, 0.3, 1, 1, 0.5), box(0.35, 0.35, 0, 0.3, 0.3, 0.3)],
  // A tank and two columns.
  refinery: [box(0, 0, 0, 1, 1, 0.55), box(0.12, 0.12, 0.55, 0.28, 0.28, 0.45), box(0.6, 0.6, 0.55, 0.28, 0.28, 0.3)],
  // A stepped core.
  reactor: [box(0, 0, 0, 1, 1, 0.3), box(0.15, 0.15, 0.3, 0.7, 0.7, 0.4), box(0.3, 0.3, 0.7, 0.4, 0.4, 0.3)],
  // A Heat Shield (plan 40): a plinth under three stepped plates, like a heat sink's fins.
  heatShield: [box(0, 0, 0, 1, 1, 0.25), box(0.08, 0.08, 0.25, 0.84, 0.84, 0.2), box(0.16, 0.16, 0.45, 0.68, 0.68, 0.2), box(0.24, 0.24, 0.65, 0.52, 0.52, 0.2)],
  // The Material sensor (2026-11-15): a radar. A plinth and a mast under a dish standing on its rim: an open ring
  // facing -x with a disc closing its back, and a feed on a stalk out of its centre, its horn screen-coloured.
  sensor: [box(0.2, 0.2, 0, 0.6, 0.6, 0.1), box(0.44, 0.44, 0.1, 0.12, 0.12, 0.16),
    { kind: "tube", dir: "x", profile: "0.72", x: 0.4, y: 0.09, z: 0.18, w: 0.14, d: 0.82, h: 0.82 },
    ...cylinder("x", 0.5, 0.05, 0.5, 0.59, 0.31),
    box(0.12, 0.47, 0.56, 0.3, 0.06, 0.06), { ...box(0.04, 0.43, 0.52, 0.1, 0.14, 0.14), color: SCREEN }],
  // A pad with a rig over the planet's ground.
  // The Condenser: a plate with a squat tank and a stack above it.
  condenser: [box(0, 0, 0, 1, 1, 0.06), box(0.2, 0.2, 0.06, 0.6, 0.6, 0.34), box(0.42, 0.42, 0.4, 0.16, 0.16, 0.4)],
  extractor: [box(0, 0, 0, 1, 1, 0.06), box(0.38, 0.38, 0.06, 0.24, 0.24, 0.7), box(0.25, 0.25, 0.76, 0.5, 0.5, 0.08)],
};

// The models for one piece: `base` is the piece's model as the station renderer takes it (kind,
// dir, profile, x, y, z, w, d, h, color, frame). Armor, Heavy armor and the Pad are the base itself;
// every other block is its parts placed in the base's cell.
export function blockParts(block, base) {
  const parts = block === "wheels" ? WHEEL : THRUSTERS.has(block) ? THRUSTER_MODELS[block](base.dir || "") : PARTS[block];
  if (!parts) return [base];
  return parts.map((p) => ({ ...p, x: base.x + p.x * base.w, y: base.y + p.y * base.d, z: base.z + p.z * base.h, w: p.w * base.w, d: p.d * base.d, h: p.h * base.h, color: p.color ?? base.color, frame: base.frame }));
}
