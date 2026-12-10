import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../utils/rng';
import {
  adstockHalfLife,
  computeAbDesign,
  computeAbTest,
  computeFrequencyDistribution,
  computeGeometricAdstock,
  computeIncrementality,
  exposurePmf,
  fmtCurrency,
  fmtInt,
  fmtNoisePct,
  fmtPct,
  fmtPValue,
  hillDerivative,
  hillIncrement,
  hillInflectionPoint,
  hillResponse,
  newcombeDiffInterval,
  normalCdf,
  normalInv,
  normalSf,
  sampleBinomial,
  twoSidedNormalP,
  wilsonInterval,
} from '../utils/stats';
import { AD_PLANS, PLAN_TOTAL_UNITS, SPEND_UNIT_K, WEEKS } from '../utils/plans';

describe('normal distribution helpers', () => {
  it('keeps far-tail two-sided p-values positive without 1 - CDF cancellation', () => {
    expect(twoSidedNormalP(0)).toBeCloseTo(1, 6);
    expect(twoSidedNormalP(1.95996398454)).toBeCloseTo(0.05, 5);
    expect(twoSidedNormalP(8)).toBeGreaterThan(0);
    expect(twoSidedNormalP(8) / 1.24419211485e-15).toBeCloseTo(1, 6);
    expect(twoSidedNormalP(12)).toBeGreaterThan(0);
    expect(normalSf(8) / 6.22096057427e-16).toBeCloseTo(1, 6);
    expect(normalCdf(-8)).toBeCloseTo(normalSf(8), 20);
  });

  it('round-trips normalInv(normalCdf(z)) accurately', () => {
    for (const z of [-3.5, -1.96, -0.5, 0, 0.25, 1.645, 2.576, 3.5]) {
      expect(normalInv(normalCdf(z))).toBeCloseTo(z, 6);
    }
    expect(normalInv(0.975)).toBeCloseTo(1.95996398454, 6);
    expect(normalInv(0.8)).toBeCloseTo(0.84162123357, 6);
  });
});

describe('score intervals & A/B inference', () => {
  const z95 = normalInv(0.975);

  it('matches known Wilson fixtures and contains p at 0 and 1', () => {
    const [lo0, hi0] = wilsonInterval(0, 100, z95);
    expect(lo0).toBe(0);
    expect(hi0).toBeCloseTo(0.0369935, 6);
    const [lo1, hi1] = wilsonInterval(1, 100, z95);
    expect(hi1).toBe(1);
    expect(lo1).toBeCloseTo(1 - 0.0369935, 6);
  });

  it('Newcombe CI does not collapse at 0/0 or n/n', () => {
    const [lo, hi] = newcombeDiffInterval(0, 0, 100, 100, z95);
    expect(lo).toBeCloseTo(-0.0369935, 6);
    expect(hi).toBeCloseTo(0.0369935, 6);
    const [loFull, hiFull] = newcombeDiffInterval(1, 1, 100, 100, z95);
    expect(hiFull - loFull).toBeGreaterThan(0.05);
  });

  it('matches the pooled z-test fixture and leaves relative lift null at zero control', () => {
    const res = computeAbTest(3500, 122, 156, 0.05, 0.04, 0.046);
    expect(res.zScore).toBeCloseTo(2.0809, 3);
    expect(res.pValue).toBeCloseTo(0.03744, 5);
    expect(res.significant).toBe(true);
    expect(res.ciLevel).toBeCloseTo(0.95);
    expect(res.ciLow).toBeLessThan(res.absDiff);
    expect(res.ciHigh).toBeGreaterThan(res.absDiff);

    const zeroControl = computeAbTest(100, 0, 3, 0.05);
    expect(zeroControl.relLift).toBeNull();
    expect(Number.isFinite(zeroControl.pValue)).toBe(true);

    const allZero = computeAbTest(100, 0, 0, 0.05);
    expect(allZero.pValue).toBe(1);
    expect(allZero.ciHigh - allZero.ciLow).toBeGreaterThan(0.05);
  });

  it('widens CI and tracks ciLevel when alpha changes', () => {
    const at10 = computeAbTest(1000, 40, 56, 0.10);
    const at01 = computeAbTest(1000, 40, 56, 0.01);
    expect(at10.significant).toBe(true);
    expect(at01.significant).toBe(false);
    expect(at01.ciHigh - at01.ciLow).toBeGreaterThan(at10.ciHigh - at10.ciLow);
    expect(at01.ciLevel).toBeCloseTo(0.99);
  });

  it('computes power and required n from planning rates, not noisy observed counts', () => {
    const lucky = computeAbTest(3500, 110, 175, 0.05, 0.04, 0.046);
    const unlucky = computeAbTest(3500, 150, 145, 0.05, 0.04, 0.046);
    expect(lucky.power).toBeCloseTo(0.2356, 3);
    expect(unlucky.power).toBeCloseTo(lucky.power, 12);
    expect(lucky.requiredSamplePerVariant).toBe(17_943);
    expect(unlucky.requiredSamplePerVariant).toBe(17_943);

    const design = computeAbDesign(lucky.requiredSamplePerVariant!, 0.04, 0.046);
    expect(design.power).toBeGreaterThanOrEqual(0.8);
  });

  it('returns alpha power and null required n for an A/A world', () => {
    const aa = computeAbDesign(3500, 0.04, 0.04, 0.05);
    expect(aa.power).toBeCloseTo(0.05, 10);
    expect(aa.requiredSamplePerVariant).toBeNull();
    const viaTest = computeAbTest(2000, 120, 126, 0.01, 0.06, 0.06);
    expect(viaTest.power).toBeCloseTo(0.01, 10);
    expect(viaTest.requiredSamplePerVariant).toBeNull();
  });
});

