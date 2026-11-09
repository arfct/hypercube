// Thumbnails for the piece picker, drawn as SVG: one piece (or a small stack of pieces) with the same
// geometry and shades as the world (pieces.js, the page's look), seen by the compass camera at the flat
// lens (camera.js), on an eigengrau tile, to a data URL. Vector, so a tile stays sharp at whatever size
// the row, the grid or a list draws it. The flat lens is near-orthographic (1 degree), so painter's order
// sorts the faces, and an edge is drawn where no nearer face covers it. No WebGL: the rig only supplies
// the camera.
import * as THREE from "three";
import { C, SHADES } from "./palette.js";
import { mergePieces } from "./pieces.js";
import { createRig, COMPASS_ELEVATION, FLAT_FOV } from "./camera.js";

export const THUMB_PX = 44;
const DASH_PX = 3, GAP_PX = 2;
let rig = null;
const v = new THREE.Vector3();
const hex = (r, g, b) => "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join("");
const n2 = (x) => Math.round(x * 100) / 100;

// pieces: the list mergePieces() takes, in cell units. The frame is centred on `centre` with `halfH`
// world units of half-height, seen at 30 degrees from the given azimuth (the current compass view by
// default, so a thumbnail shows the piece as the world will).
export function renderThumb(pieces, { centre = { x: 0.5, y: 0.5, z: 0.45 }, halfH = 1.05, az = 45 } = {}) {
  rig ??= createRig(1);
  rig.set({ centre, az, el: COMPASS_ELEVATION, halfH, fov: FLAT_FOV }, { animate: false });
  const camera = rig.update(performance.now());
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const m = mergePieces(pieces);
  // A point to [x px, y px, depth], depth growing away from the camera. The page's scene is mirrored
  // in y (index.js), so the point is too.
  const P = (a, i) => {
    v.set(a[i], -a[i + 1], a[i + 2]).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    v.applyMatrix4(camera.projectionMatrix);
    return [(v.x + 1) * THUMB_PX / 2, (1 - v.y) * THUMB_PX / 2, depth];
  };
  // pieces.js winds every face counter-clockwise seen from outside; the world draws front faces only
  // (MeshBasicMaterial's FrontSide), so a face whose projected winding differs from an upward face's
  // is a back face and is dropped. The reference is a face with +z normal, which the camera always sees.
  const up = [P([0, 0, 1], 0), P([1, 0, 1], 0), P([0, 1, 1], 0)];
  const frontSign = Math.sign((up[1][0] - up[0][0]) * (up[2][1] - up[0][1]) - (up[2][0] - up[0][0]) * (up[1][1] - up[0][1]));
  const tris = [];
  m.faces.forEach((f, s) => {
    for (let i = 0; i < f.length; i += 9) {
      const a = P(f, i), b = P(f, i + 3), c = P(f, i + 6);
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-6 || Math.sign(area) !== frontSign) continue;
      tris.push({ a, b, c, s, z: (a[2] + b[2] + c[2]) / 3 });
    }
  });
  // The front faces, farthest first; a near face paints over what it hides.
  tris.sort((p, q) => q.z - p.z);
  // A point on an edge is hidden when a front face covers it nearer than it by more than a hundredth of
  // a cell. Rims count as covered, so an edge seen along a face's diagonal is still hidden; the faces the
  // edge itself bounds meet it at its own depth and never hide it.
  const eps = 0.01;
  const hidden = (x, y, z) => {
    for (const { a, b, c } of tris) {
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
      const l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-3 || l2 < -1e-3 || l3 < -1e-3) continue;
      if (l1 * a[2] + l2 * b[2] + l3 * c[2] < z - eps) return true;
    }
    return false;
  };
  const out = [`<rect width="${THUMB_PX}" height="${THUMB_PX}" fill="${C.BG}"/>`];
  for (const t of tris) {
    const pts = [t.a, t.b, t.c].map((p) => `${n2(p[0])},${n2(p[1])}`).join(" "), c = SHADES[t.s];
    out.push(`<polygon points="${pts}" fill="${c}" stroke="${c}" stroke-width=".3" stroke-linejoin="round"/>`);
  }
  // Edges, each split where it passes behind a face, in the colour the world draws it.
  const edges = (pos3, cols, attrs) => {
    const parts = [];
    for (let i = 0; i < pos3.length; i += 6) {
      const a = P(pos3, i), b = P(pos3, i + 3), col = hex(cols[i], cols[i + 1], cols[i + 2]);
      const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
      let run = null, last = null;
      for (let k = 0; k <= n; k++) {
        const u = k / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u;
        const vis = !hidden(x, y, z);
        if (vis) { run ??= [x, y]; last = [x, y]; }
        if ((!vis || k === n) && run) {
          if (last[0] !== run[0] || last[1] !== run[1]) parts.push(`<path d="M${n2(run[0])} ${n2(run[1])}L${n2(last[0])} ${n2(last[1])}" stroke="${col}"/>`);
          run = null;
        }
      }
    }
    if (parts.length) out.push(`<g fill="none" stroke-width=".8" stroke-linecap="round"${attrs}>${parts.join("")}</g>`);
  };
  edges(m.contours, m.contourColors, ` stroke-opacity=".35"`);
  edges(m.lines, m.lineColors, "");
  edges(m.frames, m.frameColors, ` stroke-dasharray="${DASH_PX} ${GAP_PX}"`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${THUMB_PX} ${THUMB_PX}">${out.join("")}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
