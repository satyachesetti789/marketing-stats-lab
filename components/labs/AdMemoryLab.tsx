import { useEffect, useMemo, useState } from 'react';
import { computeGeometricAdstock, hillResponse } from '../../utils/stats';
import { Btn, Card, Experiment, Experiments, Insight, LessonHeader, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

const WEEKS = 16;
const UNIT = 5; // $k per spend unit
const SHAPE = 1.8;
const SUN = '#B87F08';

const PLANS = [
  { id: 'burst', label: 'Burst', spend: [4, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'pulse', label: 'Pulsing', spend: [2, 2, 2, 0, 0, 2, 2, 2, 0, 0, 2, 2, 2, 0, 0, 0] },
  { id: 'steady', label: 'Always-on', spend: Array<number>(WEEKS).fill(1) },
];

export function AdMemoryLab({ onComplete }: Props) {
  const [spend, setSpend] = useState<number[]>([...PLANS[2].spend]);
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
  const halfLife = lam > 0.02 ? Math.log(0.5) / Math.log(lam) : 0;
  const lastActive = spend.reduce((idx, s, i) => (s > 0 ? i : idx), 0);
  const carryShare = adstock[lastActive] > 0 ? 1 - spend[lastActive] / adstock[lastActive] : 0;
  const nextUnit = hillResponse(adstock[lastActive] + 1, halfK, SHAPE, 100) - hillResponse(adstock[lastActive], halfK, SHAPE, 100);

  const planTotals = PLANS.map((p) => {
    const ad = computeGeometricAdstock(p.spend, lam);
    return { ...p, total: ad.reduce((s, a) => s + hillResponse(a, halfK, SHAPE, 100), 0) };
  });
  const best = planTotals.reduce((b, p) => (p.total > b.total ? p : b));

  const clickWeek = (i: number) => {
    setClicked(true);
    setSpend((prev) => prev.map((s, j) => (j === i ? (s + 1) % 5 : s)));
  };
  const applyPlan = (p: (typeof PLANS)[number]) => {
    setSpend([...p.spend]);
    setUsed((u) => (u.includes(p.id) ? u : [...u, p.id]));
  };

  const earlierShare = spend.some((x, t) => adstock[t] > 0.5 && x / adstock[t] < 0.5);
  const experiments: Experiment[] = [
    { id: 'click', text: 'Click any week to add spend, then watch the "memory" line keep rising after spending stops.', done: clicked },
    { id: 'compare', text: 'Set memory retention to 80%, then compare Burst with Always-on. Which plan wins now?', done: retention >= 80 && used.includes('burst') && used.includes('steady') },
    { id: 'carry', text: 'Find a week where more than half of the audience memory comes from earlier weeks\' spend.', done: earlierShare },
    { id: 'curve', text: 'In the response explorer, move weekly spend to 8 units and compare the first and last increment.', done: weekly >= 8 },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const insight =
    totalSpend === 0
      ? 'Pick a plan or click weeks to start spending. Bars are weekly spend, the line is how much of it the audience still "remembers", and the shaded area is the resulting sales effect.'
      : lam >= 0.7
        ? `With a ${halfLife.toFixed(1)}-week memory, effects pile up week after week. At these settings ${best.label} produces the most total effect (${best.total.toFixed(0)}) — steady spend keeps the audience in the efficient part of the response curve instead of pushing it into saturation.`
        : lam <= 0.3
          ? `Memory fades fast here (half-life ${halfLife.toFixed(1)} weeks), so effects barely carry over between weeks. ${best.label} wins with ${best.total.toFixed(0)} total effect — concentrating spend builds a bigger peak before the audience saturates.`
          : `In week ${lastActive + 1}, ${Math.round(carryShare * 100)}% of the audience's "memory" comes from earlier weeks' spending. The first dollars of any week produce the most sales; each extra dollar adds less (see the response curve below).`;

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
  const maxX = 8;
  const rX = (u: number) => rpad.left + (u / maxX) * rW;
  const rY = (v: number) => rpad.top + rH - (v / 100) * rH;
  const curvePath = Array.from({ length: 81 })
    .map((_, i) => {
      const u = (i / 80) * maxX;
      return `${i === 0 ? 'M' : 'L'} ${rX(u).toFixed(1)} ${rY(hillResponse(u, halfK, SHAPE, 100)).toFixed(1)}`;
    })
    .join(' ');
  const increments = useMemo(() => {
    const out: number[] = [];
    let prev = 0;
    for (let k = 1; k <= 8; k++) {
      const h = hillResponse(k, halfK, SHAPE, 100);
      out.push(h - prev);
      prev = h;
    }
    return out;
  }, [halfK]);
  const nextInc = increments[weekly] ?? 0;
  const slope = (hillResponse(weekly + 0.5, halfK, SHAPE, 100) - hillResponse(weekly - 0.5, halfK, SHAPE, 100));
  const tx1 = rX(Math.max(0, weekly - 1.5));
  const tx2 = rX(Math.min(maxX, weekly + 1.5));

  const hoverText =
    hover !== null
      ? `Week ${hover + 1} · spend $${spend[hover] * UNIT}k · memory ${adstock[hover].toFixed(2)} units · sales effect ${effect[hover].toFixed(0)}`
      : 'Hover a week for details · click to add or remove spend';

  return (
    <div className="space-y-6">
      <LessonHeader
        kicker="Lab 02 · Media mix modeling"
        title="Ad memory and diminishing returns"
        intro="You are planning 16 weeks of budget for one channel. Two things decide the outcome: how long the audience remembers an ad (so last week's spend still works this week), and saturation (the first dollars of a week produce far more sales than the last ones). Set a weekly plan and watch both effects at play."
        color={SUN}
      />

      <Predict question="Same total budget for 16 weeks. Which schedule produces more total sales?" options={['All at once in a 3-week burst', 'Spread evenly every week', 'It depends on how long people remember the ad']} />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-4 sm:p-5" color="#F5B82E">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="font-display text-[18px] font-semibold">16-week plan</div>
              <div className="flex flex-wrap gap-1.5">
                {PLANS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPlan(p)}
                    className={`px-3 py-1.5 rounded-lg border text-[13px] font-semibold transition-colors ${
                      spend.join() === p.spend.join() ? 'bg-ink text-white border-ink' : 'bg-paper border-line hover:border-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" onMouseLeave={() => setHover(null)}>
              {[0, 50, 100].map((v) => (
                <g key={v}>
                  <line x1={pad.left} y1={yEff(v)} x2={W - pad.right} y2={yEff(v)} stroke="#EFEAE0" />
                  <text x={pad.left - 6} y={yEff(v) + 3.5} textAnchor="end" fontSize="9.5" fill="#5B6470" fontFamily="Inter, sans-serif">
                    {v}
                  </text>
                </g>
              ))}
              <path d={effArea} fill="#129B8A" fillOpacity="0.14" />
              <path d={effPath} fill="none" stroke="#129B8A" strokeWidth="1.5" strokeDasharray="3 3" />
              {spend.map((s, i) => {
                const h = (s / 4) * plotH * 0.9;
                const active = hover === i;
                return (
                  <g key={i} onMouseEnter={() => setHover(i)} onClick={() => clickWeek(i)} className="cursor-pointer">
                    <rect x={pad.left + i * bw} y={pad.top} width={bw} height={plotH} fill={active ? '#1F2328' : 'transparent'} fillOpacity={active ? 0.05 : 0} />
                    <rect x={pad.left + i * bw + bw * 0.28} y={base - h} width={bw * 0.44} height={Math.max(0, h)} rx={3} fill="#2E86DE" fillOpacity={active ? 1 : 0.8} />
                    <text x={pad.left + (i + 0.5) * bw} y={base + 15} textAnchor="middle" fontSize="9.5" fill="#5B6470" fontFamily="Inter, sans-serif">
                      {i + 1}
                    </text>
                  </g>
                );
              })}
              <path d={adPath} fill="none" stroke="#E8563F" strokeWidth="2.5" strokeLinejoin="round" />
              <line x1={pad.left} y1={base} x2={W - pad.right} y2={base} stroke="#CFC7B8" />
            </svg>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[12.5px]">
              <div className="flex flex-wrap gap-4 text-inkmute">
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-sky inline-block" /> weekly spend</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-4 h-0.5 bg-coral inline-block" /> audience memory (adstock)</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 bg-teal/20 border border-teal inline-block" /> sales effect</span>
              </div>
              <span className="font-mono text-[12px] text-inkmute tabular-nums">{hoverText}</span>
            </div>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Tile label="Total effect" value={total.toFixed(0)} sub={`from $${(totalSpend * UNIT).toFixed(0)}k spend`} color="#0B6E62" />
            <Tile label="Memory half-life" value={halfLife === 0 ? '0 wk' : `${halfLife.toFixed(1)} wk`} sub={`retention ${retention}% / week`} color="#B33A26" />
            <Tile label="Carried over" value={totalSpend ? `${Math.round(carryShare * 100)}%` : '—'} sub={`of week ${lastActive + 1}'s memory is older spend`} color="#1B5FAE" />
            <Tile label="Next $5k adds" value={totalSpend ? nextUnit.toFixed(0) : '—'} sub={`effect in week ${lastActive + 1}`} color="#B87F08" />
          </div>

          <Card className="p-5">
            <div className="font-display text-[18px] font-semibold">Which plan wins at these settings?</div>
            <div className="text-[13.5px] text-inkmute mt-0.5 mb-3">Same $240k total budget, three schedules, computed with the memory and saturation you chose.</div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {planTotals.map((p) => (
                <button key={p.id} type="button" onClick={() => applyPlan(p)} className={`text-left p-3 rounded-xl border transition-colors ${spend.join() === p.spend.join() ? 'border-ink' : 'border-line hover:border-ink'}`}>
                  <div className="flex items-baseline justify-between gap-1 text-[14px]">
                    <span className="font-semibold">{p.label}</span>
                    <span className="font-mono font-semibold tabular-nums" style={{ color: p.id === best.id ? '#0B6E62' : '#1F2328' }}>
                      {p.total.toFixed(0)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-cream overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-300" style={{ width: `${(p.total / best.total) * 100}%`, background: p.id === best.id ? '#129B8A' : '#9CA3AF' }} />
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Insight text={insight} tone={lam >= 0.7 || lam <= 0.3 ? 'good' : 'neutral'} />

          <Card className="p-5">
            <div className="font-display text-[18px] font-semibold">Response explorer: what the next dollar buys</div>
            <div className="text-[13.5px] text-inkmute mt-0.5 mb-4">A single week with a fresh audience. Move the spend and watch what each extra $5k adds.</div>
            <div className="grid sm:grid-cols-5 gap-4 items-start">
              <div className="sm:col-span-2">
                <Slider label="Spend this week" value={weekly} min={0} max={8} display={`$${weekly * UNIT}k`} onChange={setWeekly} color="#B87F08" />
                <div className="mt-4 text-[14px] leading-relaxed">
                  Total effect <b className="font-mono">{hillResponse(weekly, halfK, SHAPE, 100).toFixed(0)}</b>. The next $5k would add{' '}
                  <b className="font-mono text-tealdark">{nextInc.toFixed(0)}</b>
                  {weekly >= 5 && <span className="text-inkmute"> — well below what the first $5k added ({increments[0].toFixed(0)}).</span>}
                </div>
              </div>
              <div className="sm:col-span-3">
                <svg viewBox={`0 0 ${RW} ${RH}`} className="w-full h-auto block">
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
                  <path d={curvePath} fill="none" stroke="#0B6E62" strokeWidth="2.5" />
                  <line
                    x1={tx1}
                    y1={rY(hillResponse(weekly, halfK, SHAPE, 100) - slope * (weekly - Math.max(0, weekly - 1.5)))}
                    x2={tx2}
                    y2={rY(hillResponse(weekly, halfK, SHAPE, 100) + slope * (Math.min(maxX, weekly + 1.5) - weekly))}
                    stroke="#B87F08"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx={rX(weekly)} cy={rY(hillResponse(weekly, halfK, SHAPE, 100))} r="5" fill="#fff" stroke="#1F2328" strokeWidth="2.5" />
                </svg>
                <div className="flex items-end gap-1 mt-2 h-[56px]">
                  {increments.map((v, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                      <span className="text-[10px] font-mono text-inkmute">+{v.toFixed(0)}</span>
                      <div className={`w-full rounded-t ${i < weekly ? 'bg-sun' : 'bg-cream'}`} style={{ height: `${(v / increments[0]) * 34}px` }} />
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
            <Slider label="Weekly memory retention" value={retention} min={10} max={90} step={5} display={`${retention}%`} onChange={setRetention} color="#E8563F" hint="Share of last week's remaining ad effect that carries into this week." />
            <Slider label="Saturation point" value={halfK} min={1} max={8} display={`${halfK} units`} onChange={setHalfK} color="#B87F08" hint={`At $${halfK * UNIT}k of weekly spend the audience is half-way to its maximum response.`} />
            <Btn color="ghost" className="w-full" onClick={() => { setSpend([...PLANS[2].spend]); setRetention(50); setHalfK(3); setWeekly(3); }}>
              Reset lab
            </Btn>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Adstock · Hill saturation · marginal ROAS"
        formula="A_t = x_t + λ·A_{t−1}      f(x) = V·x^S / (x^S + K^S)      mROAS = df/dx"
        plain="Media mix models (MMM) transform raw weekly spend with exactly these two steps. Adstock (λ = weekly retention) captures carry-over; the Hill curve captures saturation. Budget decisions should use marginal ROAS — what the next dollar returns — rather than average ROAS, and the best plan depends on both memory and saturation, which is why 'burst vs always-on' has no universal answer."
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/80">
            Live: λ = {lam.toFixed(2)} · half-life {halfLife.toFixed(2)} weeks · K = {halfK} · S = {SHAPE} · total effect {total.toFixed(1)} · marginal effect at week {lastActive + 1}: {nextUnit.toFixed(1)} per $5k
          </div>
        }
      />
    </div>
  );
}
