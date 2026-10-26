// Maths.kt, on floats.
import { expf, f, powf } from "./vec2.ts";

export const smooth = (x: number): number => f(f(f(x * x) * x) * f(f(x * f(f(x * 6) - 15)) + 10));

export const invsmoothish = (x: number): number =>
  f(f(0.25 * f(powf(f(f(2 * x) - 1), 5) + 1)) + f(0.5 * x));

export const lexp = (start: number, end: number, progress: number): number =>
  f(f(progress - start) / f(end - start));

export const expSmooth = (current: number, target: number, dt = f(1 / 60), speed = 5): number =>
  f(current + f(f(target - current) * f(1 - expf(f(-dt * speed)))));

// androidx.compose.ui.util.lerp on floats.
export const lerp = (start: number, stop: number, fraction: number): number =>
  f(f(f(1 - fraction) * start) + f(fraction * stop));
