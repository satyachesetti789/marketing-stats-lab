import { useEffect, useMemo, useState } from 'react';
import { mulberry32, streamSeed } from '../utils/rng';
import { computeAbTest, fmtInt, fmtNoisePct, sampleBinomial } from '../utils/stats';
import { PersonDot } from './kit';

const TRUE_A = 0.22;
const TRUE_B = 0.29;
const BATCH = 4;
const MAX_N = 240;

interface HeroState {
  n: number;
  convA: number;
  convB: number;
  cycle: number;
}

/** Pure state transition: deterministic per (cycle, batchIndex), safe under React StrictMode. */
export function stepHeroDemo(prev: HeroState): HeroState {
  if (prev.n + BATCH > MAX_N) return { n: 0, convA: 0, convB: 0, cycle: prev.cycle + 1 };
  const batchIndex = prev.n / BATCH;
  const rngA = mulberry32(streamSeed(101 + prev.cycle * 977, batchIndex * 2));
  const rngB = mulberry32(streamSeed(101 + prev.cycle * 977, batchIndex * 2 + 1));
  return {
    ...prev,
    n: prev.n + BATCH,
    convA: prev.convA + sampleBinomial(BATCH, TRUE_A, rngA),
    convB: prev.convB + sampleBinomial(BATCH, TRUE_B, rngB),
  };
}

/** A tiny live A/B test that loops forever — the hero visual for the home page. */
export function HeroDemo() {
  const [state, setState] = useState<HeroState>({ n: 0, convA: 0, convB: 0, cycle: 0 });
  const { n, convA, convB } = state;

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      // Show one complete, static comparison instead of animating endlessly.
      let settled: HeroState = { n: 0, convA: 0, convB: 0, cycle: 0 };
      while (settled.n < MAX_N) settled = stepHeroDemo(settled);
      const frame = window.requestAnimationFrame(() => setState(settled));
      return () => window.cancelAnimationFrame(frame);
    }
    const t = window.setInterval(() => setState(stepHeroDemo), 90);
    return () => window.clearInterval(t);
  }, []);

  const ready = n >= 20;
  const test = useMemo(
    () => (ready ? computeAbTest(n, convA, convB, 0.05, TRUE_A, TRUE_B) : null),
    [ready, n, convA, convB]
  );

  const row = (label: string, color: string, conv: number) => {
    const rate = n ? conv / n : 0;
    return (
      <div>
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-[13px] font-semibold text-ink">{label}</span>
          <span className="font-mono text-[12.5px] text-inkmute tabular-nums">
            {fmtInt(conv)} sign-ups · {(rate * 100).toFixed(1)}%
          </span>
        </div>
        <div className="h-7 rounded-lg bg-cream overflow-hidden">
          <div
            className="h-full rounded-lg transition-[width] duration-200"
            style={{ width: `${Math.min(100, rate * 100 * 2.2)}%`, background: color }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl bg-white border border-line p-5 shadow-[0_10px_30px_-15px_rgba(31,35,40,0.25)]">
      <div className="flex items-center justify-between mb-4">
        <span className="text-[11.5px] font-semibold uppercase tracking-wide text-inkmute">Live simulation · landing page test</span>
        <span className="font-mono text-[12px] text-inkmute tabular-nums">{fmtInt(n * 2)} visitors</span>
      </div>
      <div className="space-y-3">
        {row('Version A', '#1F2328', convA)}
        {row('Version B', '#2E86DE', convB)}
      </div>
      <div className="grid grid-cols-12 gap-1 mt-4 max-w-[260px]" aria-hidden="true">
        {Array.from({ length: 36 }).map((_, i) => {
          const on = i < Math.min(36, Math.round((n / MAX_N) * 36));
          return <PersonDot key={i} size={18} color={on ? '#DCEBFB' : '#F1ECE3'} ink={on ? '#2E86DE' : '#D2CCC0'} />;
        })}
      </div>
      <div className="mt-3 text-[13px] text-inkmute">
        Chance the gap is just noise:{' '}
        <b className="font-mono text-ink" style={{ color: test && test.pValue < 0.05 ? '#0B6E62' : '#B87F08' }}>
          {test ? fmtNoisePct(test.pValue) : '—'}
        </b>
        <span className="block text-[11.5px] mt-0.5">
          True rates A {(TRUE_A * 100).toFixed(0)}% vs B {(TRUE_B * 100).toFixed(0)}% · 5% threshold · needs ≥20 visitors/arm
        </span>
      </div>
    </div>
  );
}
