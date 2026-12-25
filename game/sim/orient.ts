// A piece's orientation (plan 42): one of the cube's 24 quarter-turn rotations, applied to the
// piece's own model about its cell's centre. Everything here is in game coordinates (x east, y
// south, z up; the scene mirrors y on screen, client/render/camera.js), as integer 3 x 3 matrices
// stored row-major, so a turn is exact and a lookup.
//
// The index is orient = 4 * tilt + yaw. yaw (0 to 3) is the upright model's low side, the stored
// dir (N, E, S, W for a slope; NE, SE, SW, NW for a corner), each a quarter turn of +90 degrees
// about z from the last; tilt (0 to 5) says where the model's top went: up, +x, +y, -x, -y, down.
// The matrix is TILT[tilt] * RZ^yaw, so the model is built from (kind, dir, profile) as before and
// then turned by TILT[tilt]. The four upright orientations (tilt 0) are the old dirs, so a piece
// stored with a dir and no orient reads as orient = its dir's index.
//
// Which pieces tip (tilt other than 0): only armor's shape pieces, the slope, the corner and the
// inner corner (canTip). Every functional block keeps its top up, since thrusters, wheels, pads,
// solar panels and the machines all read "up" (a thruster yaws as before); a cube's orientation
// changes nothing visible, so a cube and a flat piece store 0.
import { blockOf } from "./catalog.js";

export type M3 = readonly number[];
export const ORIENT_COUNT = 24;
const SLOPE_DIRS = ["N", "E", "S", "W"], CORNER_DIRS = ["NE", "SE", "SW", "NW"];

const I: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// +90 degrees about z (x to y), about x (y to z) and about y (z to x).
const RZ: M3 = [0, -1, 0, 1, 0, 0, 0, 0, 1];
const RX: M3 = [1, 0, 0, 0, 0, -1, 0, 1, 0];
const RY: M3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
export function mul(a: M3, b: M3): number[] {
  const out = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return out;
}
const pow = (m: M3, n: number): M3 => { let out: M3 = I; for (let i = 0; i < ((n % 4) + 4) % 4; i++) out = mul(m, out); return out; };
// The model's top (+z) to up, +x, +y, -x, -y and down.
const TILTS: M3[] = [I, RY, pow(RX, 3), pow(RY, 3), RX, pow(RX, 2)];
export const TILT_NAMES = ["up", "E", "S", "W", "N", "down"];

/** The 24 rotation matrices by index. */
export const ORIENTS: M3[] = [];
for (let t = 0; t < 6; t++) for (let k = 0; k < 4; k++) ORIENTS.push(mul(TILTS[t], pow(RZ, k)));
const keyOf = (m: M3) => m.join(",");
const INDEX = new Map(ORIENTS.map((m, i) => [keyOf(m), i]));
/** The index of a rotation matrix, or -1 when it is not one of the 24. */
export function orientOfMatrix(m: M3): number { return INDEX.get(keyOf(m)) ?? -1; }

export const validOrient = (o: unknown): o is number => typeof o === "number" && Number.isInteger(o) && o >= 0 && o < ORIENT_COUNT;
export const tiltOf = (o: number) => Math.floor(o / 4);
export const yawOf = (o: number) => o % 4;

/** A quarter turn (+90 degrees, right-handed) about a grid axis given as a signed unit vector [x, y, z]. */
export function quarterAbout(axis: readonly number[]): M3 {
  const [x, y, z] = axis;
  if (x) return x > 0 ? RX : pow(RX, 3);
  if (y) return y > 0 ? RY : pow(RY, 3);
  return z! > 0 ? RZ : pow(RZ, 3);
}
/** The orientation after a quarter turn about a grid axis (world frame: the turn is applied after o). */
export function turnOrient(o: number, axis: readonly number[]): number { return orientOfMatrix(mul(quarterAbout(axis), ORIENTS[o])); }
/** The orientation after q quarter turns about the vertical (+90 degrees each: N to E, as dir steps). */
export function yawOrient(o: number, q: number): number { return orientOfMatrix(mul(pow(RZ, q), ORIENTS[o])); }
// The view's frame (plan 42): yaw is about the vertical, positive clockwise on screen (+90 degrees in game
// coordinates, as the rotate button and E); D, which turns the front to the screen's right, is -1. Pitch is
// about the camera's right snapped to the grid, which at compass view q (azimuth 45 + 90 q, client/render/
// camera.js) is the q-th of +x, +y, -x, -y: at the N view (azimuth 45) the screen's right runs between +x
// and -y, a tie broken to +x, the side the picker has always called E, and each quarter turn of the view
// turns it with the view. Positive pitch is W: the top tips away from the camera. Roll is about the camera's
// forward snapped to the grid, the horizontal axis square to the pitch axis: a quarter turn about it sends the top
// (+z) to the pitch axis, the screen's right, so positive roll is D: the top tips to the screen's right.
export const PITCH_AXES: readonly (readonly number[])[] = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]];
export const ROLL_AXES: readonly (readonly number[])[] = [[0, 1, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0]];
export type TurnAxis = "yaw" | "pitch" | "roll";
export function turnInView(o: number, axis: TurnAxis, n: number, quarter = 0): number {
  if (axis === "yaw") return yawOrient(o, n);
  const q = ((quarter % 4) + 4) % 4, a = (axis === "pitch" ? PITCH_AXES : ROLL_AXES)[q], s = Math.sign(n);
  for (let i = 0; i < Math.abs(n); i++) o = turnOrient(o, a.map((v) => v * s));
  return o;
}
/** Where the orientation sends a vector (an integer grid direction). */
export function apply(o: number, v: readonly number[]): number[] {
  const m = ORIENTS[o];
  return [0, 1, 2].map((r) => m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2]);
}

/** Whether the kind has sides to turn (a slope or a corner); a cube and a flat piece store orient 0 and dir "". */
export const hasSides = (kind: string) => kind === "slope" || kind === "corner" || kind === "inner";
const dirsOf = (kind: string) => (kind === "slope" ? SLOPE_DIRS : kind === "corner" || kind === "inner" ? CORNER_DIRS : null);
/** The upright orientation a stored dir names: the reading of a piece stored before orient. */
export function orientOfDir(kind: string, dir: string): number { const d = dirsOf(kind), i = d ? d.indexOf(dir) : -1; return i < 0 ? 0 : i; }
/** The dir (the upright model's low side) an orientation is built from; "" for a piece with no sides. */
export function dirOfOrient(kind: string, o: number): string { const d = dirsOf(kind); return d ? d[yawOf(o)] : ""; }
/** Whether a block of this kind may tip off upright: armor's slope, corner and inner corner only. */
export function canTip(block: string | undefined, kind: string): boolean { return hasSides(kind) && blockOf(block).shape === "any"; }
/** The orientation a piece of this block and kind may take for the one asked: a tip dropped where it may not tip, 0 without sides. */
export function fitOrient(block: string | undefined, kind: string, o: number): number { return !hasSides(kind) ? 0 : canTip(block, kind) ? o : yawOf(o); }
/** A stored piece's orientation: its orient, or for one stored before orient, its dir's. */
export function orientOf(p: { kind: string; dir: string; orient?: number }): number { return validOrient(p.orient) ? p.orient : orientOfDir(p.kind, p.dir); }