describe('exact binomial sampler', () => {
  it('respects bounds and deterministic seeded streams', () => {
    expect(sampleBinomial(0, 0.5)).toBe(0);
    expect(sampleBinomial(500, 0)).toBe(0);
    expect(sampleBinomial(500, 1)).toBe(500);
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      const v = sampleBinomial(400, 0.08, a);
      expect(v).toBe(sampleBinomial(400, 0.08, b));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(400);
    }
  });

  it('preserves small-p boundary mass instead of clamping a normal draw to zero', () => {
    // Old sampler used Normal(10, 3.15) clamped at 0 -> ~0.07% clamped + rounding mass at zero,
    // while true Binomial(1000, 0.01) has P(X=0) = 0.99^1000 ≈ 4.3e-5.
    const rng = mulberry32(101);
    const draws = 12_000;
    let zeros = 0;
    let sum = 0;
    let sumSq = 0;
    let sumCube = 0;
    for (let i = 0; i < draws; i++) {
      const x = sampleBinomial(1000, 0.01, rng);
      if (x === 0) zeros++;
      sum += x;
      sumSq += x * x;
      sumCube += x * x * x;
    }
    const mean = sum / draws;
    const variance = sumSq / draws - mean * mean;
    const skew = (sumCube / draws - 3 * mean * variance - mean ** 3) / variance ** 1.5;
    expect(zeros / draws).toBeLessThan(0.002); // normal-clamped sampler fails here
    expect(mean).toBeCloseTo(10, 0);
    expect(Math.abs(mean - 10)).toBeLessThan(0.15);
    expect(Math.abs(variance - 9.9)).toBeLessThan(0.45);
    expect(skew).toBeGreaterThan(0.18); // true (1 - 2p)/sqrt(npq) ≈ 0.312; normal has ~0
  });

  it('matches Binomial(n, p) moments for large p through symmetry', () => {
    const rng = mulberry32(55);
    const n = 2000;
    const p = 0.92;
    const values = Array.from({ length: 8_000 }, () => sampleBinomial(n, p, rng));
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
    expect(Math.abs(mean - n * p)).toBeLessThan(0.6);
    expect(Math.abs(variance - n * p * (1 - p))).toBeLessThan(3.5);
  });
});

