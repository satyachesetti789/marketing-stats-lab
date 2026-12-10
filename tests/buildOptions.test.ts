import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { BUILD_OPTIONS, rankBuildOptions } from '../data/buildOptions';
import { computeGeometricAdstock, hillDerivative, hillResponse } from '../utils/stats';

describe('build option recommender', () => {
  it('ranks every option with bounded match percentages and no NaNs', () => {
    for (const skill of ['nocode', 'python', 'web', 'pro'] as const) {
      for (const goal of ['intuition', 'datasets', 'portfolio', 'team'] as const) {
        for (const time of ['weekend', 'month', 'ongoing'] as const) {
          const ranked = rankBuildOptions(skill, goal, time);
          expect(ranked).toHaveLength(BUILD_OPTIONS.length);
          for (let i = 0; i < ranked.length; i++) {
            expect(ranked[i].matchPct).toBeGreaterThanOrEqual(0);
            expect(ranked[i].matchPct).toBeLessThanOrEqual(100);
            if (i > 0) expect(ranked[i - 1].matchPct).toBeGreaterThanOrEqual(ranked[i].matchPct);
          }
        }
      }
    }
    expect(rankBuildOptions('web', 'portfolio', 'month')[0].option.id).toBe('react-explorable');
    expect(rankBuildOptions('nocode', 'intuition', 'weekend')[0].option.id).toBe('spreadsheet-sandbox');
  });

  it('uses root-layout paths (no nonexistent src/ references in filenames or steps)', () => {
    const react = BUILD_OPTIONS.find((o) => o.id === 'react-explorable')!;
    expect(react.codeFilename.startsWith('src/')).toBe(false);
    for (const step of react.steps) {
      expect(step.title).not.toContain('src/');
      expect(step.detail).not.toContain('src/');
    }
  });
});

describe('starter templates', () => {
  it('TypeScript starter compiles cleanly and agrees with utils/stats.ts at runtime', () => {
    const react = BUILD_OPTIONS.find((o) => o.id === 'react-explorable')!;
    const transpiled = ts.transpileModule(react.starterCode, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022, strict: true },
      reportDiagnostics: true,
    });
    expect(transpiled.diagnostics ?? []).toHaveLength(0);
    const url = `data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`;
    return import(/* @vite-ignore */ url).then((mod: {
      geometricAdstock: (x: readonly number[], l: number) => number[];
      hillMetrics: (x: number, k: number, s: number, v: number) => { revenue: number; avgRoas: number; mRoas: number };
    }) => {
      expect(mod.geometricAdstock([2, 0, 2], 0.5)).toEqual(computeGeometricAdstock([2, 0, 2], 0.5));
      for (const x of [0, 1, 3, 7]) {
        const m = mod.hillMetrics(x, 3, 1.8, 100);
        expect(m.revenue).toBeCloseTo(hillResponse(x, 3, 1.8, 100), 10);
        expect(m.mRoas).toBeCloseTo(hillDerivative(x, 3, 1.8, 100), 10);
      }
      expect(mod.hillMetrics(0, 3, 0.8, 100).mRoas).toBe(Infinity);
    });
  });

  it('spreadsheet template uses concrete cell refs, valid formulas, and no // comments', () => {
    const sheet = BUILD_OPTIONS.find((o) => o.id === 'spreadsheet-sandbox')!;
    expect(sheet.starterCode).not.toContain('//');
    const formulaLines = sheet.starterCode
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^[A-Z]+\d+\s/.test(line));
    expect(formulaLines.length).toBeGreaterThanOrEqual(10);
    for (const line of formulaLines) {
      const eq = line.indexOf('=');
      expect(eq).toBeGreaterThan(0);
      const formula = line.slice(eq);
      // Formula body up to any [fill ...] hint contains no symbolic pA/pPool/Z_Score names.
      const body = formula.split('[')[0];
      expect(body).not.toMatch(/\bpA\b|\bpB\b|\bpPool\b|\bZ_Score\b/);
    }
    // Python tab previously evaluated a z-test on true rates instead of simulated counts.
    const py = BUILD_OPTIONS.find((o) => o.id === 'streamlit-marimo')!;
    expect(py.starterCode).toContain('rng.binomial(n, p_a)');
    expect(py.starterCode).toContain('norm.sf(abs(z))');
    expect(py.starterCode).not.toContain('z = (p_b - p_a) / se');
  });
});
