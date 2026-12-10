import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { AD_PLANS, PLAN_TOTAL_UNITS, SPEND_UNIT_K as UNIT, WEEKS, type AdPlan } from '../../utils/plans';
import {
  adstockHalfLife,
  computeGeometricAdstock,
  fmtInt,
  hillDerivative,
  hillIncrement,
  hillInflectionPoint,
  hillResponse,
} from '../../utils/stats';
import { cn } from '../../utils/cn';
import { Btn, Card, type Experiment, Experiments, Insight, LessonHeader, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

const SHAPE = 1.8;
const MAX_UNITS = 8;
const SUN = '#B87F08';
const TOTAL_BUDGET_K = PLAN_TOTAL_UNITS * UNIT;

export function AdMemoryLab({ onComplete }: Props) {
  const [spend, setSpend] = useState<number[]>(() => [...AD_PLANS[2].spend]);
  const [retention, setRetention] = useState(50);
  const [halfK, setHalfK] = useState(3);
  const [weekly, setWeekly] = useState(3);
  const [used, setUsed] = useState<string[]>(['steady']);
  const [clicked, setClicked] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  const lam = retention / 100;
  const adstock = useMemo(() => computeGeometricAdstock(spend, lam), [spend, lam]);
  const effect = useMemo(() => adstock.map((a) => hillResponse(a, halfK, SHAPE, 100)), [adstock, halfK]);
  const total = effect.reduce((s, v) => s + v, 0);
  const totalSpend = spend.reduce((s, v) => s + v, 0);
  const halfLife = adstockHalfLife(lam);
  const lastActive = spend.reduce((idx, s, i) => (s > 0 ? i : idx), -1);
  const focusWeek = lastActive >= 0 ? lastActive : 0;
  const carryShare =
    lastActive >= 0 && adstock[focusWeek] > 0 ? Math.max(0, 1 - spend[focusWeek] / adstock[focusWeek]) : 0;
  const nextUnit =
    lastActive >= 0 ? hillIncrement(adstock[focusWeek], halfK, SHAPE, 100, 1) : null;
  const instSlope =
    lastActive >= 0 ? hillDerivative(adstock[focusWeek], halfK, SHAPE, 100) : null;
  const inflection = hillInflectionPoint(halfK, SHAPE);

  const planTotals = useMemo(
    () =>
      AD_PLANS.map((p) => {
        const ad = computeGeometricAdstock(p.spend, lam);
        return { ...p, total: ad.reduce((s, a) => s + hillResponse(a, halfK, SHAPE, 100), 0) };
      }),
    [lam, halfK]
  );
  const best = planTotals.reduce((b, p) => (p.total > b.total ? p : b));
  const worst = planTotals.reduce((w, p) => (p.total < w.total ? p : w));

  const cycleWeek = (i: number, delta: 1 | -1) => {
    setClicked(true);
    setSpend((prev) => prev.map((s, j) => (j === i ? (s + delta + 5) % 5 : s)));
  };
  const onWeekKey = (e: KeyboardEvent<SVGGElement>, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      cycleWeek(i, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowDown') {
      e.preventDefault();
      cycleWeek(i, -1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx = Math.min(WEEKS - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)));
      const parent = e.currentTarget.parentElement;
      const target = parent?.querySelectorAll<SVGGElement>('.week-cell')[nextIdx];
      target?.focus();
    }
  };

  const applyPlan = (p: AdPlan) => {
    setSpend([...p.spend]);
    setUsed((u) => (u.includes(p.id) ? u : [...u, p.id]));
  };

  const earlierShare = spend.some((x, t) => adstock[t] > 0.5 && x / adstock[t] < 0.5);
  const experiments: Experiment[] = [
    { id: 'click', text: 'Add spend to any week (click, or Tab + Enter), then watch the memory line stay high after spending stops.', done: clicked },
    { id: 'compare', text: 'Set memory retention to 80%, then compare Burst with Always-on. Which plan wins now?', done: retention >= 80 && used.includes('burst') && used.includes('steady') },
    { id: 'carry', text: "Find a week where more than half of the audience memory comes from earlier weeks' spend.", done: earlierShare },
    { id: 'curve', text: 'In the response explorer, move weekly spend to 8 units ($40k) and compare the rising early increments with the falling late ones.', done: weekly >= 8 },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const spreadPct = worst.total > 0 ? ((best.total / worst.total - 1) * 100).toFixed(1) : '0.0';
  const insight =
    totalSpend === 0
      ? 'Pick a plan or edit weeks to start spending. Bars are weekly spend, the coral line is active adstock (how much spend is still remembered), and the teal area is the saturated sales effect.'
      : lam >= 0.7
        ? `With a ${halfLife.toFixed(1)}-week half-life, memory stacks across weeks. Among the equal-$${TOTAL_BUDGET_K}k plans, ${best.label} leads ${worst.label} by ${spreadPct}% in weeks 1–16 (${best.total.toFixed(0)} vs ${worst.total.toFixed(0)}): steady spend avoids pushing weekly active memory deep into the flat part of the Hill curve.`
        : lam <= 0.3
          ? `Memory fades fast (half-life ${halfLife.toFixed(1)} weeks), so each week mostly stands alone. ${best.label} leads ${worst.label} by ${spreadPct}% (${best.total.toFixed(0)} vs ${worst.total.toFixed(0)}): concentrating spend moves past early low-yield units before saturation flattens the curve.`
          : `In week ${focusWeek + 1}, ${Math.round(carryShare * 100)}% of active memory comes from earlier weeks' spend. Because S = ${SHAPE} > 1, response is S-shaped: increments grow up to the inflection point (${inflection?.toFixed(2)} units of active memory) and shrink beyond it.`;

  // Weekly chart
  const W = 640;
  const H = 250;
  const pad = { top: 14, right: 12, bottom: 30, left: 34 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const base = pad.top + plotH;
  const bw = plotW / WEEKS;
  const maxAd = Math.max(...adstock, 1);
  const yAd = (v: number) => base - (v / maxAd) * plotH * 0.9;
  const yEff = (v: number) => base - (v / 100) * plotH * 0.9;
  const adPath = adstock.map((v, i) => `${i === 0 ? 'M' : 'L'} ${(pad.left + (i + 0.5) * bw).toFixed(1)} ${yAd(v).toFixed(1)}`).join(' ');
  const effPath = effect.map((v, i) => `${i === 0 ? 'M' : 'L'} ${(pad.left + (i + 0.5) * bw).toFixed(1)} ${yEff(v).toFixed(1)}`).join(' ');
  const effArea = `${effPath} L ${(pad.left + (WEEKS - 0.5) * bw).toFixed(1)} ${base} L ${pad.left + 0.5 * bw} ${base} Z`;

  // Response explorer curve
  const RW = 300;
  const RH = 180;
  const rpad = { top: 14, right: 14, bottom: 28, left: 30 };
  const rW = RW - rpad.left - rpad.right;
  const rH = RH - rpad.top - rpad.bottom;
  const rX = (u: number) => rpad.left + (u / MAX_UNITS) * rW;
  const rY = (v: number) => rpad.top + rH - (Math.min(100, Math.max(0, v)) / 100) * rH;
  const curvePath = Array.from({ length: 81 })
    .map((_, i) => {
      const u = (i / 80) * MAX_UNITS;
      return `${i === 0 ? 'M' : 'L'} ${rX(u).toFixed(1)} ${rY(hillResponse(u, halfK, SHAPE, 100)).toFixed(1)}`;
    })
    .join(' ');

  const increments = useMemo(
    () => Array.from({ length: MAX_UNITS }, (_, k) => hillIncrement(k, halfK, SHAPE, 100, 1)),
    [halfK]
  );
  const maxInc = Math.max(...increments, 1e-9);
  const peakIncIdx = increments.indexOf(Math.max(...increments));
  const nextInc = weekly < MAX_UNITS ? increments[weekly] : null;
  const weeklyY = hillResponse(weekly, halfK, SHAPE, 100);
  const slope = hillDerivative(weekly, halfK, SHAPE, 100);
  const txLeft = Math.max(0, weekly - 1.5);
  const txRight = Math.min(MAX_UNITS, weekly + 1.5);

  const hoverText =
    hover !== null
      ? `Week ${hover + 1} · spend $${spend[hover] * UNIT}k · active adstock ${adstock[hover].toFixed(2)} units · sales effect ${effect[hover].toFixed(0)}`
      : 'Hover or Tab to a week · click / Enter cycles $0k–$20k · Delete steps back';

  return (
    <div className="space-y-6">
      <LessonHeader
        kicker="Lab 02 · Media mix modeling"
        title="Ad memory and diminishing returns"
        intro={`You are planning ${WEEKS} weeks of budget for one channel. Two things decide the outcome: how long the audience remembers an ad (so last week's spend still works this week), and an S-shaped saturation curve — early units accelerate up to an inflection point, then each extra $${UNIT}k adds less and less. Compare equal-$${TOTAL_BUDGET_K}k schedules and watch both forces interact.`}
        color={SUN}
      />

      <Predict
        question={`Same $${TOTAL_BUDGET_K}k total budget across ${WEEKS} weeks. Which schedule produces more in-window sales effect?`}
        options={['Front-loaded 4-week burst', 'Even $10k every week', 'It depends on memory & saturation']}
      />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-4 sm:p-5" color="#F5B82E">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="font-display text-[18px] font-semibold">{WEEKS}-week plan</div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Schedule presets">
                {AD_PLANS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPlan(p)}
                    aria-pressed={spend.join() === p.spend.join()}
                    title={p.description}
                    className={cn(
                      'px-3 py-1.5 rounded-lg border text-[13px] font-semibold transition-colors',
                      spend.join() === p.spend.join() ? 'bg-ink text-white border-ink' : 'bg-paper border-line hover:border-ink'
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" onMouseLeave={() => setHover(null)} role="group" aria-label="Editable 16-week spend schedule">
              {[0, 50, 100].map((v) => (
                <g key={v}>
                  <line x1={pad.left} y1={yEff(v)} x2={W - pad.right} y2={yEff(v)} stroke="#EFEAE0" />
                  <text x={pad.left - 6} y={yEff(v) + 3.5} textAnchor="end" fontSize="9.5" fill="#5B6470" fontFamily="Inter, sans-serif">
                    {v}
                  </text>
                </g>
              ))}
              <path d={effArea} fill="#129B8A" fillOpacity="0.14" pointerEvents="none" />
              <path d={effPath} fill="none" stroke="#129B8A" strokeWidth="1.5" strokeDasharray="3 3" pointerEvents="none" />
              {spend.map((s, i) => {
                const h = (s / 4) * plotH * 0.9;
                const active = hover === i;
                return (
                  <g
                    key={i}
                    className="week-cell cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`Week ${i + 1}: $${s * UNIT}k spend, adstock ${adstock[i].toFixed(2)} units, effect ${effect[i].toFixed(0)}. Press Enter to add $${UNIT}k (wraps at $20k), Delete to subtract.`}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    onClick={() => cycleWeek(i, 1)}
                    onKeyDown={(e) => onWeekKey(e, i)}
                  >
                    <rect className="week-hit" x={pad.left + i * bw} y={pad.top} width={bw} height={plotH} rx={3} fill={active ? '#1F2328' : 'transparent'} fillOpacity={active ? 0.06 : 0} />
                    <rect x={pad.left + i * bw + bw * 0.28} y={base - h} width={bw * 0.44} height={Math.max(0, h)} rx={3} fill="#2E86DE" fillOpacity={active ? 1 : 0.8} pointerEvents="none" />
                    <text x={pad.left + (i + 0.5) * bw} y={base + 15} textAnchor="middle" fontSize="9.5" fill="#5B6470" fontFamily="Inter, sans-serif" pointerEvents="none">
                      {i + 1}
                    </text>
                  </g>
                );
              })}
              <path d={adPath} fill="none" stroke="#E8563F" strokeWidth="2.5" strokeLinejoin="round" pointerEvents="none" />
              <line x1={pad.left} y1={base} x2={W - pad.right} y2={base} stroke="#CFC7B8" pointerEvents="none" />
            </svg>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[12.5px]">
              <div className="flex flex-wrap gap-4 text-inkmute">
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-sky inline-block" /> weekly spend (0–$20k)</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-4 h-0.5 bg-coral inline-block" /> active adstock</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 bg-teal/20 border border-teal inline-block" /> sales effect (0–100)</span>
              </div>
              <span className="font-mono text-[12px] text-inkmute tabular-nums" aria-live="polite">{hoverText}</span>
            </div>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Tile label="Total effect" value={total.toFixed(0)} sub={`weeks 1–${WEEKS} · $${fmtInt(totalSpend * UNIT)}k spend`} color="#0B6E62" />
            <Tile label="Memory half-life" value={halfLife <= 0 ? '0 wk' : `${halfLife.toFixed(1)} wk`} sub={`retention ${retention}% / week`} color="#B33A26" />
            <Tile label="Carried over" value={lastActive >= 0 ? `${Math.round(carryShare * 100)}%` : '—'} sub={lastActive >= 0 ? `of week ${focusWeek + 1}'s adstock is older spend` : 'no active spend yet'} color="#1B5FAE" />
            <Tile
              label={`Next $${UNIT}k adds`}
              value={nextUnit !== null ? `+${nextUnit.toFixed(1)}` : '—'}
              sub={instSlope !== null ? `discrete gain · df/dx = ${instSlope.toFixed(1)} (wk ${focusWeek + 1})` : 'no active spend yet'}
              color="#B87F08"
            />
          </div>

          <Card className="p-5">
            <div className="font-display text-[18px] font-semibold">Which plan wins at these settings?</div>
            <div className="text-[13.5px] text-inkmute mt-0.5 mb-3">
              Same <b className="text-ink">${TOTAL_BUDGET_K}k</b> budget ({PLAN_TOTAL_UNITS} × ${UNIT}k) across {WEEKS} weeks. Totals sum response in weeks 1–{WEEKS}; adstock still carrying after week {WEEKS} is not counted.
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {planTotals.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPlan(p)}
                  aria-pressed={spend.join() === p.spend.join()}
                  className={cn('text-left p-3 rounded-xl border transition-colors', spend.join() === p.spend.join() ? 'border-ink bg-paper/60' : 'border-line hover:border-ink')}
                >
                  <div className="flex items-baseline justify-between gap-1 text-[14px]">
                    <span className="font-semibold">{p.label}</span>
                    <span className="font-mono font-semibold tabular-nums" style={{ color: p.id === best.id ? '#0B6E62' : '#1F2328' }}>
                      {p.total.toFixed(0)}
                    </span>
                  </div>
                  <div className="text-[11.5px] text-inkmute mt-0.5">{p.description}</div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-cream overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${best.total > 0 ? (p.total / best.total) * 100 : 0}%`, background: p.id === best.id ? '#129B8A' : '#9CA3AF' }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Insight text={insight} tone={lam >= 0.7 || lam <= 0.3 ? 'good' : 'neutral'} />

          <Card className="p-5">
            <div className="font-display text-[18px] font-semibold">Response explorer: what each extra ${UNIT}k buys</div>
            <div className="text-[13.5px] text-inkmute mt-0.5 mb-4">
              One fresh week with no carryover. With S = {SHAPE}, gains first <b>rise</b> toward the inflection point ({inflection?.toFixed(2)} units ≈ ${((inflection ?? 0) * UNIT).toFixed(1)}k), then <b>fall</b> as the curve saturates. Gold line = exact tangent df/dx.
            </div>
            <div className="grid sm:grid-cols-5 gap-4 items-start">
              <div className="sm:col-span-2">
                <Slider label="Spend this week" value={weekly} min={0} max={MAX_UNITS} display={`$${weekly * UNIT}k`} onChange={setWeekly} color="#B87F08" />
                <div className="mt-4 text-[14px] leading-relaxed">
                  Total effect <b className="font-mono">{weeklyY.toFixed(1)}</b>.{' '}
                  {nextInc !== null ? (
                    <>
                      The next ${UNIT}k (unit {weekly + 1}) adds <b className="font-mono text-tealdark">+{nextInc.toFixed(1)}</b>
                      {weekly > peakIncIdx && (
                        <span className="text-inkmute">
                          {' '}— past the peak increment (+{increments[peakIncIdx].toFixed(1)} on unit {peakIncIdx + 1}) and well below unit 2 (+{increments[1].toFixed(1)}).
                        </span>
                      )}
                      {weekly < peakIncIdx && (
                        <span className="text-inkmute">
                          {' '}— still before the inflection point, so increments are larger than unit 1 (+{increments[0].toFixed(1)}).
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-inkmute">At the ${MAX_UNITS * UNIT}k chart edge — lower spend to read the next ${UNIT}k increment.</span>
                  )}
                </div>
              </div>
              <div className="sm:col-span-3">
                <svg viewBox={`0 0 ${RW} ${RH}`} className="w-full h-auto block" role="img" aria-label={`Hill response at $${weekly * UNIT}k: effect ${weeklyY.toFixed(1)}`}>
                  {[0, 50, 100].map((v) => (
                    <g key={v}>
                      <line x1={rpad.left} y1={rY(v)} x2={RW - rpad.right} y2={rY(v)} stroke="#EFEAE0" />
                      <text x={rpad.left - 5} y={rY(v) + 3.5} textAnchor="end" fontSize="9" fill="#5B6470" fontFamily="Inter, sans-serif">
                        {v}
                      </text>
                    </g>
                  ))}
                  {[0, 2, 4, 6, 8].map((u) => (
                    <text key={u} x={rX(u)} y={RH - 8} textAnchor="middle" fontSize="9" fill="#5B6470" fontFamily="Inter, sans-serif">
                      ${u * UNIT}k
                    </text>
                  ))}
                  {inflection !== null && inflection <= MAX_UNITS && (
                    <line x1={rX(inflection)} y1={rpad.top} x2={rX(inflection)} y2={rpad.top + rH} stroke="#9CA3AF" strokeDasharray="3 3" />
                  )}
                  <path d={curvePath} fill="none" stroke="#0B6E62" strokeWidth="2.5" />
                  <line
                    x1={rX(txLeft)}
                    y1={rY(weeklyY + slope * (txLeft - weekly))}
                    x2={rX(txRight)}
                    y2={rY(weeklyY + slope * (txRight - weekly))}
                    stroke="#B87F08"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx={rX(weekly)} cy={rY(weeklyY)} r="5" fill="#fff" stroke="#1F2328" strokeWidth="2.5" />
                </svg>
                <div className="flex items-end gap-1 mt-2 h-[64px]" aria-label="Discrete effect added by each $5k unit">
                  {increments.map((v, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`Unit ${i + 1} ($${i * UNIT}k → $${(i + 1) * UNIT}k): +${v.toFixed(2)} effect`}>
                      <span className={cn('text-[10px] font-mono', i === weekly && nextInc !== null ? 'text-ink font-bold' : 'text-inkmute')}>+{v.toFixed(0)}</span>
                      <div
                        className={cn('w-full rounded-t', i === weekly && nextInc !== null ? 'bg-teal' : i < weekly ? 'bg-sun' : 'bg-cream')}
                        style={{ height: `${(v / maxInc) * 36}px` }}
                      />
                      <span className="text-[9.5px] font-mono text-inkmute mt-0.5">{i + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <Card className="p-5 space-y-5">
            <div className="font-display text-[18px] font-semibold">Model settings</div>
            <Slider label="Weekly memory retention" value={retention} min={10} max={90} step={5} display={`${retention}%`} onChange={setRetention} color="#E8563F" hint="Share of last week's remaining adstock that carries into this week (λ)." />
            <Slider label="Half-saturation point (K)" value={halfK} min={1} max={8} display={`${halfK} units`} onChange={setHalfK} color="#B87F08" hint={`Response reaches 50 at $${halfK * UNIT}k of active adstock; inflection sits at ${inflection?.toFixed(2)} units.`} />
            <Btn color="ghost" className="w-full" onClick={() => { setSpend([...AD_PLANS[2].spend]); setRetention(50); setHalfK(3); setWeekly(3); }}>
              Reset lab
            </Btn>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Geometric adstock · Hill saturation · discrete increment vs marginal slope"
        formula="A_t = x_t + λ·A_{t−1}     f(x) = V·x^S / (x^S + K^S)     x* = K·((S−1)/(S+1))^(1/S) for S > 1"
        plain={`Media mix models (MMM) transform weekly spend with these two steps. Geometric adstock (λ = ${lam.toFixed(2)}, half-life ${halfLife.toFixed(2)} weeks) captures carryover. The Hill curve captures saturation: with S = ${SHAPE} > 1 it is convex up to x* = ${inflection?.toFixed(2)} units and concave after, whereas S ≤ 1 is concave from the first unit. Budgeting uses what the next dollar returns — either the discrete increment f(x + Δ) − f(x) for a $${UNIT}k step or the instantaneous derivative df/dx — not average ROAS. Burst vs always-on has no universal winner: it depends on both λ and where active adstock sits on the curve.`}
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/85 leading-relaxed">
            Live: λ = {lam.toFixed(2)} · half-life {halfLife.toFixed(2)} wk · K = {halfK} · S = {SHAPE} · inflection {inflection?.toFixed(3)} units · week {focusWeek + 1}: discrete next-${UNIT}k gain {nextUnit !== null ? `+${nextUnit.toFixed(2)}` : '—'}, exact df/dx {instSlope !== null ? instSlope.toFixed(2) : '—'} per unit · explorer df/dx at ${weekly * UNIT}k = {slope.toFixed(2)}
          </div>
        }
      />
    </div>
  );
}
