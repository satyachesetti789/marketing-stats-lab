import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Dices, Pause, Play, RotateCcw } from 'lucide-react';
import { AB_PRESETS, drawVisitorPairs, simulateAaTrials, type VisitorPair } from '../../utils/abSim';
import { computeAbDesign, computeAbTest, fmtInt, fmtNoisePct, fmtPct, fmtPValue } from '../../utils/stats';
import { cn } from '../../utils/cn';
import { Btn, Card, type Experiment, Experiments, Insight, LessonHeader, PersonDot, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

const SKY = '#2E86DE';
const CORAL = '#E8563F';

export function AbTestLab({ onComplete }: Props) {
  const [rateA, setRateA] = useState(8);
  const [lift, setLift] = useState(20);
  const [target, setTarget] = useState(500);
  const [alpha, setAlpha] = useState(0.05);
  const [results, setResults] = useState<VisitorPair[]>([]);
  const [runSeed, setRunSeed] = useState(11);
  const [running, setRunning] = useState(false);
  const [aa, setAa] = useState<boolean[] | null>(null);
  const [aaSeed, setAaSeed] = useState(31);

  const rateB = Math.min(90, rateA * (1 + lift / 100));
  const truePA = rateA / 100;
  const truePB = rateB / 100;
  const n = results.length;
  const convA = results.reduce((s, r) => s + (r.a ? 1 : 0), 0);
  const convB = results.reduce((s, r) => s + (r.b ? 1 : 0), 0);
  const ready = n >= 20;

  // Inference uses observed counts; power/MDE/required-n always use planning (true) rates.
  const test = useMemo(
    () => (ready ? computeAbTest(n, convA, convB, alpha, truePA, truePB) : null),
    [ready, n, convA, convB, alpha, truePA, truePB]
  );
  const plan = useMemo(() => computeAbDesign(target, truePA, truePB, alpha), [target, truePA, truePB, alpha]);
  const ciPct = Math.round((1 - alpha) * 100);

  useEffect(() => {
    if (!running) return;
    if (n >= target) return;
    const batch = Math.max(1, Math.ceil(target / 120));
    const start = n;
    const t = window.setTimeout(() => {
      const k = Math.min(batch, target - start);
      const add = drawVisitorPairs(runSeed, start, k, truePA, truePB);
      // Pure & idempotent updater: StrictMode double-invocation cannot double-add visitors.
      setResults((prev) => (prev.length === start ? [...prev, ...add] : prev));
      if (start + k >= target) setRunning(false);
    }, 45);
    return () => window.clearTimeout(t);
  }, [running, n, target, runSeed, truePA, truePB]);

  useEffect(() => {
    if (running && n >= target) setRunning(false);
  }, [running, n, target]);

  const reset = (freshDraw = true) => {
    setResults([]);
    setRunning(false);
    setAa(null);
    if (freshDraw) setRunSeed((s) => s + 1);
  };

  const applyPreset = (p: (typeof AB_PRESETS)[number]) => {
    reset(true);
    setRateA(p.rateA);
    setLift(p.lift);
    setTarget(p.n);
  };

  const runAa = () => {
    setAa(simulateAaTrials(aaSeed, Math.max(100, target), truePA, alpha));
    setAaSeed((s) => s + 1);
  };

  const rateObsA = n ? convA / n : 0;
  const rateObsB = n ? convB / n : 0;
  const diffPp = test ? test.absDiff * 100 : 0;
  const winner = diffPp >= 0 ? 'B' : 'A';
  const noiseText = test ? fmtNoisePct(test.pValue) : '—';

  const insight = !test
    ? `Press Run test. Each dot is a visitor; coloured dots signed up. In truth Version A converts ${rateA.toFixed(1)}% and Version B ${rateB.toFixed(1)}% of visitors. At ${fmtInt(target)} visitors per version this design has ${fmtPct(plan.power, 1)} power to detect that true gap — ${
        plan.requiredSamplePerVariant === null
          ? 'with no true gap, power equals α.'
          : `80% power needs about ${fmtInt(plan.requiredSamplePerVariant)} per version.`
      }`
    : test.significant
      ? `Version ${winner} is ahead by ${Math.abs(diffPp).toFixed(1)} points, and the ${ciPct}% CI [${(test.ciLow * 100).toFixed(1)}, +${(test.ciHigh * 100).toFixed(1)} pp] excludes 0. If both versions were truly identical, a gap at least this big would appear in ${noiseText} of tests — below your ${alpha * 100}% threshold.`
      : Math.abs(diffPp) > 0.01
        ? `Version ${winner} leads by ${Math.abs(diffPp).toFixed(1)} points, but the ${ciPct}% CI [${(test.ciLow * 100).toFixed(1)}, ${(test.ciHigh * 100).toFixed(1)} pp] still includes 0: identical versions would show a gap this big in ${noiseText} of tests. More visitors shrink the interval by roughly 1/√n.`
        : 'Dead even so far — the interval around 0 shows how much room noise still has. Keep running to narrow it.';

  const experiments: Experiment[] = [
    { id: 'run', text: 'Run a test to at least 500 visitors per version.', done: n >= 500 },
    { id: 'same', text: 'Make both versions identical (0% advantage), run 2,000 visitors, and watch "chance it\'s noise".', done: lift === 0 && n >= 2000 },
    { id: 'aa', text: 'Run the "100 identical tests" simulation and count the false winners.', done: !!aa },
    { id: 'sig', text: 'Find a result where the chance of noise drops below 5%.', done: n >= 100 && !!test && test.pValue < 0.05 },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const versionCard = (name: string, color: string, conv: number, get: (r: VisitorPair) => boolean, desc: string) => (
    <Card color={`${color}55`} className="p-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="font-display text-[20px] font-semibold leading-none" style={{ color }}>
            {name}
          </div>
          <div className="text-[13px] text-inkmute mt-1">{desc}</div>
        </div>
        <div className="font-display text-[36px] font-bold leading-none tabular-nums text-ink">{fmtInt(conv)}</div>
      </div>
      <div className="text-[12.5px] text-inkmute mt-1">
        sign-ups out of {fmtInt(n)} visitors · <b className="text-ink">{((n ? conv / n : 0) * 100).toFixed(1)}%</b>
      </div>
      <div className="h-3 rounded-full bg-cream overflow-hidden mt-2">
        <div className="h-full transition-[width] duration-300" style={{ width: `${n ? Math.min(100, (conv / n) * 100 * 2) : 0}%`, background: color }} />
      </div>
      <div className="grid grid-cols-10 gap-1 mt-3 min-h-[76px] content-start" aria-hidden="true">
        {n === 0 && Array.from({ length: 20 }).map((_, i) => <PersonDot key={i} size={24} />)}
        {results.slice(-100).map((r, i) => (
          <PersonDot key={n - Math.min(n, 100) + i} size={24} color={get(r) ? color : '#ECE7DE'} ink={get(r) ? '#FFFFFF' : '#A39C8F'} />
        ))}
      </div>
      {n > 100 && <div className="text-[11.5px] text-inkmute mt-1">Showing the latest 100 of {fmtInt(n)} visitors</div>}
    </Card>
  );

  const presetActive = (p: (typeof AB_PRESETS)[number]) => rateA === p.rateA && lift === p.lift && target === p.n;
  const falseWinners = aa?.filter(Boolean).length ?? 0;
  const effectiveLift = Math.round((rateB / Math.max(rateA, 1e-9) - 1) * 100);
  const predictQuestion =
    lift === 0 || effectiveLift === 0
      ? `Versions A and B truly convert at the same rate. At ${fmtInt(target)} visitors per version, how often will the test declare a winner anyway?`
      : `Version B truly converts ${Math.abs(effectiveLift)}% ${effectiveLift > 0 ? 'better' : 'worse'} than A. At ${fmtInt(target)} visitors per version, how often will the test correctly call B the winner?`;

  return (
    <div className="space-y-6">
      <LessonHeader
        kicker="Lab 01 · A/B testing"
        title="Is the difference real, or just noise?"
        intro="You are testing a new landing page. Version A is the current page, Version B has a new headline. Visitors arrive in real time and either sign up or leave. B looks ahead — but is that a genuine improvement or random fluctuation? Run the test and find out."
        color={CORAL}
      />

      <Predict question={predictQuestion} options={['Almost always', 'About half the time', 'Rarely at that sample size']} />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Test presets">
        {AB_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p)}
            aria-pressed={presetActive(p)}
            className={cn(
              'px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors',
              presetActive(p) ? 'bg-ink text-white border-ink' : 'bg-white border-line text-inkmute hover:border-ink hover:text-ink'
            )}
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
            <Tile label="Sign-up rate A" value={`${(rateObsA * 100).toFixed(1)}%`} sub={`true value ${rateA.toFixed(1)}%`} color={SKY} />
            <Tile label="Sign-up rate B" value={`${(rateObsB * 100).toFixed(1)}%`} sub={`true value ${rateB.toFixed(1)}%`} color={CORAL} />
            <Tile
              label="Difference (B − A)"
              value={test ? `${diffPp >= 0 ? '+' : ''}${diffPp.toFixed(1)} pt` : '—'}
              sub={`relative lift ${test ? fmtPct(test.relLift, 1, true) : '—'}`}
            />
            <Tile
              label="Chance it's noise"
              value={noiseText}
              sub={`two-sided p · threshold ${alpha * 100}%`}
              color={test?.significant ? '#0B6E62' : '#B87F08'}
            />
          </div>

          <Insight text={insight} tone={test?.significant ? 'good' : 'neutral'} />

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-[18px] font-semibold">What if both versions were identical?</div>
                <div className="text-[14px] text-inkmute mt-0.5">
                  Run 100 tests of {fmtInt(Math.max(100, target))} visitors per version where both arms truly convert at {rateA.toFixed(1)}%. Coral squares are tests that still declared a &quot;winner&quot; at α = {alpha * 100}%.
                </div>
              </div>
              <Btn color="grape" onClick={runAa}>
                <Dices className="w-4 h-4" /> Run 100 identical tests
              </Btn>
            </div>
            {aa && (
              <div className="mt-4">
                <div className="grid grid-cols-10 gap-1.5 max-w-[360px]" aria-label={`${falseWinners} of 100 A/A tests were significant`}>
                  {aa.map((f, i) => (
                    <span
                      key={i}
                      className={cn('h-6 rounded-md border', f ? 'bg-coral border-coraldark pop' : 'bg-leaf/30 border-leaf/50')}
                      title={f ? `Test ${i + 1}: false winner` : `Test ${i + 1}: no winner declared`}
                    />
                  ))}
                </div>
                <div className="mt-3 text-[15px] leading-relaxed" role="status">
                  <b className="text-coraldark">{falseWinners}</b> of 100 identical tests produced a &quot;significant winner&quot; (expected on average: {(alpha * 100).toFixed(0)}). That long-run false-positive rate is what α = {alpha * 100}% buys — and why one surprising result is never enough.
                </div>
              </div>
            )}
          </Card>
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <Card className="p-5 space-y-5">
            <div className="font-display text-[18px] font-semibold">Test setup</div>
            <Slider label="Version A true sign-up rate" value={rateA} min={1} max={40} step={0.5} display={`${rateA.toFixed(1)}%`} onChange={(v) => { reset(true); setRateA(v); }} color={SKY} />
            <Slider label="Version B advantage (relative)" value={lift} min={0} max={60} step={1} display={`+${lift}%`} onChange={(v) => { reset(true); setLift(v); }} color={CORAL} hint={`B's true rate = A × (1 + advantage) = ${rateB.toFixed(2)}%.`} />
            <Slider label="Planned visitors per version" value={target} min={100} max={10000} step={100} display={fmtInt(target)} onChange={(v) => { reset(true); setTarget(v); }} color="#1F2328" hint="Planning power, MDE, and required n below depend on this target — never on one lucky draw." />
            <div>
              <div className="text-[14px] font-semibold mb-1.5">Significance threshold (α)</div>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-cream rounded-xl" role="group" aria-label="Significance threshold">
                {[0.05, 0.01].map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={alpha === a}
                    onClick={() => { reset(true); setAlpha(a); }}
                    className={cn('py-1.5 rounded-lg font-mono text-[13px] font-semibold', alpha === a ? 'bg-white shadow-sm text-ink' : 'text-inkmute')}
                  >
                    {a * 100}% · {Math.round((1 - a) * 100)}% CI
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-paper border border-line p-3.5 space-y-2 text-[13px]" aria-label="Design planning at target sample size">
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-inkmute">Before data · at {fmtInt(target)} per arm</div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-inkmute">Power to detect true gap</span>
                <b className="font-mono tabular-nums text-ink">{fmtPct(plan.power, 1)}</b>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-inkmute">80%-power MDE</span>
                <b className="font-mono tabular-nums text-ink">
                  ±{(plan.mdeAbs * 100).toFixed(2)} pp ({fmtPct(plan.mdeRelative, 0)})
                </b>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-inkmute">n/arm for 80% power</span>
                <b className="font-mono tabular-nums text-ink">
                  {plan.requiredSamplePerVariant === null ? 'No true gap' : fmtInt(plan.requiredSamplePerVariant)}
                </b>
              </div>
              {plan.requiredSamplePerVariant === null && (
                <p className="text-[12px] text-inkmute leading-snug">A and B are truly equal: power equals α ({alpha * 100}%), and no sample size can detect a zero effect.</p>
              )}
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
              <Btn color="ghost" className="w-full whitespace-nowrap" ariaLabel="Reset and draw a fresh sample" onClick={() => reset(true)} title="Clear visitors and draw a fresh sample under the same setup">
                <RotateCcw className="w-4 h-4" /> Reset
              </Btn>
              <Btn color="ghost" onClick={() => { reset(true); setLift(0); }}>Make identical</Btn>
            </div>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Two-proportion z-test · Newcombe score CI · prospective power"
        formula="z = (p̂B − p̂A) / √[ p̄(1 − p̄)(2/n) ]     p = 2·P(Z ≥ |z|)     CI: Newcombe hybrid Wilson"
        plain={`"Chance it's noise" is the two-sided p-value: the probability of a gap at least this large if both versions were truly identical. Below α (${alpha * 100}%) the test is significant. The ${ciPct}% interval for B − A combines Wilson score intervals for each arm, so it stays honest even when an arm has 0 conversions (Wald intervals collapse to width 0 there). Power, MDE, and required n use the true rates (${rateA.toFixed(2)}% vs ${rateB.toFixed(2)}%), not this run's noisy counts. Stopping early whenever p < α inflates false positives beyond ${alpha * 100}%.`}
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/85 leading-relaxed">
            {test ? (
              <>
                Live: n = {fmtInt(n)}/arm · observed {convA} vs {convB} · z = {test.zScore.toFixed(2)} · p = {fmtPValue(test.pValue)} · {ciPct}% CI for B − A: [{(test.ciLow * 100).toFixed(2)}, {(test.ciHigh * 100).toFixed(2)} pp] · design power at n = {fmtInt(n)}: {fmtPct(test.power, 1)}
              </>
            ) : (
              <>
                Collect at least 20 visitors per version for live inference · planning MDE at {fmtInt(target)}/arm: ±{(plan.mdeAbs * 100).toFixed(2)} pp ({fmtPct(plan.mdeRelative, 1)})
              </>
            )}
          </div>
        }
      />
    </div>
  );
}
