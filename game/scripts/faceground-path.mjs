// The surface as a face of the body (plans 16 and 20, client/render/faceground.js): for every solid
// a body can be, the ground outline is the top face's polygon, the sim's square map fits inside
// it, the solid in its face pose has that face exactly on the outline just under the ground and
// every other vertex below it, and the blend runs continuously from the standing pose to the face.
import * as THREE from "three";
import { polyData } from "../client/render/polyhedra.js";
import { faceFit, groundPolygon, facePose, blendPose, faceBlend } from "../client/render/faceground.js";
import { SHAPES } from "../client/sim/index.js";

let bad = 0;
const fail = (msg) => { bad++; console.log("BAD", msg); };
const inside = (poly, [x, y], tol = 1e-6) => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= -tol; });
const cx = 10, cy = -4, half = 3, depth = 0.01;
for (const { name } of SHAPES) {
  const fit = faceFit(name), poly = groundPolygon(name, cx, cy, half);
  for (const c of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) if (!inside(poly, [cx + c[0] * half, cy + c[1] * half])) fail(`${name}: square corner outside the face`);
  const pose = facePose(name, cx, cy, half, depth), d = polyData(name);
  const tf = (p) => new THREE.Vector3(...p).applyQuaternion(pose.q).multiplyScalar(pose.r).add(new THREE.Vector3(pose.x, pose.y, pose.z));
  const verts = d.faces.flatMap((f) => f.loop.map(tf));
  const top = Math.max(...verts.map((v) => v.z));
  if (Math.abs(top + depth) > 1e-6 * pose.r) fail(`${name}: highest vertex at ${top}, not ${-depth}`);
  // The face's corners on the plane are the outline's corners.
  const onPlane = verts.filter((v) => Math.abs(v.z + depth) < 1e-6 * pose.r);
  for (const [x, y] of poly) if (!onPlane.some((v) => Math.hypot(v.x - x, v.y - y) < 1e-6 * pose.r)) fail(`${name}: outline corner ${x.toFixed(3)},${y.toFixed(3)} not on the solid`);
  // The blend is continuous: small steps in b move the centre and the size by small amounts.
  const stand = { x: cx, y: cy, r: half / 1.2, a: 0.7 };
  let prev = blendPose(stand, pose, 0), jump = 0;
  for (let i = 1; i <= 100; i++) { const p = blendPose(stand, pose, i / 100); jump = Math.max(jump, Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) / pose.r, Math.abs(Math.log(p.r / prev.r))); prev = p; }
  const end = blendPose(stand, pose, 1);
  if (Math.abs(end.r - pose.r) > 1e-9 || Math.abs(end.z - pose.z) > 1e-9 || end.q.angleTo(pose.q) > 1e-6) fail(`${name}: blend end is not the face pose`);
  if (jump > 0.1) fail(`${name}: blend jumps ${jump.toFixed(3)} per 1%`);
  console.log(`ok  ${name.padEnd(28)} sides=${fit.sides} scale=${fit.s.toFixed(3)} r/half`);
}
if (faceBlend(5, 1.5, 3) !== 0 || faceBlend(1, 1.5, 3) !== 1 || !(faceBlend(2.1, 1.5, 3) > 0 && faceBlend(2.1, 1.5, 3) < 1)) fail("faceBlend ends");
if (bad) { console.log(`${bad} failures`); process.exit(1); }
console.log(`faceground: ${SHAPES.length} solids fit their surface`);
