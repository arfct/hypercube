// Randomness.kt: Bag, RandomTable and the Random helpers.
import type { Random } from "./kotlinRandom.ts";
import { f } from "./vec2.ts";

// kotlin.collections.shuffle(random): Fisher-Yates from the end.
export const shuffle = <T>(items: T[], rng: Random): void => {
  for (let i = items.length - 1; i >= 1; i--) {
    const j = rng.nextIntUntil(i + 1);
    const copy = items[i];
    items[i] = items[j];
    items[j] = copy;
  }
};

// A bag of stones: drawn without replacement, reshuffled when exhausted.
export class Bag<T> {
  private readonly remaining: T[];
  private next: number;

  constructor(items: readonly T[]) {
    this.remaining = items.slice();
    this.next = this.remaining.length;
  }

  pull(rng: Random): T {
    if (this.next >= this.remaining.length) {
      shuffle(this.remaining, rng);
      this.next = 0;
    }
    return this.remaining[this.next++];
  }
}

// A loot table: weights need not sum to one.
export class RandomTable<T> {
  private readonly total: number;
  private readonly pairs: readonly (readonly [number, T])[];

  constructor(pairs: readonly (readonly [number, T])[]) {
    this.pairs = pairs;
    let sum = 0;
    for (const [weight] of pairs) sum = f(sum + weight);
    this.total = sum;
  }

  roll(rng: Random): T {
    let x = nextFloatInRange(rng, 0, this.total);
    for (const [weight, result] of this.pairs) {
      x = f(x - weight);
      if (x < 0) return result;
    }
    return this.pairs[this.pairs.length - 1][1];
  }
}

export const nextFloatInRange = (rng: Random, from: number, until: number): number =>
  f(from + f(f(until - from) * rng.nextFloat()));

export const choose = <T>(rng: Random, array: readonly T[]): T => array[rng.nextIntUntil(array.length)];