describe('adstock & Hill response', () => {
  it('computes impulse decay, steady state, and half-life', () => {
    expect(computeGeometricAdstock([1, 0, 0, 0], 0.5)).toEqual([1, 0.5, 0.25, 0.125]);
    const steady = computeGeometricAdstock(Array(60).fill(2), 0.5);
    expect(steady[steady.length - 1]).toBeCloseTo(4, 10);
    expect(adstockHalfLife(0.5)).toBeCloseTo(1, 12);
    expect(adstockHalfLife(0.25)).toBeCloseTo(0.5, 12);
    expect(() => computeGeometricAdstock([1], 1)).toThrow(RangeError);
    expect(() => computeGeometricAdstock([-1], 0.5)).toThrow(RangeError);
  });

  it('gives every built-in schedule 16 weeks and the same $160k budget', () => {
    expect(AD_PLANS).toHaveLength(3);
    for (const plan of AD_PLANS) {
      expect(plan.spend).toHaveLength(WEEKS);
      expect(plan.spend.reduce((s, v) => s + v, 0)).toBe(PLAN_TOTAL_UNITS);
      expect(plan.spend.reduce((s, v) => s + v, 0) * SPEND_UNIT_K).toBe(160);
    }
  });

  it('matches exact derivative by finite differences and handles x = 0 by shape', () => {
    for (const s of [0.8, 1, 1.6, 1.8, 2.5]) {
      for (const x of [0.5, 1.5, 3, 6]) {
        const eps = 1e-6;
        const fd = (hillResponse(x + eps, 3, s, 100) - hillResponse(x - eps, 3, s, 100)) / (2 * eps);
        expect(hillDerivative(x, 3, s, 100)).toBeCloseTo(fd, 5);
      }
    }
    expect(hillDerivative(0, 3, 1.8, 100)).toBe(0);
    expect(hillDerivative(0, 3, 1, 100)).toBeCloseTo(100 / 3, 10);
    expect(hillDerivative(0, 3, 0.8, 100)).toBe(Infinity);
    expect(hillResponse(3, 3, 1.8, 100)).toBeCloseTo(50, 10);
  });

  it('marks inflection only for S > 1 and separates rising from falling increments', () => {
    expect(hillInflectionPoint(3, 1)).toBeNull();
    expect(hillInflectionPoint(3, 1.001)).not.toBeNull();
    const inflect = hillInflectionPoint(3, 1.8)!;
    expect(inflect).toBeCloseTo(1.49577, 4);
    const first = hillIncrement(0, 3, 1.8, 100);
    const second = hillIncrement(1, 3, 1.8, 100);
    expect(first).toBeCloseTo(12.16, 1);
    expect(second).toBeCloseTo(20.36, 1);
    expect(second).toBeGreaterThan(first);
    expect(hillIncrement(7, 3, 1.8, 100)).toBeLessThan(hillIncrement(3, 3, 1.8, 100));
  });
});

