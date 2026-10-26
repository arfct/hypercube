// Vec2.kt. Vec2 is Compose's Offset: two 32-bit floats. Every operation rounds through
// Math.fround so the arithmetic matches the JVM's Float semantics.

export const f = Math.fround;

export const PIf = f(Math.PI);
export const PI2f = f(2 * Math.PI);

export class Vec2 {
  readonly x: number;
  readonly y: number;

  constructor(x: number, y: number) {
    this.x = f(x);
    this.y = f(y);
  }

  static readonly Zero = new Vec2(0, 0);

  static makeWithAngleMag(a: number, m: number): Vec2 {
    return new Vec2(f(m * cosf(a)), f(m * sinf(a)));
  }

  plus(o: Vec2): Vec2 {
    return new Vec2(f(this.x + o.x), f(this.y + o.y));
  }

  minus(o: Vec2): Vec2 {
    return new Vec2(f(this.x - o.x), f(this.y - o.y));
  }

  times(k: number): Vec2 {
    return new Vec2(f(this.x * k), f(this.y * k));
  }

  div(k: number): Vec2 {
    return new Vec2(f(this.x / k), f(this.y / k));
  }

  neg(): Vec2 {
    return new Vec2(-this.x, -this.y);
  }

  mag(): number {
    return f(Math.sqrt(f(f(this.x * this.x) + f(this.y * this.y))));
  }

  distance(o: Vec2): number {
    return this.minus(o).mag();
  }

  angle(): number {
    return f(Math.atan2(this.y, this.x));
  }

  dot(o: Vec2): number {
    return f(f(this.x * o.x) + f(this.y * o.y));
  }

  // Offset equality compares raw bits, so -0 differs from 0.
  equals(o: Vec2): boolean {
    return Object.is(this.x, o.x) && Object.is(this.y, o.y);
  }
}

// kotlin.math on Float: compute in double, round to float.
export const cosf = (a: number): number => f(Math.cos(a));
export const sinf = (a: number): number => f(Math.sin(a));
export const sqrtf = (a: number): number => f(Math.sqrt(a));
export const powf = (base: number, exp: number): number => f(Math.pow(base, exp));
export const expf = (a: number): number => f(Math.exp(a));
export const absf = (a: number): number => Math.abs(a);
export const minf = (a: number, b: number): number => Math.min(a, b);
export const signf = (a: number): number => (a > 0 ? 1 : a < 0 ? -1 : a);
export const coerceIn = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
