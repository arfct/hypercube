// kotlin.random.Random as the Kotlin stdlib implements it: Marsaglia's xorwow with the stdlib's
// seeding, 64 discarded outputs, nextBits taking the upper bits, and the stdlib's nextInt(from,
// until) rejection loop. All arithmetic is 32-bit two's complement, as on the JVM.

export interface Random {
  nextInt(): number;
  nextBits(bitCount: number): number;
  nextIntUntil(until: number): number;
  nextIntRange(from: number, until: number): number;
  nextFloat(): number;
}

const takeUpperBits = (value: number, bitCount: number): number =>
  ((value >>> (32 - bitCount)) & (-bitCount >> 31)) | 0;

const fastLog2 = (value: number): number => 31 - Math.clz32(value);

export class XorWowRandom implements Random {
  private x: number;
  private y: number;
  private z: number;
  private w: number;
  private v: number;
  private addend: number;

  constructor(seed1: number, seed2: number) {
    this.x = seed1 | 0;
    this.y = seed2 | 0;
    this.z = 0;
    this.w = 0;
    this.v = ~seed1;
    this.addend = ((seed1 << 10) ^ (seed2 >>> 4)) | 0;
    if ((this.x | this.y | this.z | this.w | this.v) === 0) {
      throw new Error("Initial state must have at least one non-zero element.");
    }
    for (let i = 0; i < 64; i++) this.nextInt();
  }

  nextInt(): number {
    let t = this.x;
    t = t ^ (t >>> 2);
    this.x = this.y;
    this.y = this.z;
    this.z = this.w;
    const v0 = this.v;
    this.w = v0;
    t = ((t ^ (t << 1)) ^ v0 ^ (v0 << 4)) | 0;
    this.v = t;
    this.addend = (this.addend + 362437) | 0;
    return (t + this.addend) | 0;
  }

  nextBits(bitCount: number): number {
    return takeUpperBits(this.nextInt(), bitCount);
  }

  nextIntUntil(until: number): number {
    return this.nextIntRange(0, until);
  }

  nextIntRange(from: number, until: number): number {
    if (!(until > from)) throw new Error(`Random range is empty: [${from}, ${until}).`);
    const n = (until - from) | 0;
    if (n > 0 || n === -2147483648) {
      let rnd: number;
      if ((n & -n) === n) {
        rnd = this.nextBits(fastLog2(n));
      } else {
        let v: number;
        let bits: number;
        do {
          bits = this.nextInt() >>> 1;
          v = bits % n;
        } while (((bits - v + (n - 1)) | 0) < 0);
        rnd = v;
      }
      return (from + rnd) | 0;
    }
    for (;;) {
      const rnd = this.nextInt();
      if (rnd >= from && rnd < until) return rnd;
    }
  }

  nextFloat(): number {
    return Math.fround(this.nextBits(24) / 16777216);
  }
}

// kotlin.random.Random(seed: Int)
export const randomFromInt = (seed: number): Random => new XorWowRandom(seed | 0, (seed | 0) >> 31);

// kotlin.random.Random(seed: Long); the seed is given as a BigInt or a safe integer.
export const randomFromLong = (seed: bigint | number): Random => {
  const big = BigInt.asIntN(64, BigInt(seed));
  const low = Number(BigInt.asIntN(32, big));
  const high = Number(BigInt.asIntN(32, big >> 32n));
  return new XorWowRandom(low, high);
};
