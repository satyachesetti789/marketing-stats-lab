import { describe, expect, it } from 'vitest';
import { simulateHoldout } from '../utils/holdoutSim';

describe('simulateHoldout', () => {
  it('is deterministic per seed and sensitive to re-runs', () => {
    const a = simulateHoldout(30, 15, 7, 40);
    const b = simulateHoldout(30, 15, 7, 40);
    const c = simulateHoldout(30, 15, 8, 40);
    expect(a).toEqual(b);
    expect(c).not.toEqual(a);
    expect(a.expBuy).toHaveLength(40);
    expect(a.holdBuy).toHaveLength(40);
  });

  it('never lets a non-intender buy in holdout, and lets every intender buy', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const d = simulateHoldout(45, 20, seed, 60);
      for (let i = 0; i < 60; i++) {
        expect(d.holdBuy[i]).toBe(d.holdIntent[i]);
        if (d.expIntent[i]) expect(d.expBuy[i]).toBe(true);
      }
    }
  });

  it('recovers p_exp = p_base + (1 - p_base) * p_lift over a large audience', () => {
    const base = 25;
    const lift = 20;
    const d = simulateHoldout(base, lift, 99, 20_000);
    const expRate = d.expBuy.filter(Boolean).length / 20_000;
    const holdRate = d.holdBuy.filter(Boolean).length / 20_000;
    const expectedExp = 0.25 + 0.75 * 0.2;
    expect(Math.abs(expRate - expectedExp)).toBeLessThan(0.015);
    expect(Math.abs(holdRate - 0.25)).toBeLessThan(0.015);
  });

  it('handles boundary rates exactly', () => {
    const zero = simulateHoldout(0, 0, 3, 100);
    expect(zero.expBuy.some(Boolean)).toBe(false);
    expect(zero.holdBuy.some(Boolean)).toBe(false);
    const full = simulateHoldout(100, 0, 3, 100);
    expect(full.expBuy.every(Boolean)).toBe(true);
    expect(full.holdBuy.every(Boolean)).toBe(true);
    const persuaded = simulateHoldout(0, 100, 3, 100);
    expect(persuaded.expBuy.every(Boolean)).toBe(true);
    expect(persuaded.holdBuy.some(Boolean)).toBe(false);
  });
});
