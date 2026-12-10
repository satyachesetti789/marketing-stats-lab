import { mulberry32, streamSeed, unitRandom } from './rng';

export interface HoldoutDraw {
  expIntent: boolean[];
  expBuy: boolean[];
  holdIntent: boolean[];
  holdBuy: boolean[];
}

/**
 * Pure seeded holdout world: each person has baseline intent; non-intenders in the
 * exposed group convert with probability adLift. Fixed draw count per person makes
 * the result deterministic under React StrictMode double-invocation.
 */
export function simulateHoldout(baselinePct: number, adLiftPct: number, seed: number, n = 40): HoldoutDraw {
  const pBase = Math.min(1, Math.max(0, baselinePct / 100));
  const pLift = Math.min(1, Math.max(0, adLiftPct / 100));
  const expIntent: boolean[] = [];
  const expBuy: boolean[] = [];
  const holdIntent: boolean[] = [];
  const holdBuy: boolean[] = [];

  for (let i = 0; i < n; i++) {
    const rngE = mulberry32(streamSeed(seed, i * 2));
    const uIntentE = unitRandom(rngE);
    const uPersuade = unitRandom(rngE);
    const wE = uIntentE < pBase;
    expIntent.push(wE);
    expBuy.push(wE || uPersuade < pLift);

    const rngH = mulberry32(streamSeed(seed, i * 2 + 1));
    const wH = unitRandom(rngH) < pBase;
    holdIntent.push(wH);
    holdBuy.push(wH);
  }
  return { expIntent, expBuy, holdIntent, holdBuy };
}
