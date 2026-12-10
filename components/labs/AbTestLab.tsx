import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Dices, Pause, Play, RotateCcw } from 'lucide-react';
import { computeAbTest, sampleBinomial } from '../../utils/stats';
import { Btn, Card, Experiment, Experiments, Insight, LessonHeader, PersonDot, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

type Pair = { a: boolean; b: boolean };
const SKY = '#2E86DE';
const CORAL = '#E8563F';

const PRESETS = [
  { id: 'small', label: 'Small test', rateA: 8, lift: 20, n: 200 },
  { id: 'under', label: 'Underpowered', rateA: 4, lift: 8, n: 800 },
  { id: 'well', label: 'Well-powered', rateA: 6, lift: 15, n: 5000 },
  { id: 'aa', label: 'Identical versions', rateA: 6, lift: 0, n: 2000 },
];

export function AbTestLab({ onComplete }: Props) {
  const [rateA, setRateA] = useState(8);
  const [lift, setLift] = useState(20);
  const [target, setTarget] = useState(500);
  const [alpha, setAlpha] = useState(0.05);
  const [results, setResults] = useState<Pair[]>([]);
  const [running, setRunning] = useState(false);
  const [aa, setAa] = useState<boolean[] | null>(null);

  const rateB = Math.min(95, rateA * (1 + lift / 100));
  const n = results.length;
  const convA = results.reduce((s, r) => s + (r.a ? 1 : 0), 0);
  const convB = results.reduce((s, r) => s + (r.b ? 1 : 0), 0);
  const test = useMemo(() => computeAbTest(Math.max(n, 10), convA, convB, alpha), [n, convA, convB, alpha]);

  useEffect(() => {
    if (!running) return;
    if (n >= target) {
      setRunning(false);
      return;
    }
    const batch = Math.max(1, Math.ceil(target / 120));
    const t = window.setTimeout(() => {
      setResults((prev) => {
        const k = Math.min(batch, target - prev.length);
        const add: Pair[] = [];
        for (let i = 0; i < k; i++) add.push({ a: Math.random() < rateA / 100, b: Math.random() < rateB / 100 });
        return [...prev, ...add];
      });
    }, 45);
    return () => window.clearTimeout(t);
  }, [running, n, target, rateA, rateB]);

  const reset = () => {
    setResults([]);
    setRunning(false);
    setAa(null);
  };
  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setRateA(p.rateA);
    setLift(p.lift);
    setTarget(p.n);
    reset();
  };

  const runAa = () => {
    const nT = Math.max(100, target);
    const p = (rateA + rateB) / 200;
    const out: boolean[] = [];
    for (let i = 0; i < 100; i++) {
      const a = sampleBinomial(nT, p);
      const b = sampleBinomial(nT, p);
      out.push(computeAbTest(nT, a, b, alpha).significant);
    }
    setAa(out);
  };

  const noise = test.pValue * 100;
  const diff = (test.pB - test.pA) * 100;
  const winner = diff > 0 ? 'B' : 'A';

  const insight =
    n < 20
      ? `Press Run. Each dot is a visitor; coloured dots signed up. In truth Version A converts ${rateA.toFixed(1)}% and Version B ${rateB.toFixed(1)}% of visitors — but the test only knows what it has seen so far.`
      : test.significant
        ? `Version ${winner} is genuinely ahead (${Math.abs(diff).toFixed(1)} points). If both versions were truly identical, a gap this big would appear by chance in only about ${noise.toFixed(0)}% of tests — below the ${alpha * 100}% threshold. That is what "statistically significant" means.`
        : Math.abs(diff) > 0.01
          ? `Version ${winner} leads by ${Math.abs(diff).toFixed(1)} points, but that is within what noise alone produces: identical versions would show a gap this big in ${noise.toFixed(0)}% of tests. Keep letting visitors in — more data shrinks the noise band.`
          : 'Dead even so far. Keep running to see whether one version pulls ahead.';

  const experiments: Experiment[] = [
    { id: 'run', text: 'Run a test to at least 500 visitors per version.', done: n >= 500 },
    { id: 'same', text: 'Make both versions identical (0% advantage), run 2,000 visitors, and watch "chance it\'s noise".', done: lift === 0 && n >= 2000 },
    { id: 'aa', text: 'Run the "100 identical tests" simulation and count the false winners.', done: !!aa },
    { id: 'sig', text: 'Find a result where the chance of noise drops below 5%.', done: n >= 100 && test.pValue < 0.05 },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const versionCard = (name: string, color: string, conv: number, get: (r: Pair) => boolean, desc: string) => (
    <Card color={`${color}55`} className="p-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="font-display text-[20px] font-semibold leading-none" style={{ color }}>
            {name}
          </div>
          <div className="text-[13px] text-inkmute mt-1">{desc}</div>
        </div>
        <div className="font-display text-[36px] font-bold leading-none tabular-nums text-ink">{conv}</div>
      </div>
      <div className="text-[12.5px] text-inkmute mt-1">
        sign-ups out of {n.toLocaleString()} visitors · <b className="text-ink">{n ? ((conv / n) * 100).toFixed(1) : '0.0'}%</b>
      </div>
      <div className="h-3 rounded-full bg-cream overflow-hidden mt-2">
        <div className="h-full transition-all duration-300" style={{ width: `${n ? (conv / n) * 100 * 2 : 0}%`, background: color }} />
      </div>
      <div className="grid grid-cols-10 gap-1 mt-3 min-h-[76px] content-start">
        {n === 0 && Array.from({ length: 20 }).map((_, i) => <PersonDot key={i} size={24} />)}
        {results.slice(-100).map((r, i) => (
          <PersonDot key={n - Math.min(n, 100) + i} size={24} color={get(r) ? color : '#ECE7DE'} ink={get(r) ? '#FFFFFF' : '#A39C8F'} />
        ))}
      </div>
      {n > 100 && <div className="text-[11.5px] text-inkmute mt-1">Showing the latest 100 of {n.toLocaleString()} visitors</div>}
    </Card>
  );

  const presetActive = (p: (typeof PRESETS)[number]) => rateA === p.rateA && lift === p.lift && target === p.n;

  return (
    <div className="space-y-6">
      <LessonHeader
        kicker="Lab 01 · A/B testing"
        title="Is the difference real, or just noise?"
        intro="You are testing a new landing page. Version A is the current page, Version B has a new headline. Visitors arrive in real time and either sign up or leave. B looks ahead — but is that a genuine improvement or random fluctuation? Run the test and find out."
        color={CORAL}
      />

      <Predict question="Version B truly converts 20% better than A. After 100 visitors each, how often will the test correctly call B the winner?" options={['Almost always', 'About half the time', 'Rarely at that sample size']} />

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p)}
            className={`px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors ${
              presetActive(p) ? 'bg-ink text-white border-ink' : 'bg-white border-line text-inkmute hover:border-ink hover:text-ink'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {versionCard('Version A', SKY, convA, (r) => r.a, 'Control · current page')}
            {versionCard('Version B', CORAL, convB, (r) => r.b, `New headline · true advantage +${lift}%`)}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Tile label="Sign-up rate A" value={`${n ? ((convA / n) * 100).toFixed(1) : '0.0'}%`} sub={`true value ${rateA.toFixed(1)}%`} color={SKY} />
            <Tile label="Sign-up rate B" value={`${n ? ((convB / n) * 100).toFixed(1) : '0.0'}%`} sub={`true value ${rateB.toFixed(1)}%`} color={CORAL} />
            <Tile label="Difference" value={`${diff >= 0 ? '+' : ''}${diff.toFixed(1)} pt`} sub="B minus A" />
            <Tile
              label="Chance it's noise"
              value={n < 20 ? '—' : `${noise.toFixed(0)}%`}
              sub={`threshold ${alpha * 100}%`}
              color={n >= 20 && test.pValue < alpha ? '#0B6E62' : '#B87F08'}
            />
          </div>

          <Insight text={insight} tone={n >= 20 && test.significant ? 'good' : 'neutral'} />

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-[18px] font-semibold">What if both versions were identical?</div>
                <div className="text-[14px] text-inkmute mt-0.5">
                  Run 100 tests of {Math.max(100, target).toLocaleString()} visitors per version where A and B are exactly the same. Coral squares are tests that still declared a &quot;winner&quot;.
                </div>
              </div>
              <Btn color="grape" onClick={runAa}>
                <Dices className="w-4 h-4" /> Run 100 identical tests
              </Btn>
            </div>
            {aa && (
              <div className="mt-4">
                <div className="grid grid-cols-10 gap-1.5 max-w-[360px]">
                  {aa.map((f, i) => (
                    <span key={i} className={`h-6 rounded-md border ${f ? 'bg-coral border-coraldark pop' : 'bg-leaf/30 border-leaf/50'}`} title={f ? 'False winner' : 'No winner declared'} />
                  ))}
                </div>
                <div className="mt-3 text-[15px] leading-relaxed">
                  <b className="text-coraldark">{aa.filter(Boolean).length}</b> of 100 identical tests produced a &quot;significant winner&quot;. That is the false-positive rate you accept when you set the threshold at {alpha * 100}% — and why one surprising result is never enough.
                </div>
              </div>
            )}
          </Card>
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <Card className="p-5 space-y-5">
            <div className="font-display text-[18px] font-semibold">Test setup</div>
            <Slider label="Version A true sign-up rate" value={rateA} min={1} max={40} step={0.5} display={`${rateA.toFixed(1)}%`} onChange={(v) => { reset(); setRateA(v); }} color={SKY} />
            <Slider label="Version B advantage (relative)" value={lift} min={0} max={60} step={1} display={`+${lift}%`} onChange={(v) => { reset(); setLift(v); }} color={CORAL} hint="B's true rate = A × (1 + advantage)." />
            <Slider label="Visitors per version" value={target} min={100} max={10000} step={100} display={target.toLocaleString()} onChange={(v) => { reset(); setTarget(v); }} color="#1F2328" hint="More visitors = smaller noise band." />
            <div>
              <div className="text-[14px] font-semibold mb-1.5">Significance threshold (α)</div>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-cream rounded-xl">
                {[0.05, 0.01].map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => { reset(); setAlpha(a); }}
                    className={`py-1.5 rounded-lg font-mono text-[13px] font-semibold ${alpha === a ? 'bg-white shadow-sm text-ink' : 'text-inkmute'}`}
                  >
                    {a * 100}%
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Btn color={running ? 'ghost' : 'ink'} size="lg" className="col-span-2" onClick={() => setRunning((r) => !r)} disabled={n >= target && !running}>
                {running ? (
                  <><Pause className="w-4 h-4" fill="currentColor" /> Pause</>
                ) : n >= target ? (
                  <><CheckCircle2 className="w-4 h-4" /> Test complete</>
                ) : n > 0 ? (
                  <><Play className="w-4 h-4" fill="currentColor" /> Resume</>
                ) : (
                  <><Play className="w-4 h-4" fill="currentColor" /> Run test</>
                )}
              </Btn>
              <Btn color="ghost" onClick={reset}>
                <RotateCcw className="w-4 h-4" /> Reset
              </Btn>
              <Btn color="ghost" onClick={() => { setLift(0); reset(); }}>Make identical</Btn>
            </div>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Two-proportion z-test"
        formula="z = (p̂B − p̂A) / √[ p̄(1 − p̄)(2/n) ]        p = 2 · P(|Z| ≥ |z|)"
        plain={`"Chance it's noise" is the p-value: the probability of seeing a gap at least this large if the two versions were truly identical. If it falls below α (here ${alpha * 100}%) the result is called statistically significant. The noise band shrinks with √n, which is why small tests miss real improvements (low power) and why checking results early and stopping when you are ahead inflates false positives.`}
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/80">
            Live: z = {test.zScore.toFixed(2)} · p = {test.pValue < 0.0001 ? '<0.0001' : test.pValue.toFixed(4)} · 95% CI for the difference: [
            {(test.ciLow * 100).toFixed(1)}, {(test.ciHigh * 100).toFixed(1)}] points · minimum detectable effect at this n: ±{((test.mdeRelative) * 100).toFixed(0)}%
          </div>
        }
      />
    </div>
  );
}
