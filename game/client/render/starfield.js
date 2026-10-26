// A starfield behind the system and planet levels: a fixed set of points seeded from the world
// seed in three brightness bins (Landroid's Eigengrau4 at low alpha down to Eigengrau3), drawn
// as THREE.Points at one to two device pixels. Landroid itself has no starfield (its
// VisibleUniverse draws only the world grid on Eigengrau); this is the game's addition. The
// camera is orthographic, so stars at infinity would not move at all; the field is scaled with
// the frame so its density on screen holds at every zoom, and it lags the frame centre by
// PARALLAX of the pan measured in the outermost level's pixels, so a pan slides the stars a
// little and a zoom does not fling them. Hidden at the face level, where the ground fills the view.
import * as THREE from "three";
import { C } from "./palette.js";

const BINS = [{ color: C.EIGENGRAU4, opacity: 0.45, size: 2, share: 0.15 }, { color: C.EIGENGRAU4, opacity: 0.2, size: 1.5, share: 0.35 }, { color: C.EIGENGRAU3, opacity: 1, size: 1, share: 0.5 }];
export const PARALLAX = 0.3;
const SPREAD = 6;

export function makeStarfield(rng, count = 900) {
  const group = new THREE.Group();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  let left = count;
  for (const [i, bin] of BINS.entries()) {
    const n = i === BINS.length - 1 ? left : Math.round(count * bin.share); left -= n;
    const pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { pos[k * 3] = (rng.next() * 2 - 1) * SPREAD; pos[k * 3 + 1] = (rng.next() * 2 - 1) * SPREAD; pos[k * 3 + 2] = -1; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: bin.color, size: bin.size * dpr, sizeAttenuation: false, transparent: bin.opacity < 1, opacity: bin.opacity, depthWrite: false });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = -2;
    group.add(pts);
  }
  return {
    group,
    // Frames the field under the view: centre in game coordinates, halfH the frame half-height,
    // refHalfH the outermost level's, which fixes the parallax in pixels.
    place(centre, halfH, refHalfH) { const k = PARALLAX * (halfH / refHalfH); group.position.set(centre.x * (1 - k), -centre.y * (1 - k), 0); group.scale.setScalar(halfH); },
    show(on) { group.visible = on; },
  };
}
