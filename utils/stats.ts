// Pure statistical & marketing science math helpers (framework-free, unit-tested).
import { unitRandom, type Rng } from './rng';

const SQRT_2PI = Math.sqrt(2 * Math.PI);
const SQRT_2 = Math.SQRT2;

/** Standard normal probability density function */
export function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/**
 * Complementary error function for ax >= 0 (Numerical Recipes Chebyshev fit).
 * Fractional error < 1.2e-7 across all ax >= 0, evaluated directly in the upper tail
 * so two-sided p-values avoid 1 - CDF cancellation.
 */
const ERFC_COEFFS = [
  0.17087277, -0.82215223, 1.48851587, -1.13520398, 0.27886807,
  -0.18628806, 0.09678418, 0.37409196, 1.00002368,
] as const;

function erfcPositive(ax: number): number {
  const t = 2 / (2 + ax);
  let acc = ERFC_COEFFS[0];
  for (let i = 1; i < ERFC_COEFFS.length; i++) acc = ERFC_COEFFS[i] + t * acc;
  const poly = t * Math.exp(-ax * ax - 1.26551223 + t * acc);
  return Math.min(2, Math.max(0, poly));
}

/** Error function approximation (fractional erfc error < 1.2e-7) */
export function erf(x: number): number {
  return x < 0 ? -(1 - erfcPositive(-x)) : 1 - erfcPositive(x);
}

/** Standard normal cumulative distribution function */
export function normalCdf(z: number): number {
  if (Number.isNaN(z)) return NaN;
  return z >= 0 ? 1 - 0.5 * erfcPositive(z / SQRT_2) : 0.5 * erfcPositive(-z / SQRT_2);
}

/** Standard normal upper survival function P(Z > z) */
export function normalSf(z: number): number {
  return normalCdf(-z);
}

/** Two-sided normal p-value computed directly in the upper tail (stable for large |z|). */
export function twoSidedNormalP(z: number): number {
  if (!Number.isFinite(z)) return Number.isNaN(z) ? NaN : 0;
  return Math.min(1, erfcPositive(Math.abs(z) / SQRT_2));
}

/** Inverse standard normal CDF (Acklam rational approximation + central Newton polish). */
export function normalInv(p: number): number {
  if (Number.isNaN(p)) return NaN;
  const clamped = Math.min(Math.max(p, 1e-12), 1 - 1e-12);
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let x: number;
  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    x =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - clamped));
    x = -(
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }

  // One Newton step where erfc/CDF retain absolute precision; Acklam alone is used in far tails.
  if (clamped >= 1e-6 && clamped <= 1 - 1e-6) {
    const pdf = normalPdf(x);
    if (pdf > 1e-12) x -= (normalCdf(x) - clamped) / pdf;
  }
  return x;
}

