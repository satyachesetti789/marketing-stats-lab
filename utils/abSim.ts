import { mulberry32, streamSeed, unitRandom } from './rng';
import { computeAbTest, sampleBinomial } from './stats';

export interface VisitorPair {
  a: boolean;
  b: boolean;
}

export interface AbPreset {
  id: 'small' | 'under' | 'well' | 'aa';
  label: string;
  rateA: number;
  lift: number;
  n: number;
}

/**
 * Underpowered and Well-powered deliberately share the same true rates (6% -> 7.5%),
 * isolating sample size as the only difference (see Syllabus: Sample size and power).
 */
export const AB_PRESETS: AbPreset[] = [
  { id: 'small', label: 'Small test', rateA: 8, lift: 20, n: 200 },
  { id: 'under', label: 'Underpowered', rateA: 6, lift: 25, n: 800 },
  { id: 'well', label: 'Well-powered', rateA: 6, lift: 25, n: 5000 },
  { id: 'aa', label: 'Identical versions', rateA: 6, lift: 0, n: 2000 },
];

/** Pure, index-addressable visitor outcomes: replaying [start, start+count) is idempotent. */
export function drawVisitorPairs(
  runSeed: number,
  start: number,
  count: number,
  pA: number,
  pB: number
): VisitorPair[] {
  const out: VisitorPair[] = [];
  for (let i = 0; i < count; i++) {
    const rng = mulberry32(streamSeed(runSeed, start + i));
    out.push({ a: unitRandom(rng) < pA, b: unitRandom(rng) < pB });
  }
  return out;
}

/** Seeded A/A null-world trials at the control rate, returning per-trial significance flags. */
export function simulateAaTrials(
  seed: number,
  nPerVariant: number,
  commonRate: number,
  alpha: number,
  trials = 100
): boolean[] {
  const out: boolean[] = [];
  for (let t = 0; t < trials; t++) {
    const rngA = mulberry32(streamSeed(seed, t * 2));
    const rngB = mulberry32(streamSeed(seed, t * 2 + 1));
    const convA = sampleBinomial(nPerVariant, commonRate, rngA);
    const convB = sampleBinomial(nPerVariant, commonRate, rngB);
    out.push(computeAbTest(nPerVariant, convA, convB, alpha, commonRate, commonRate).significant);
  }
  return out;
}