describe('reach & negative binomial frequency distribution', () => {
  it('keeps exact uncapped mean at high GRPs instead of truncating at k=48', () => {
    for (const grp of [100, 400, 1000]) {
      const dist = computeFrequencyDistribution(grp, 0.12, 12);
      const mu = grp / 100;
      const p0 = Math.pow(0.12 / (0.12 + mu), 0.12);
      expect(dist.reachPct).toBeCloseTo((1 - p0) * 100, 8);
      expect(dist.deliveredMean).toBeCloseTo(mu, 10);
      expect(dist.avgFreq).toBeCloseTo(mu / (1 - p0), 8);
      const mass = dist.bins.reduce((s, b) => s + b.probability, 0);
      expect(mass).toBeCloseTo(1, 10);
    }
    const poisson = computeFrequencyDistribution(100, 50, 12);
    expect(poisson.reachPct).toBeCloseTo((1 - Math.exp(-1)) * 100, 8);
    expect(poisson.avgFreq).toBeCloseTo(1 / (1 - Math.exp(-1)), 8);
  });

  it('keeps capped delivered mean and unplaced share consistent with purchased GRPs', () => {
    const dist = computeFrequencyDistribution(400, 0.12, 12, 4, 0.25);
    expect(dist.deliveredMean / 4 + dist.wastedImpressionShare).toBeCloseTo(1, 8);
    expect(dist.wastedImpressionShare).toBeGreaterThan(0);
    expect(dist.wastedImpressionShare).toBeLessThan(1);
    expect(dist.bins.reduce((s, b) => s + b.probability, 0)).toBeCloseTo(1, 10);
    const pmfSum = Array.from({ length: 10 }, (_, k) => exposurePmf(k, 4, 0.12)).reduce((s, v) => s + v, 0);
    expect(pmfSum).toBeLessThan(1);
  });
});

describe('incrementality economics', () => {
  it('separates baseline from caused conversions and applies gross-margin break-even', () => {
    const m = computeIncrementality({
      nExposed: 18_000,
      nHoldout: 2_000,
      exposedConversions: 630,
      holdoutConversions: 60,
      aov: 60,
      spend: 10_000,
      grossMargin: 0.6,
    });
    expect(m.baselineScaled).toBeCloseTo(540);
    expect(m.incremental).toBeCloseTo(90);
    expect(m.nonIncrementalShare).toBeCloseTo(6 / 7, 10);
    expect(m.wouldBuyAnywayPer10).toBe(9);
    expect(m.causedByAdPer10).toBe(1);
    expect(m.reportedRoas).toBeCloseTo(3.78);
    expect(m.iRoas).toBeCloseTo(0.54);
    expect(m.contributionRoas).toBeCloseTo(0.324);
    expect(m.breakEvenRoas).toBeCloseTo(1 / 0.6, 10);
    expect(m.profitable).toBe(false);
  });

  it('clamps per-10 display counters under negative noise and handles zero reported', () => {
    const noisy = computeIncrementality({
      nExposed: 40,
      nHoldout: 40,
      exposedConversions: 4,
      holdoutConversions: 9,
      aov: 40,
      spend: 200,
      grossMargin: 0.5,
    });
    expect(noisy.incremental).toBe(-5);
    expect(noisy.wouldBuyAnywayPer10).toBe(10);
    expect(noisy.causedByAdPer10).toBe(0);
    expect(noisy.iCpa).toBeNull();
    expect(noisy.nonIncrementalShare).toBeCloseTo(2.25); // unclamped diagnostic ratio stays available
    expect(noisy.iRoas).toBeLessThan(0);

    const zero = computeIncrementality({
      nExposed: 40,
      nHoldout: 40,
      exposedConversions: 0,
      holdoutConversions: 0,
      aov: 40,
      spend: 200,
      grossMargin: 0.5,
    });
    expect(zero.wouldBuyAnywayPer10).toBeNull();
    expect(zero.causedByAdPer10).toBeNull();
  });
});

describe('formatters', () => {
  it('format signs, compact currency, p-values, and non-finite values safely', () => {
    expect(fmtCurrency(-4600, true)).toBe('-$4.6k');
    expect(fmtCurrency(-80)).toBe('-$80');
    expect(fmtCurrency(NaN)).toBe('—');
    expect(fmtInt(null)).toBe('—');
    expect(fmtInt(17_943)).toBe('17,943');
    expect(fmtPct(null)).toBe('—');
    expect(fmtPct(0.279, 1, true)).toBe('+27.9%');
    expect(fmtPValue(0.00001)).toBe('<0.0001');
    expect(fmtPValue(0.03744)).toBe('0.0374');
    expect(fmtNoisePct(0.000001)).toBe('<0.01%');
    expect(fmtNoisePct(0.03744)).toBe('3.7%');
  });
});
