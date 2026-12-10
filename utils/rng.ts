/** Random-source helpers so simulations can be pure, seeded, and StrictMode-safe. */

export type Rng = () => number;

/** Mulberry32 PRNG: tiny, deterministic, and adequate for synthetic teaching worlds. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Stable 32-bit mix of (seed, streamIndex) for pure per-step / per-attempt streams. */
export function streamSeed(seed: number, index: number): number {
  let h = (seed >>> 0) ^ Math.imul((index + 1) >>> 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function unitRandom(rng: Rng): number {
  const value = rng();
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(Math.max(value, 0), 1 - Number.EPSILON);
}
