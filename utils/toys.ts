// Small simulation helpers for the story toys (all computed locally in the browser).
import { mulberry32, streamSeed, unitRandom, type Rng } from './rng';

/**
 * Marsaglia–Tsang gamma sampler (unit scale), used for heterogeneous attention weights.
 * For shape >= 1: d = shape - 1/3, c = 1 / sqrt(9d).
 */
export function gammaSample(shape: number, rng: Rng = Math.random): number {
  if (!(shape > 0)) return 0;
  if (shape < 1) {
    const u = Math.max(unitRandom(rng), 1e-12);
    return gammaSample(shape + 1, rng) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (let guard = 0; guard < 10_000; guard++) {
    // Standard normal via Box–Muller on the same injected stream.
    const u1 = Math.max(unitRandom(rng), 1e-12);
    const u2 = unitRandom(rng);
    const x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const base = 1 + c * x;
    if (base <= 0) continue;
    const v = base * base * base;
    const u = Math.max(unitRandom(rng), 1e-12);
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
  return d;
}

/** Pick an index with probability proportional to non-negative weights. */
export function pickWeighted(weights: readonly number[], rng: Rng = Math.random): number {
  if (weights.length === 0) throw new RangeError('weights cannot be empty');
  let total = 0;
  for (const w of weights) total += Math.max(0, w);
  if (!(total > 0)) return Math.min(weights.length - 1, Math.floor(unitRandom(rng) * weights.length));
  let r = unitRandom(rng) * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0 && weights[i] > 0) return i;
  }
  for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
  return weights.length - 1;
}

/**
 * Map "popular kids" slider (0..100) to Negative Binomial dispersion r.
 * 0 → r = 50 (treated as Poisson / equal chance), 100 → r = 0.12 (heavy concentration).
 */
export function dispersionFromSkew(skew: number): number {
  const clamped = Math.min(100, Math.max(0, skew));
  const minR = 0.12;
  const maxR = 50;
  return Math.exp(Math.log(maxR) + (clamped / 100) * (Math.log(minR) - Math.log(maxR)));
}

/** Normalized attention weights for an audience (sum = 1). */
export function makeKidWeights(r: number, rng: Rng = Math.random, audience = 100): number[] {
  if (audience <= 0) throw new RangeError('audience must be positive');
  if (r >= 45) return new Array<number>(audience).fill(1 / audience);
  const raw = Array.from({ length: audience }, () => Math.max(gammaSample(r, rng), 1e-12));
  const total = raw.reduce((s, w) => s + w, 0);
  return raw.map((w) => w / total);
}

export interface ReachSimState {
  seen: number[];
  attempted: number;
  placed: number;
  wasted: number;
  withCap: number;
  atHeavy: number;
  maxReach: number;
}

export interface ReachStepOptions {
  weights: readonly number[];
  capOn: boolean;
  capN: number;
  heavy: number;
  /** Seed for the pure per-attempt stream (changing audience resets/reseeds it). */
  audienceSeed: number;
  redirectLossRate?: number;
}

export function emptyReachState(audience = 100): ReachSimState {
  return {
    seen: new Array<number>(audience).fill(0),
    attempted: 0,
    placed: 0,
    wasted: 0,
    withCap: 0,
    atHeavy: 0,
    maxReach: 0,
  };
}

export interface ReachStepResult {
  state: ReachSimState;
  hits: number[];
}

/**
 * Pure delivery step: no Math.random inside React state updaters, so React StrictMode
 * double-invocation produces identical state. Each attempt uses its own seeded sub-stream.
 * Cap rule: one weighted redraw among eligible people; `redirectLossRate` of redirected
 * attempts go unplaced. placed + wasted always equals attempted.
 */
export function stepReachDelivery(
  prev: ReachSimState,
  count: number,
  { weights, capOn, capN, heavy, audienceSeed, redirectLossRate = 0.15 }: ReachStepOptions
): ReachStepResult {
  const seen = [...prev.seen];
  const hits: number[] = [];
  let attempted = prev.attempted;
  let placed = prev.placed;
  let wasted = prev.wasted;
  let withCap = prev.withCap;
  let atHeavy = prev.atHeavy;

  for (let i = 0; i < count; i++) {
    const rng = mulberry32(streamSeed(audienceSeed, attempted));
    attempted++;
    if (capOn) withCap++;
    if (heavy >= 70) atHeavy++;

    let idx = pickWeighted(weights, rng);
    if (capOn && seen[idx] >= capN) {
      let eligibleTotal = 0;
      for (let p = 0; p < seen.length; p++) if (seen[p] < capN) eligibleTotal += weights[p];
      if (eligibleTotal <= 0 || unitRandom(rng) < redirectLossRate) {
        wasted++;
        continue;
      }
      const eligibleWeights = seen.map((c, p) => (c < capN ? weights[p] : 0));
      idx = pickWeighted(eligibleWeights, rng);
    }
    seen[idx]++;
    placed++;
    hits.push(idx);
  }

  let reach = 0;
  for (const c of seen) if (c > 0) reach++;

  return {
    state: {
      seen,
      attempted,
      placed,
      wasted,
      withCap,
      atHeavy,
      maxReach: Math.max(prev.maxReach, reach),
    },
    hits,
  };
}
