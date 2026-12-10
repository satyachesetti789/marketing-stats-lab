import { useEffect, useMemo, useState } from 'react';
import { computeAbTest, sampleBinomial } from '../utils/stats';
import { PersonDot } from './kit';

/** A tiny live A/B test that loops forever — the hero visual for the home page. */
export function HeroDemo() {
  const [n, setN] = useState(0);
  const [convA, setConvA] = useState(0);
  const [convB, setConvB] = useState(0);

  useEffect(() => {
    const pA = 0.22;
    const pB = 0.29;
    const t = window.setInterval(() => {
      setN((prev) => {
        const next = prev + 4;
        if (next > 240) {
          setConvA(0);
          setConvB(0);
          return 0;
        }
        setConvA((c) => c + sampleBinomial(4, pA));
        setConvB((c) => c + sampleBinomial(4, pB));
        return next;
      });
    }, 90);
    return () => window.clearInterval(t);
  }, []);

  const rateA = n ? convA / n : 0;
  const rateB = n ? convB / n : 0;
  const test = useMemo(() => computeAbTest(Math.max(n, 10), convA, convB, 0.05), [n, convA, convB]);
  const noise = test.pValue * 100;

  const row = (label: string, color: string, conv: number, rate: number) => (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[13px] font-semibold text-ink">{label}</span>
        <span className="font-mono text-[12.5px] text-inkmute tabular-nums">
          {conv.toLocaleString()} sign-ups · {(rate * 100).toFixed(1)}%
        </span>
      </div>
      <div className="h-7 rounded-lg bg-cream overflow-hidden">
        <div className="h-full rounded-lg transition-all duration-200" style={{ width: `${rate * 100 * 2.2}%`, background: color }} />
      </div>
    </div>
  );

  return (
    <div className="rounded-2xl bg-white border border-line p-5 shadow-[0_10px_30px_-15px_rgba(31,35,40,0.25)]">
      <div className="flex items-center justify-between mb-4">
        <span className="text-[11.5px] font-semibold uppercase tracking-wide text-inkmute">Live simulation · landing page test</span>
        <span className="font-mono text-[12px] text-inkmute tabular-nums">{(n * 2).toLocaleString()} visitors</span>
      </div>
      <div className="space-y-3">
        {row('Version A', '#1F2328', convA, rateA)}
        {row('Version B', '#2E86DE', convB, rateB)}
      </div>
      <div className="grid grid-cols-12 gap-1 mt-4 max-w-[260px]">
        {Array.from({ length: 36 }).map((_, i) => {
          const on = i < Math.min(36, Math.round((n / 240) * 36));
          return <PersonDot key={i} size={18} color={on ? '#DCEBFB' : '#F1ECE3'} ink={on ? '#2E86DE' : '#D2CCC0'} />;
        })}
      </div>
      <div className="mt-3 text-[13px] text-inkmute">
        Chance the gap is just noise:{' '}
        <b className="font-mono text-ink" style={{ color: noise < 5 ? '#0B6E62' : '#B87F08' }}>
          {n < 20 ? '—' : `${noise.toFixed(0)}%`}
        </b>
      </div>
    </div>
  );
}
