// Pure statistical & marketing science math helpers

const SQRT_2PI = Math.sqrt(2 * Math.PI);

/** Standard normal probability density function */
export function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/** Error function approximation (Abramowitz & Stegun 7.1.26, max err < 1.5e-7) */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Standard normal cumulative distribution function */
export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** Inverse standard normal CDF (Peter J. Acklam rational approximation) */
export function normalInv(p: number): number {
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

  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/** Lanczos log-gamma approximation for numerically stable PMFs & Beta densities */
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

/** Beta log-PDF (returns -Infinity outside (0, 1)) */
export function betaLogPdf(x: number, alpha: number, beta: number): number {
  if (x <= 0 || x >= 1) return -Infinity;
  return (
    (alpha - 1) * Math.log(x) +
    (beta - 1) * Math.log(1 - x) -
    (logGamma(alpha) + logGamma(beta) - logGamma(alpha + beta))
  );
}

/** Box-Muller standard normal random draw */
export function sampleNormal(mean = 0, std = 1): number {
  const u1 = Math.max(Math.random(), 1e-12);
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + std * z;
}

/** Fast binomial sampler: exact Bernoulli sum for small n, clamped continuity normal for large n */
export function sampleBinomial(n: number, p: number): number {
  const clampedP = Math.min(Math.max(p, 0), 1);
  if (n <= 80) {
    let hits = 0;
    for (let i = 0; i < n; i++) {
      if (Math.random() < clampedP) hits++;
    }
    return hits;
  }
  const mean = n * clampedP;
  const std = Math.sqrt(n * clampedP * (1 - clampedP));
  return Math.round(Math.min(Math.max(sampleNormal(mean, std), 0), n));
}

export interface AbTestMetrics {
  pA: number;
  pB: number;
  convA: number;
  convB: number;
  absDiff: number;
  relLift: number;
  seUnpooled: number;
  sePooled: number;
  zScore: number;
  zCrit: number;
  pValue: number;
  ciLow: number;
  ciHigh: number;
  significant: boolean;
  power: number;
  mdeRelative: number;
  requiredSamplePerVariant: number;
  bayesianProbBBeatsA: number;
}

/** Two-proportion two-sided z-test plus weak-prior Beta(1,1) normal-approx win probability */
export function computeAbTest(
  nPerVariant: number,
  convA: number,
  convB: number,
  alpha: number,
  truePAForPower?: number,
  truePBForPower?: number
): AbTestMetrics {
  const n = Math.max(10, Math.round(nPerVariant));
  const pA = Math.min(Math.max(convA / n, 0), 1);
  const pB = Math.min(Math.max(convB / n, 0), 1);
  const absDiff = pB - pA;
  const relLift = pA > 0 ? absDiff / pA : 0;

  const pPool = Math.min(Math.max((convA + convB) / (2 * n), 1e-9), 1 - 1e-9);
  const sePooled = Math.sqrt((2 * pPool * (1 - pPool)) / n);
  const seUnpooled = Math.max(
    Math.sqrt((pA * (1 - pA) + pB * (1 - pB)) / n),
    1e-9
  );

  const zScore = sePooled > 0 ? absDiff / sePooled : 0;
  const zCrit = normalInv(1 - alpha / 2);
  const pValue = Math.min(1, Math.max(0, 2 * (1 - normalCdf(Math.abs(zScore)))));
  const ciLow = absDiff - zCrit * seUnpooled;
  const ciHigh = absDiff + zCrit * seUnpooled;
  const significant = pValue < alpha;

  // Power calculation at designated underlying rates (two-sided)
  const baseA = truePAForPower ?? pA;
  const baseB = truePBForPower ?? pB;
  const pPoolPower = (baseA + baseB) / 2;
  const seNull = Math.max(Math.sqrt((2 * pPoolPower * (1 - pPoolPower)) / n), 1e-9);
  const seAlt = Math.max(
    Math.sqrt((baseA * (1 - baseA) + baseB * (1 - baseB)) / n),
    1e-9
  );
  const effect = Math.abs(baseB - baseA);
  const power =
    effect < 1e-9
      ? alpha
      : 1 - normalCdf((zCrit * seNull - effect) / seAlt) + normalCdf((-zCrit * seNull - effect) / seAlt);

  // Minimum detectable relative lift at 80% power
  const zBeta = normalInv(0.8);
  const mdeAbs = (zCrit + zBeta) * Math.sqrt((2 * baseA * (1 - baseA)) / n);
  const mdeRelative = baseA > 0 ? mdeAbs / baseA : 0;

  // Required sample per variant for 80% power on current effect
  const requiredSamplePerVariant =
    effect < 1e-5
      ? Infinity
      : Math.ceil(
          Math.pow(
            zCrit * Math.sqrt(2 * pPoolPower * (1 - pPoolPower)) +
              zBeta * Math.sqrt(baseA * (1 - baseA) + baseB * (1 - baseB)),
            2
          ) /
            (effect * effect)
        );

  // Bayesian P(theta_B > theta_A | data) with uniform Beta(1, 1) priors
  const a1 = convA + 1;
  const b1 = n - convA + 1;
  const a2 = convB + 1;
  const b2 = n - convB + 1;
  const mu1 = a1 / (a1 + b1);
  const mu2 = a2 / (a2 + b2);
  const var1 = (a1 * b1) / (Math.pow(a1 + b1, 2) * (a1 + b1 + 1));
  const var2 = (a2 * b2) / (Math.pow(a2 + b2, 2) * (a2 + b2 + 1));
  const bayesianProbBBeatsA = normalCdf((mu2 - mu1) / Math.sqrt(var1 + var2));

  return {
    pA,
    pB,
    convA,
    convB,
    absDiff,
    relLift,
    seUnpooled,
    sePooled,
    zScore,
    zCrit,
    pValue,
    ciLow,
    ciHigh,
    significant,
    power: Math.min(1, Math.max(0, power)),
    mdeRelative,
    requiredSamplePerVariant,
    bayesianProbBBeatsA,
  };
}

/** Geometric adstock transformation: a_t = s_t + lambda * a_{t-1} */
export function computeGeometricAdstock(spends: number[], lambda: number): number[] {
  const result: number[] = [];
  let prev = 0;
  for (const spend of spends) {
    const active = spend + lambda * prev;
    result.push(active);
    prev = active;
  }
  return result;
}

/** Hill saturation response curve: V_max * x^S / (x^S + K^S) */
export function hillResponse(x: number, halfPointK: number, shapeS: number, vMax: number): number {
  if (x <= 0) return 0;
  const xs = Math.pow(x, shapeS);
  const ks = Math.pow(halfPointK, shapeS);
  return (vMax * xs) / (xs + ks);
}

/** Exact first derivative of Hill curve = Marginal ROAS at spend x */
export function hillDerivative(x: number, halfPointK: number, shapeS: number, vMax: number): number {
  const safeX = Math.max(x, 0.05);
  const xs = Math.pow(safeX, shapeS);
  const ks = Math.pow(halfPointK, shapeS);
  const denom = xs + ks;
  return (vMax * shapeS * ks * Math.pow(safeX, shapeS - 1)) / (denom * denom);
}

/** Inflection point of Hill S-curve (returns null when S <= 1, purely concave) */
export function hillInflectionPoint(halfPointK: number, shapeS: number): number | null {
  if (shapeS <= 1.001) return null;
  return halfPointK * Math.pow((shapeS - 1) / (shapeS + 1), 1 / shapeS);
}

export interface FrequencyBin {
  bucket: string;
  count: number;
  isPlus: boolean;
  probability: number;
}

/**
 * Exposure PMF using Poisson (when dispersion is very high) or Negative Binomial
 * (Metheringham-style heterogeneous media exposure model).
 * Exact mean = grp / 100.
 */
export function exposurePmf(k: number, meanExposures: number, dispersionR: number): number {
  if (meanExposures <= 0) return k === 0 ? 1 : 0;
  if (dispersionR >= 45) {
    const logP = -meanExposures + k * Math.log(meanExposures) - logGamma(k + 1);
    return Math.exp(logP);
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

export function computeFrequencyDistribution(
  grp: number,
  dispersionR: number,
  maxBin = 12,
  capAt?: number
): {
  bins: FrequencyBin[];
  reachPct: number;
  avgFreq: number;
  wastedImpressionShare: number;
} {
  const mu = grp / 100;
  const maxEval = 48;
  const rawProbs: number[] = [];
  for (let k = 0; k <= maxEval; k++) {
    rawProbs.push(exposurePmf(k, mu, dispersionR));
  }

  let probs = [...rawProbs];
  let wastedImpressionShare = 0;

  if (capAt !== undefined && capAt >= 1) {
    // Reallocate 75% of impressions clipped beyond capAt to simulate realistic capped auction reach lift
    let excessImpressions = 0;
    let clippedTailMass = 0;
    for (let k = capAt + 1; k <= maxEval; k++) {
      excessImpressions += (k - capAt) * probs[k];
      clippedTailMass += probs[k];
      probs[k] = 0;
    }
    probs[capAt] += clippedTailMass;

    // Account for ~25% CPM efficiency loss when strictly enforcing caps in ad auctions
    let pool = excessImpressions * 0.75;
    for (let pass = 0; pass < capAt && pool > 1e-6; pass++) {
      let eligible = 0;
      for (let k = 0; k < capAt; k++) eligible += probs[k];
      if (eligible <= 1e-9) break;
      const moveRatio = Math.min(1, pool / eligible);
      const next = [...probs];
      for (let k = capAt - 1; k >= 0; k--) {
        const shifted = probs[k] * moveRatio;
        next[k] -= shifted;
        next[k + 1] += shifted;
      }
      probs = next;
      pool -= eligible * moveRatio;
    }
    wastedImpressionShare = mu > 0 ? excessImpressions / mu : 0;
  }

  const bins: FrequencyBin[] = [];
  let sumUpToMaxMinusOne = 0;
  for (let k = 0; k < maxBin; k++) {
    bins.push({
      bucket: String(k),
      count: k,
      isPlus: false,
      probability: probs[k] ?? 0,
    });
    sumUpToMaxMinusOne += probs[k] ?? 0;
  }
  bins.push({
    bucket: `${maxBin}+`,
    count: maxBin,
    isPlus: true,
    probability: Math.max(0, 1 - sumUpToMaxMinusOne),
  });

  const pZero = probs[0] ?? 1;
  const reachFrac = Math.max(0, 1 - pZero);
  let deliveredMean = 0;
  for (let k = 1; k <= maxEval; k++) {
    deliveredMean += k * (probs[k] ?? 0);
  }
  const avgFreq = reachFrac > 1e-6 ? deliveredMean / reachFrac : 0;

  return {
    bins,
    reachPct: reachFrac * 100,
    avgFreq,
    wastedImpressionShare,
  };
}

/** Clean tabular formatting helpers */
export function fmtInt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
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

export function fmtPct(ratio: number, digits = 1, signed = false): string {
  if (!Number.isFinite(ratio)) return '—';
  const val = ratio * 100;
  const prefix = signed && val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(digits)}%`;
}

export function fmtPValue(p: number): string {
  if (p < 0.0001) return '< 0.0001';
  if (p < 0.01) return p.toFixed(4);
  return p.toFixed(3);
}
