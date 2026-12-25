// The surface as a face of the body (plans 16 and 20, client/render/faceground.js): for every solid
// a body can be, the ground outline is the top face's polygon, the sim's square map fits inside
// it, the solid in its face pose has that face exactly on the outline just under the ground and
// every other vertex below it, and the blend runs continuously from the standing pose to the face.
import * as THREE from "three";
import { polyData } from "../client/render/polyhedra.js";
import { faceFit, groundPolygon, facePose, facePoseOf, neighbourFaces, blendPose, faceBlend } from "../client/render/faceground.js";
import { faceViewAlpha, nextStageFace, visibleCentre, FACE_VIEW_FULL, FACE_VIEW_NONE } from "../client/render/faceview.js";
import { SHAPES, facesOf, createWorld, surfaceLayout, homeFace, faceNumeral, CELL_UNITS } from "../client/sim/index.js";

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
// The face view (plan 71): the faces across each edge of a face, placed by the body's face pose.
for (const { name } of SHAPES) {
  const faces = facesOf(name), R = 40, depth = 0.05;
  faces.forEach((F, i) => {
    const pose = facePoseOf(F, cx, cy, R, depth), near = neighbourFaces(faces, i, pose), want = new Set(F.across.filter((n) => n != null && n !== i));
    if (near.length !== want.size || near.some((n) => !want.has(n.face))) fail(`${name} face ${i}: ${near.length} neighbours, not ${want.size}`);
    for (const n of near) {
      // (The table's corners are rounded: a kite's edge sits within a hundred-thousandth of a radius of its plane.)
      if (Math.abs(n.mid[2] + depth) > 1e-5 * R || Math.abs(n.own[2] + depth) > 1e-5 * R) fail(`${name} face ${i}: the edge to face ${n.face} is not on the ground (${(n.mid[2] + depth) / R}, ${(n.own[2] + depth) / R})`);
      if (!(n.centre[2] < -depth - 1e-5 * R)) fail(`${name} face ${i}: face ${n.face} does not fall away under the ground`);
      // The neighbour's own loop passes through both ends of the shared edge.
      for (const e of [n.a, n.b]) if (!n.loop.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) < 1e-5 * R)) fail(`${name} face ${i}: face ${n.face} does not share the edge's corner`);
    }
  });
}
if (faceViewAlpha(0) !== 1 || faceViewAlpha(FACE_VIEW_FULL) !== 1 || faceViewAlpha(FACE_VIEW_NONE) !== 0 || faceViewAlpha(0.5) !== 0 || !(faceViewAlpha(0.1) > 0 && faceViewAlpha(0.1) < 1)) fail("faceViewAlpha ends");
if ([0, 3, 8, 13, 39, 48, 89, 119].map(faceNumeral).join() !== "I,IV,IX,XIV,XL,XLIX,XC,CXX") fail("a face's name is its Roman numeral, the first face I");
{
  // A numeral's place: the centre of the part of the face inside the box, either way round, or none.
  const box = { l: 0, r: 100, t: 0, b: 100 }, sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], is = (c, x, y) => !!c && Math.hypot(c[0] - x, c[1] - y) < 1e-6;
  if (!is(visibleCentre(sq(20, 30, 40), box, 10), 40, 50) || !is(visibleCentre(sq(20, 30, 40).reverse(), box, 10), 40, 50)) fail("a whole face's numeral is at its centre");
  if (!is(visibleCentre(sq(60, 20, 80), box, 10), 80, 60)) fail("a cut face's numeral is at the centre of what shows");
  if (visibleCentre(sq(200, 200, 40), box, 10) !== null || visibleCentre(sq(90, 0, 40), box, 10) !== null) fail("a face off the screen, or with no room, has no numeral");
}
{
  // The next stage's face: on the home planet, until the track has crossed, the face across the edge nearest the ship.
  const w = createWorld("face view", 0), home = w.sectors[w.galaxy.home].planets.find((p) => p.home), face = homeFace(home);
  const layout = surfaceLayout(w.sectors[w.galaxy.home].seed, home, face), faces = facesOf(home.shape), P = layout.polygon;
  P.forEach((a, k) => {
    const b = P[(k + 1) % P.length], c = layout.origin, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const ship = { x: (mx + (c[0] - mx) * 0.1) * CELL_UNITS, y: (my + (c[1] - my) * 0.1) * CELL_UNITS };
    const n = nextStageFace({ done: {}, home: true, ship, face, layout, faces });
    if (n !== faces[face].across[k]) fail(`near edge ${k} the next stage's face is ${n}, not ${faces[face].across[k]}`);
    if (nextStageFace({ done: { cross: 5 }, home: true, ship, face, layout, faces }) !== null) fail("after the crossing no face is asked for");
    if (nextStageFace({ done: {}, home: false, ship, face, layout, faces }) !== null) fail("off the home planet no face is asked for");
  });
}
if (bad) { console.log(`${bad} failures`); process.exit(1); }
console.log(`faceground: ${SHAPES.length} solids fit their surface`);
