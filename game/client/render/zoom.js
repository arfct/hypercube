// The zoom line (plan 65): the zoom is one number, the log of the frame's half-height, about 18
// doublings from the vehicle to the galaxy. A tier is a range on it; what is drawn is a function of
// where the frame is on the line, not of the tier the view record names, so a step between tiers
// has no frame on which something is switched: each kind of object has a band and fades over at
// most half a doubling at the band's edge. Pure: main.js gives the half-heights, this gives opacities.
export const FADE = 0.5; // doublings a fade takes
const MIN_FADE = 0.1;
export const MS_PER_DOUBLING = 60, STEP_MIN_MS = 200, STEP_MAX_MS = 900;

export const zoomOf = (halfH) => Math.log2(halfH);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const smooth = (t) => { const k = clamp01(t); return k * k * (3 - 2 * k); };

// The edge between two neighbouring tiers: the middle of the gap between the inner tier's wide end
// and the outer tier's close end, with a fade that fits inside the gap (so at either tier's own
// framings everything is fully drawn or fully gone), half a doubling at most. Tiers that overlap
// take the middle and the shortest fade.
export function edgeBetween(innerWideH, outerCloseH) {
  const a = zoomOf(innerWideH), b = zoomOf(outerCloseH);
  return { at: (a + b) / 2, fade: Math.max(MIN_FADE, Math.min(FADE, b - a)) };
}
// 0 below an edge, 1 above it, eased over the edge's fade centred on it.
export function above(z, edge) { return edge ? smooth((z - (edge.at - edge.fade / 2)) / edge.fade) : 0; }
export const below = (z, edge) => 1 - above(z, edge);

// The opacity of each kind of thing at zoom z. edges: gs between the system and the galaxy; sp
// between the planet (or, in open space, the ship) and the system, null with no tier under the
// system; ring between the ship's tiers in a planet's space and the planet, null elsewhere.
//   galaxy   the galaxy's sectors, lanes and marks
//   system   everything in the system: the star, the bodies, ships, bases, ore
//   orbits   the planets' orbits, drawn from the system out
//   near     what is drawn from the planet in: the moons' orbits
//   close    the ship tier in a planet's space: the body gives way to its outline ring and the
//            ship's mark to its grid, over the same fade
export function bandsAt(z, edges) {
  const galaxy = above(z, edges.gs), system = 1 - galaxy, wide = edges.sp ? above(z, edges.sp) : 1;
  return { galaxy, system, orbits: system * wide, near: system * (1 - wide), close: edges.ring ? below(z, edges.ring) : 0 };
}

// How long a step between two framings takes: MS_PER_DOUBLING a doubling, between STEP_MIN_MS and STEP_MAX_MS.
export function stepMs(fromHalfH, toHalfH) {
  const d = Math.abs(Math.log2(toHalfH / fromHalfH));
  return Math.round(Math.min(STEP_MAX_MS, Math.max(STEP_MIN_MS, (Number.isFinite(d) ? d : 0) * MS_PER_DOUBLING)));
}

// The ground's opacity for a face blend b (render/faceground.js): it is drawn on the body's face
// from the first of the blend and is whole by GROUND_FULL of it.
export const GROUND_FULL = 0.5;
export const groundOpacity = (b) => smooth(b / GROUND_FULL);

// Fades are drawn at FADE_LEVELS steps of opacity, so faded things share a few materials.
export const FADE_LEVELS = 16;
export const fadeLevel = (a) => Math.max(0, Math.min(FADE_LEVELS, Math.round(a * FADE_LEVELS)));
