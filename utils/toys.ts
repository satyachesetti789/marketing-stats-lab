// Small simulation helpers for the story toys (all computed locally in the browser)
import { sampleNormal } from './stats';

/** Marsaglia–Tsang gamma sampler (used to give some kids "bigger hands" for catching planes) */
export function gammaSample(shape: number): number {
  if (shape <= 0) return 0;
  if (shape < 1) {
    const u = Math.max(Math.random(), 1e-12);
    return gammaSample(shape + 1) * Math.pow(u, 1 / shape);
  }
  const d = shape;
  const c = 1 / Math.sqrt(9 * d);
  for (let guard = 0; guard < 1000; guard++) {
    const x = sampleNormal();
    const v = Math.pow(1 + c * x, 3);
    if (v <= 0) continue;
    const u = Math.random();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
  return d;
}

/** Pick an index with probability proportional to its weight */
export function pickWeighted(weights: number[]): number {
  let total = 0;
  for (const w of weights) total += w;
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * Map the "popular kids" slider (0..100) to a Negative Binomial dispersion r.
 * 0 → everyone is equally likely to catch a plane (Poisson), 100 → a few kids catch almost everything.
 */
export function dispersionFromSkew(skew: number): number {
  const minR = 0.12;
  const maxR = 50;
  return Math.exp(Math.log(maxR) + (skew / 100) * (Math.log(minR) - Math.log(maxR)));
}

/** 100 kids' "catching weights" — gamma distributed, which produces the real-world skewed exposure */
export function makeKidWeights(r: number): number[] {
  if (r >= 45) return new Array(100).fill(1);
  return Array.from({ length: 100 }, () => gammaSample(r));
}

/** Simple seeded shuffle helper for repeatable "new crowd" moments */
export function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
