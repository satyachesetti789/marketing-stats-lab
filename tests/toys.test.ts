import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../utils/rng';
import {
  dispersionFromSkew,
  emptyReachState,
  gammaSample,
  makeKidWeights,
  pickWeighted,
  stepReachDelivery,
} from '../utils/toys';

describe('gammaSample (Marsaglia–Tsang)', () => {
  it.each([0.12, 0.5, 1, 2, 8, 30])('recovers unit-scale mean and variance for shape %s', (shape) => {
    const rng = mulberry32(2026);
    const count = 20_000;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < count; i++) {
      const x = gammaSample(shape, rng);
      expect(x).toBeGreaterThanOrEqual(0);
      sum += x;
      sumSq += x * x;
    }
    const mean = sum / count;
    const variance = sumSq / count - mean * mean;
    expect(Math.abs(mean - shape)).toBeLessThan(Math.max(0.03, shape * 0.04));
    expect(Math.abs(variance - shape)).toBeLessThan(Math.max(0.06, shape * 0.09));
  });

  it('is deterministic for a seeded stream', () => {
    const a = mulberry32(9);
    const b = mulberry32(9);
    for (let i = 0; i < 50; i++) expect(gammaSample(0.3, a)).toBe(gammaSample(0.3, b));
  });
});

describe('audience weights & skew mapping', () => {
  it('clamps skew, normalizes weights, and increases concentration with heavy slider', () => {
    expect(dispersionFromSkew(-20)).toBeCloseTo(50, 10);
    expect(dispersionFromSkew(140)).toBeCloseTo(0.12, 10);
    expect(dispersionFromSkew(50)).toBeLessThan(dispersionFromSkew(10));

    const even = makeKidWeights(dispersionFromSkew(0), mulberry32(3));
    const moderate = makeKidWeights(dispersionFromSkew(30), mulberry32(3));
    const heavy = makeKidWeights(dispersionFromSkew(100), mulberry32(3));
    for (const w of [even, moderate, heavy]) {
      expect(w).toHaveLength(100);
      expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    }
    expect(Math.max(...heavy)).toBeGreaterThan(Math.max(...moderate));
    expect(Math.max(...moderate)).toBeGreaterThan(Math.max(...even));

    const zeroWeights = [0, 0, 2, 0];
    for (let i = 0; i < 20; i++) expect(pickWeighted(zeroWeights, mulberry32(i))).toBe(2);
  });
});

describe('stepReachDelivery (pure StrictMode-safe simulation)', () => {
  const weights = makeKidWeights(dispersionFromSkew(90), mulberry32(42));

  it('is pure: replaying the same state transition yields identical output', () => {
    const start = emptyReachState(100);
    const options = { weights, capOn: true, capN: 4, heavy: 90, audienceSeed: 77 };
    const first = stepReachDelivery(start, 150, options);
    const replay = stepReachDelivery(start, 150, options);
    expect(replay).toEqual(first);
    expect(start.attempted).toBe(0); // input not mutated
  });

  it('preserves placed + wasted = attempted, enforces the cap, and is batch-composable', () => {
    const options = { weights, capOn: true, capN: 3, heavy: 90, audienceSeed: 19 };
    const once = stepReachDelivery(emptyReachState(100), 400, options).state;
    expect(once.placed + once.wasted).toBe(once.attempted);
    expect(once.attempted).toBe(400);
    expect(Math.max(...once.seen)).toBeLessThanOrEqual(3);
    expect(once.wasted).toBeGreaterThan(0);

    let streamed = emptyReachState(100);
    for (let i = 0; i < 40; i++) streamed = stepReachDelivery(streamed, 10, options).state;
    expect(streamed).toEqual(once);
  });

  it('places every attempt when uncapped', () => {
    const res = stepReachDelivery(emptyReachState(100), 250, {
      weights,
      capOn: false,
      capN: 4,
      heavy: 90,
      audienceSeed: 5,
    }).state;
    expect(res.wasted).toBe(0);
    expect(res.placed).toBe(250);
  });
});