/** Lanczos log-gamma approximation for numerically stable PMFs */
export function logGamma(z: number): number {
  const coeffs = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.507343278686905, -0.13857109526572012,
    9.984369578019572e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const g = 7;
  const shifted = z - 1;
  let x = 0.9999999999998099;
  for (let i = 0; i < coeffs.length; i++) {
    x += coeffs[i] / (shifted + i + 1);
  }
  const t = shifted + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Box-Muller standard normal random draw */
export function sampleNormal(mean = 0, std = 1, rng: Rng = Math.random): number {
  const u1 = Math.max(unitRandom(rng), 1e-12);
  const u2 = unitRandom(rng);
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + std * z;
}

/**
 * Exact binomial sampler: Bernoulli sum for n <= 64, otherwise exact mode-centred
 * inversion using log-PMFs. Unlike a clamped normal approximation, this preserves
 * skew and boundary probabilities (e.g. P(X = 0) at large n, small p).
 */
export function sampleBinomial(n: number, p: number, rng: Rng = Math.random): number {
  const trials = Math.max(0, Math.floor(n));
  const prob = Math.min(Math.max(p, 0), 1);
  if (trials === 0 || prob <= 0) return 0;
  if (prob >= 1) return trials;
  if (prob > 0.5) return trials - sampleBinomial(trials, 1 - prob, rng);

  if (trials <= 64) {
    let hits = 0;
    for (let i = 0; i < trials; i++) {
      if (unitRandom(rng) < prob) hits++;
    }
    return hits;
  }

  const q = 1 - prob;
  const logNFact = logGamma(trials + 1);
  const logP = Math.log(prob);
  const logQ = Math.log(q);
  const pmfAt = (k: number): number =>
    Math.exp(logNFact - logGamma(k + 1) - logGamma(trials - k + 1) + k * logP + (trials - k) * logQ);

  const mode = Math.min(trials, Math.floor((trials + 1) * prob));
  const u = unitRandom(rng);
  let cumulative = pmfAt(mode);
  if (u <= cumulative) return mode;

  for (let step = 1; step <= trials; step++) {
    const hi = mode + step;
    if (hi <= trials) {
      const pHi = pmfAt(hi);
      cumulative += pHi;
      if (u <= cumulative) return hi;
    }
    const lo = mode - step;
    if (lo >= 0) {
      const pLo = pmfAt(lo);
      cumulative += pLo;
      if (u <= cumulative) return lo;
    }
    if (1 - cumulative < 1e-13) break;
  }
  return Math.min(trials, Math.max(0, Math.round(trials * prob)));
}

/** Wilson score interval for one binomial proportion. */
export function wilsonInterval(p: number, n: number, zCrit: number): [number, number] {
  if (n <= 0) throw new RangeError('n must be positive');
  const z2 = zCrit * zCrit;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (zCrit * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return [Math.min(p, Math.max(0, center - half)), Math.max(p, Math.min(1, center + half))];
}

/** Newcombe hybrid-score interval for pB - pA (non-degenerate at 0% and 100%). */
export function newcombeDiffInterval(
  pA: number,
  pB: number,
  nA: number,
  nB: number,
  zCrit: number
): [number, number] {
  const [lowA, highA] = wilsonInterval(pA, nA, zCrit);
  const [lowB, highB] = wilsonInterval(pB, nB, zCrit);
  const diff = pB - pA;
  const low = diff - Math.hypot(pB - lowB, highA - pA);
  const high = diff + Math.hypot(highB - pB, pA - lowA);
  return [Math.max(-1, low), Math.min(1, high)];
}

export interface AbDesign {
  n: number;
  pA: number;
  pB: number;
  alpha: number;
  power: number;
  mdeAbs: number;
  mdeRelative: number | null;
  requiredSamplePerVariant: number | null;
}

/** Prospective two-sided power, MDE, and required per-arm n from planning/true rates. */
export function computeAbDesign(
  n: number,
  pA: number,
  pB: number,
  alpha = 0.05,
  targetPower = 0.8
): AbDesign {
  if (!(n > 0) || !(pA > 0 && pA < 1) || !(pB > 0 && pB < 1)) {
    throw new RangeError('Require n > 0 and planning rates strictly between 0 and 1');
  }
  const zAlpha = normalInv(1 - alpha / 2);
  const zPower = normalInv(targetPower);
  const effect = Math.abs(pB - pA);
  const pBar = (pA + pB) / 2;
  const seNullUnit = Math.sqrt(2 * pBar * (1 - pBar));
  const seAltUnit = Math.sqrt(pA * (1 - pA) + pB * (1 - pB));
  const seNull = Math.max(seNullUnit / Math.sqrt(n), 1e-12);
  const seAlt = Math.max(seAltUnit / Math.sqrt(n), 1e-12);

  const power =
    effect < 1e-12
      ? alpha
      : normalSf((zAlpha * seNull - effect) / seAlt) + normalCdf((-zAlpha * seNull - effect) / seAlt);
  const mdeAbs = (zAlpha + zPower) * Math.sqrt((2 * pA * (1 - pA)) / n);

  return {
    n,
    pA,
    pB,
    alpha,
    power: Math.min(1, Math.max(0, power)),
    mdeAbs,
    mdeRelative: pA > 0 ? mdeAbs / pA : null,
    requiredSamplePerVariant:
      effect < 1e-12 ? null : Math.ceil(Math.pow((zAlpha * seNullUnit + zPower * seAltUnit) / effect, 2)),
  };
}

export interface AbTestMetrics {
  n: number;
  pA: number;
  pB: number;
  convA: number;
  convB: number;
  absDiff: number;
  /** null when control conversions are zero (relative lift is undefined). */
  relLift: number | null;
  seUnpooled: number;
  sePooled: number;
  zScore: number;
  zCrit: number;
  pValue: number;
  ciLow: number;
  ciHigh: number;
  ciLevel: number;
  significant: boolean;
  power: number;
  mdeRelative: number | null;
  /** null when planning rates are identical (A/A: no effect to power for). */
  requiredSamplePerVariant: number | null;
  bayesianProbBBeatsA: number;
}

/**
 * Two-proportion two-sided z-test with Newcombe score CI and planning-rate power.
 * Pass truePAForPower / truePBForPower so power & sample size never chase one noisy draw.
 */
export function computeAbTest(
  nPerVariant: number,
  convA: number,
  convB: number,
  alpha: number,
  truePAForPower?: number,
  truePBForPower?: number
): AbTestMetrics {
  const n = Math.max(1, Math.round(nPerVariant));
  const cA = Math.min(n, Math.max(0, Math.round(convA)));
  const cB = Math.min(n, Math.max(0, Math.round(convB)));
  const pA = cA / n;
  const pB = cB / n;
  const absDiff = pB - pA;
  const relLift = pA > 0 ? absDiff / pA : null;

  const pPool = (cA + cB) / (2 * n);
  const sePooled = Math.sqrt((2 * pPool * (1 - pPool)) / n);
  const seUnpooled = Math.sqrt((pA * (1 - pA) + pB * (1 - pB)) / n);

  const zScore = sePooled > 0 ? absDiff / sePooled : 0;
  const zCrit = normalInv(1 - alpha / 2);
  const pValue = sePooled > 0 ? twoSidedNormalP(zScore) : 1;
  const [ciLow, ciHigh] = newcombeDiffInterval(pA, pB, n, n, zCrit);
  const significant = pValue < alpha;

  const baseA = truePAForPower ?? pA;
  const baseB = truePBForPower ?? pB;
  const design =
    baseA > 0 && baseA < 1 && baseB > 0 && baseB < 1
      ? computeAbDesign(n, baseA, baseB, alpha)
      : null;

  // Bayesian P(theta_B > theta_A | data) with uniform Beta(1, 1) priors (normal approx).
  const a1 = cA + 1;
  const b1 = n - cA + 1;
  const a2 = cB + 1;
  const b2 = n - cB + 1;
  const mu1 = a1 / (a1 + b1);
  const mu2 = a2 / (a2 + b2);
  const var1 = (a1 * b1) / (Math.pow(a1 + b1, 2) * (a1 + b1 + 1));
  const var2 = (a2 * b2) / (Math.pow(a2 + b2, 2) * (a2 + b2 + 1));
  const bayesianProbBBeatsA = normalCdf((mu2 - mu1) / Math.sqrt(var1 + var2));

  return {
    n,
    pA,
    pB,
    convA: cA,
    convB: cB,
    absDiff,
    relLift,
    seUnpooled,
    sePooled,
    zScore,
    zCrit,
    pValue,
    ciLow,
    ciHigh,
    ciLevel: 1 - alpha,
    significant,
    power: design?.power ?? alpha,
    mdeRelative: design?.mdeRelative ?? null,
    requiredSamplePerVariant: design?.requiredSamplePerVariant ?? null,
    bayesianProbBBeatsA,
  };
}

/** Geometric adstock transformation: a_t = s_t + lambda * a_{t-1} */
export function computeGeometricAdstock(spends: readonly number[], lambda: number): number[] {
  if (!(lambda >= 0 && lambda < 1)) throw new RangeError('lambda must lie in [0, 1)');
  const result: number[] = [];
  let prev = 0;
  for (const spend of spends) {
    if (!Number.isFinite(spend) || spend < 0) throw new RangeError('spend must be finite and >= 0');
    const active = spend + lambda * prev;
    result.push(active);
    prev = active;
  }
  return result;
}

export function adstockHalfLife(lambda: number): number {
  if (lambda <= 0) return 0;
  return Math.log(0.5) / Math.log(lambda);
}

/** Hill saturation response curve: V_max * x^S / (x^S + K^S) */
export function hillResponse(x: number, halfPointK: number, shapeS: number, vMax = 100): number {
  if (x <= 0) return 0;
  const ratioPower = Math.pow(x / halfPointK, shapeS);
  return (vMax * ratioPower) / (1 + ratioPower);
}

/**
 * Exact d/dx Hill response (response points per spend unit).
 * At x <= 0: 0 when S > 1, vMax / K when S = 1, +Infinity when S < 1.
 */
export function hillDerivative(x: number, halfPointK: number, shapeS: number, vMax = 100): number {
  if (x <= 0) {
    if (shapeS > 1) return 0;
    if (shapeS === 1) return vMax / halfPointK;
    return Infinity;
  }
  const safeX = Math.max(x, 1e-12);
  const ratioPower = Math.pow(safeX / halfPointK, shapeS);
  return ((vMax * shapeS) / halfPointK) * Math.pow(safeX / halfPointK, shapeS - 1) / Math.pow(1 + ratioPower, 2);
}

/** Inflection point of Hill S-curve (null when S <= 1, concave from the first unit). */
export function hillInflectionPoint(halfPointK: number, shapeS: number): number | null {
  if (shapeS <= 1) return null;
  return halfPointK * Math.pow((shapeS - 1) / (shapeS + 1), 1 / shapeS);
}

/** Discrete next-unit gain f(x + step) - f(x), distinct from instantaneous df/dx. */
export function hillIncrement(x: number, halfPointK: number, shapeS: number, vMax = 100, step = 1): number {
  return hillResponse(Math.max(0, x) + step, halfPointK, shapeS, vMax) - hillResponse(Math.max(0, x), halfPointK, shapeS, vMax);
}

export interface FrequencyBin {
  bucket: string;
  count: number;
  isPlus: boolean;
  probability: number;
}

export interface FrequencyDistribution {
  bins: FrequencyBin[];
  reachPct: number;
  avgFreq: number;
  deliveredMean: number;
  /** Share of purchased impressions that go unplaced under the cap heuristic. */
  wastedImpressionShare: number;
}

/**
 * Exposure PMF using Poisson (dispersionR >= 45) or Negative Binomial with exact mean mu.
 */
export function exposurePmf(k: number, meanExposures: number, dispersionR: number): number {
  if (k < 0 || !Number.isInteger(k)) return 0;
  if (meanExposures <= 0) return k === 0 ? 1 : 0;
  if (dispersionR >= 45) {
    return Math.exp(-meanExposures + k * Math.log(meanExposures) - logGamma(k + 1));
  }
  const p = dispersionR / (dispersionR + meanExposures);
  const logP =
    logGamma(k + dispersionR) -
    logGamma(dispersionR) -
    logGamma(k + 1) +
    dispersionR * Math.log(p) +
    k * Math.log(1 - p);
  return Math.exp(logP);
}

/**
 * Exact-support frequency distribution (no hard k=48 truncation).
 * Uncapped reach uses 1 - P(0) and mean = mu analytically; the `${maxBin}+` bin holds
 * all remaining mass 1 - sum_{k < maxBin} P(k). Under a cap, clipped impressions use
 * E[(X - c)+] = mu - E[min(X, c)], losing `redirectLossRate` and redistributing the rest,
 * so deliveredMean / mu + wastedImpressionShare = 1.
 */
export function computeFrequencyDistribution(
  grp: number,
  dispersionR: number,
  maxBin = 12,
  capAt?: number,
  redirectLossRate = 0.25
): FrequencyDistribution {
  const mu = Math.max(0, grp) / 100;
  const r = Math.max(0.02, dispersionR);
  const lossRate = Math.min(Math.max(redirectLossRate, 0), 1);
  const capped = capAt !== undefined && capAt >= 1;
  const supportEnd = capped ? Math.max(maxBin, capAt) : maxBin;
  const head: number[] = [];
  for (let k = 0; k < supportEnd; k++) head.push(exposurePmf(k, mu, r));

  const pZero = mu <= 0 ? 1 : head[0];
  const reachFrac = Math.max(0, Math.min(1, 1 - pZero));
  let wastedImpressionShare = 0;
  let deliveredMean = mu;

  if (capped && capAt !== undefined) {
    const probs = head.slice(0, capAt);
    const belowCapMass = probs.reduce((s, v) => s + v, 0);
    probs.push(Math.max(0, 1 - belowCapMass)); // mass at >= capAt collects in the cap bin

    let cappedBeforeRedirect = 0;
    for (let k = 1; k <= capAt; k++) cappedBeforeRedirect += k * probs[k];
    const excessImpressions = Math.max(0, mu - cappedBeforeRedirect);
    const wastedImpressions = excessImpressions * lossRate;
    wastedImpressionShare = mu > 0 ? Math.min(1, wastedImpressions / mu) : 0;

    let pool = excessImpressions - wastedImpressions;
    for (let pass = 0; pass < capAt && pool > 1e-12; pass++) {
      let eligible = 0;
      for (let k = 0; k < capAt; k++) eligible += probs[k];
      if (eligible <= 1e-12) break;
      const moveRatio = Math.min(1, pool / eligible);
      const before = [...probs];
      for (let k = capAt - 1; k >= 0; k--) {
        const shifted = before[k] * moveRatio;
        probs[k] -= shifted;
        probs[k + 1] += shifted;
      }
      pool -= eligible * moveRatio;
    }

    deliveredMean = 0;
    for (let k = 1; k <= capAt; k++) deliveredMean += k * probs[k];
    const headMass = head.slice(0, Math.min(maxBin, capAt)).reduce((s, v) => s + v, 0);
    const cappedBins: FrequencyBin[] = [];
    for (let k = 0; k < maxBin; k++) {
      cappedBins.push({ bucket: String(k), count: k, isPlus: false, probability: Math.max(0, probs[k] ?? 0) });
    }
    const cappedPlus = capAt >= maxBin ? Math.max(0, 1 - headMass) : 0;
    cappedBins.push({ bucket: `${maxBin}+`, count: maxBin, isPlus: true, probability: cappedPlus });
    return {
      bins: cappedBins,
      reachPct: reachFrac * 100,
      avgFreq: reachFrac > 1e-9 ? deliveredMean / reachFrac : 0,
      deliveredMean,
      wastedImpressionShare,
    };
  }

  const bins: FrequencyBin[] = [];
  let belowPlusMass = 0;
  for (let k = 0; k < maxBin; k++) {
    const probability = mu <= 0 ? (k === 0 ? 1 : 0) : Math.max(0, head[k] ?? 0);
    belowPlusMass += probability;
    bins.push({ bucket: String(k), count: k, isPlus: false, probability });
  }
  bins.push({
    bucket: `${maxBin}+`,
    count: maxBin,
    isPlus: true,
    probability: mu <= 0 ? 0 : Math.max(0, 1 - belowPlusMass),
  });

  return {
    bins,
    reachPct: reachFrac * 100,
    avgFreq: reachFrac > 1e-9 ? deliveredMean / reachFrac : 0,
    deliveredMean,
    wastedImpressionShare,
  };
}

export interface IncrementalityInput {
  nExposed: number;
  nHoldout: number;
  exposedConversions: number;
  holdoutConversions: number;
  aov: number;
  spend: number;
  /** Gross margin in (0, 1]; 1 evaluates revenue payback. */
  grossMargin?: number;
}

export interface IncrementalityMetrics {
  reported: number;
  baselineScaled: number;
  incremental: number;
  liftRate: number;
  /** Counterfactual / reported (may exceed 1 when noisy holdout > exposed). */
  nonIncrementalShare: number | null;
  /** Clamped "out of every 10 reported purchases" counters for display. */
  wouldBuyAnywayPer10: number | null;
  causedByAdPer10: number | null;
  reportedRevenue: number;
  incrementalRevenue: number;
  incrementalContribution: number;
  netContribution: number;
  reportedRoas: number;
  iRoas: number;
  contributionRoas: number;
  breakEvenRoas: number;
  iCpa: number | null;
  profitable: boolean;
}

export function computeIncrementality({
  nExposed,
  nHoldout,
  exposedConversions,
  holdoutConversions,
  aov,
  spend,
  grossMargin = 1,
}: IncrementalityInput): IncrementalityMetrics {
  if (!(nExposed > 0 && nHoldout > 0) || !(spend > 0) || !(grossMargin > 0 && grossMargin <= 1)) {
    throw new RangeError('Invalid group sizes, spend, or gross margin');
  }
  const rateE = exposedConversions / nExposed;
  const rateH = holdoutConversions / nHoldout;
  const liftRate = rateE - rateH;
  const reported = exposedConversions;
  const baselineScaled = rateH * nExposed;
  const incremental = liftRate * nExposed;
  const reportedRevenue = reported * aov;
  const incrementalRevenue = incremental * aov;
  const incrementalContribution = incrementalRevenue * grossMargin;
  const nonIncrementalShare = reported > 0 ? baselineScaled / reported : null;
  const clamp10 = (v: number) => Math.min(10, Math.max(0, Math.round(v)));
  const wouldBuyAnywayPer10 = nonIncrementalShare === null ? null : clamp10(nonIncrementalShare * 10);
  // When 0 <= baseline <= reported, make the two rounded counters partition 10 exactly.
  const causedByAdPer10 =
    wouldBuyAnywayPer10 === null
      ? null
      : incremental >= 0 && incremental <= reported
        ? 10 - wouldBuyAnywayPer10
        : clamp10((incremental / reported) * 10);

  return {
    reported,
    baselineScaled,
    incremental,
    liftRate,
    nonIncrementalShare,
    wouldBuyAnywayPer10,
    causedByAdPer10,
    reportedRevenue,
    incrementalRevenue,
    incrementalContribution,
    netContribution: incrementalContribution - spend,
    reportedRoas: reportedRevenue / spend,
    iRoas: incrementalRevenue / spend,
    contributionRoas: incrementalContribution / spend,
    breakEvenRoas: 1 / grossMargin,
    iCpa: incremental > 0 ? spend / incremental : null,
    profitable: incrementalContribution >= spend,
  };
}

/** Clean tabular formatting helpers */
export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  if (n === Infinity) return '∞';
  if (!Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString('en-US');
}

export function fmtCurrency(n: number, compact = false): string {
  if (!Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (compact) {
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function fmtPct(ratio: number | null | undefined, digits = 1, signed = false): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  const val = ratio * 100;
  const prefix = signed && val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(digits)}%`;
}

export function fmtPValue(p: number): string {
  if (!Number.isFinite(p)) return '—';
  if (p < 0.0001) return '<0.0001';
  return p.toFixed(4);
}

/** Human-readable two-sided null-tail share (p-value as a percentage). */
export function fmtNoisePct(p: number): string {
  if (!Number.isFinite(p)) return '—';
  const pct = p * 100;
  if (pct < 0.01) return '<0.01%';
  if (pct < 0.1) return `${pct.toFixed(2)}%`;
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(0)}%`;
}
