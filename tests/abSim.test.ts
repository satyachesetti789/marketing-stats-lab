import { describe, expect, it } from 'vitest';
import { AB_PRESETS, drawVisitorPairs, simulateAaTrials } from '../utils/abSim';
import { computeAbDesign } from '../utils/stats';

describe('A/B presets & pure visitor streams', () => {
  it('pairs Underpowered and Well-powered at identical true rates with n as the only difference', () => {
    const under = AB_PRESETS.find((p) => p.id === 'under')!;
    const well = AB_PRESETS.find((p) => p.id === 'well')!;
    expect(under.rateA).toBe(well.rateA);
    expect(under.lift).toBe(well.lift);
    expect(well.n).toBeGreaterThan(under.n);

    const pA = under.rateA / 100;
    const pB = pA * (1 + under.lift / 100);
    const underDesign = computeAbDesign(under.n, pA, pB);
    const wellDesign = computeAbDesign(well.n, pA, pB);
    expect(underDesign.power).toBeLessThan(0.5);
    expect(wellDesign.power).toBeGreaterThanOrEqual(0.8);
  });

  it('replays index-addressable batches identically and composes across chunk boundaries', () => {
    const whole = drawVisitorPairs(42, 0, 500, 0.06, 0.075);
    const chunked = [...drawVisitorPairs(42, 0, 137, 0.06, 0.075), ...drawVisitorPairs(42, 137, 363, 0.06, 0.075)];
    expect(chunked).toEqual(whole);
    expect(drawVisitorPairs(42, 137, 363, 0.06, 0.075)).toEqual(whole.slice(137));
    const differentRun = drawVisitorPairs(43, 0, 500, 0.06, 0.075);
    expect(differentRun).not.toEqual(whole);
  });

  it('calibrates A/A false positives near alpha over 1,000 seeded null trials', () => {
    for (const alpha of [0.05, 0.01]) {
      const flags = simulateAaTrials(9001, 800, 0.06, alpha, 1000);
      const fpr = flags.filter(Boolean).length / flags.length;
      expect(Math.abs(fpr - alpha)).toBeLessThan(Math.max(0.015, alpha * 1.5));
    }
  });
});
