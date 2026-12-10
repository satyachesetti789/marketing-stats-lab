import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Btn, Card, Experiment, Experiments, Insight, LessonHeader, PersonDot, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

const N = 40;
const PRICE = 40; // average order value, $
const COST = 200; // campaign cost, $
const TEAL = '#129B8A';

function simulate(baseline: number, adLift: number) {
  const expIntent: boolean[] = [];
  const expBuy: boolean[] = [];
  const holdIntent: boolean[] = [];
  const holdBuy: boolean[] = [];
  for (let i = 0; i < N; i++) {
    const w1 = Math.random() < baseline / 100;
    expIntent.push(w1);
    expBuy.push(w1 || Math.random() < adLift / 100);
    const w2 = Math.random() < baseline / 100;
    holdIntent.push(w2);
    holdBuy.push(w2);
  }
  return { expIntent, expBuy, holdIntent, holdBuy };
}

export function IncrementalityLab({ onComplete }: Props) {
  const [baseline, setBaseline] = useState(30);
  const [adLift, setAdLift] = useState(15);
  const [seed, setSeed] = useState(1);
  const [reruns, setReruns] = useState(0);
  const [sawHigh, setSawHigh] = useState(false);
  const data = useMemo(() => simulate(baseline, adLift), [baseline, adLift, seed]);

  useEffect(() => {
    if (baseline >= 80) setSawHigh(true);
  }, [baseline]);

  const reported = data.expBuy.filter(Boolean).length;
  const holdout = data.holdBuy.filter(Boolean).length;
  const incremental = reported - holdout;
  const incRevenue = incremental * PRICE;
  const profitable = incRevenue >= COST;
  const per10 = reported ? ((reported - holdout) / reported) * 10 : 0;
  const iRoas = ((incremental * PRICE) / COST).toFixed(2);
  const claimedRoas = ((reported * PRICE) / COST).toFixed(2);

  const experiments: Experiment[] = [
    { id: 'high', text: 'Raise "baseline purchase intent" to 80%. What happens to incremental purchases?', done: sawHigh },
    { id: 'inflated', text: 'Find settings where the platform reports 20 or more purchases but the ad only caused 5 or fewer.', done: reported >= 20 && incremental <= 5 },
    { id: 'rerun', text: 'Re-run the test three times with the same settings and watch the incremental number wobble — that is sampling noise.', done: reruns >= 3 },
    { id: 'good', text: 'Make the ad lift 30% or more with baseline intent at 15% or less, so the campaign is genuinely profitable.', done: adLift >= 30 && baseline <= 15 && profitable },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const insight =
    incremental < 0
      ? `The holdout bought more than the exposed group this time (${holdout} vs ${reported}). With only ${N} people per group that happens by chance — re-run the test to see the numbers move. Small holdouts give noisy answers.`
      : per10 >= 7
        ? `The platform credits the campaign with ${reported} purchases, but ${holdout} of those people were going to buy anyway. The ad caused ${incremental}. Roughly ${Math.round(per10)} of every 10 reported purchases would have happened without the campaign.`
        : profitable
          ? `This campaign works: it caused ${incremental} extra purchases (${incRevenue.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}) for a ${COST}$ cost. About ${Math.round(per10)} in 10 reported purchases were going to happen anyway — the rest is genuine incremental effect.`
          : `The ad caused ${incremental} purchases — ${incRevenue.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} of revenue against a ${COST}$ cost. On paper the platform reports a ${claimedRoas}× ROAS; the honest incremental ROAS is ${iRoas}×, which does not cover the spend.`;

  const group = (intent: boolean[], buy: boolean[]) => (
    <div className="grid grid-cols-8 gap-1.5 sm:gap-2 justify-items-center">
      {intent.map((w, i) => (
        <div key={i} className="relative min-w-0">
          <PersonDot fluid color={buy[i] ? '#CFE3F8' : '#ECE7DE'} ink={buy[i] ? '#1B5FAE' : '#A39C8F'} intent={w} mark={buy[i] ? 'check' : undefined} />
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <LessonHeader
        kicker="Lab 04 · Incrementality"
        title="Would they have bought anyway?"
        intro="A retargeting campaign shows ads to people who recently visited your store. The ad platform reports every purchase made by someone who saw the ad — but many of those people were already going to buy. A holdout group (identical people who were not shown the ad) reveals what the campaign actually caused."
        color={TEAL}
      />

      <Predict question="The platform reports 20 purchases from people who saw the ad. How many did the ad cause?" options={['All 20', 'Some of them', 'None of them']} />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div key={seed} className="grid sm:grid-cols-2 gap-4 pop">
            <Card className="p-4" color="#F5B82E">
              <div className="font-display text-[18px] font-semibold text-sundark">Exposed group · saw the ad</div>
              <div className="text-[13px] text-inkmute mb-3">Purchases the platform reports: <b className="text-ink">{reported}</b></div>
              {group(data.expIntent, data.expBuy)}
            </Card>
            <Card className="p-4" color={`${TEAL}88`}>
              <div className="font-display text-[18px] font-semibold text-tealdark">Holdout group · ad suppressed</div>
              <div className="text-[13px] text-inkmute mb-3">Purchases without the ad: <b className="text-ink">{holdout}</b></div>
              {group(data.holdIntent, data.holdBuy)}
            </Card>
          </div>

          <div className="flex flex-wrap gap-4 text-[13px] text-inkmute px-1">
            <span className="inline-flex items-center gap-1.5"><PersonDot size={18} color="#ECE7DE" ink="#A39C8F" intent /> already intended to buy</span>
            <span className="inline-flex items-center gap-1.5"><PersonDot size={18} color="#CFE3F8" ink="#1B5FAE" mark="check" /> purchased</span>
            <span className="inline-flex items-center gap-1.5"><PersonDot size={18} /> did not purchase</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Tile label="Platform reports" value={`${reported}`} sub="purchases after seeing the ad" color="#B87F08" />
            <Tile label="Holdout purchases" value={`${holdout}`} sub="happened with no ad at all" color={TEAL} />
            <Tile label="Incremental" value={`${reported} − ${holdout} = ${incremental}`} sub="purchases caused by the ad" color="#0B6E62" />
            <Tile label="Would buy anyway" value={reported ? `${Math.round((holdout / reported) * 10)} of 10` : '—'} sub="of reported purchases" color="#B33A26" />
          </div>

          <Card className="p-5" color={profitable ? '#4CAF50' : '#E8563F'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-display text-[18px] font-semibold">Was the campaign worth it?</div>
                <div className="text-[14px] text-inkmute mt-0.5">
                  Incremental revenue {incremental} × {PRICE}$ = <b className="text-ink">{incRevenue.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}</b> · campaign cost <b className="text-ink">{COST}$</b>
                </div>
              </div>
              <div className={`font-display text-[20px] font-semibold px-4 py-2 rounded-xl text-white pop ${profitable ? 'bg-leaf' : 'bg-coral'}`}>
                {profitable ? 'Profitable' : 'Loses money'}
              </div>
            </div>
          </Card>

          <Insight text={insight} tone={profitable ? 'good' : 'warn'} />
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <Card className="p-5 space-y-5">
            <div className="font-display text-[18px] font-semibold">Campaign settings</div>
            <Slider
              label="Baseline purchase intent"
              value={baseline}
              min={0}
              max={95}
              step={5}
              display={`${baseline}%`}
              onChange={(v) => {
                setBaseline(v);
                setSeed((s) => s + 1);
              }}
              color="#E36D9C"
              hint="Share of visitors who would purchase within the window even with no advertising."
            />
            <Slider
              label="Ad lift on everyone else"
              value={adLift}
              min={0}
              max={50}
              step={5}
              display={`+${adLift}%`}
              onChange={(v) => {
                setAdLift(v);
                setSeed((s) => s + 1);
              }}
              color={TEAL}
              hint="Share of the remaining, undecided visitors that the ad convinces to purchase."
            />
            <Btn
              color="teal"
              size="lg"
              className="w-full"
              onClick={() => {
                setSeed((s) => s + 1);
                setReruns((r) => r + 1);
              }}
            >
              <RefreshCw className="w-4 h-4" /> Re-run test
            </Btn>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Incrementality · holdout tests · iROAS"
        formula="iROAS = ((p_exposed − p_holdout) × N × AOV) / spend"
        plain="Ad platforms report every conversion after an ad view or click (selection bias: people who see retargeting ads are already interested). A randomized holdout — a slice of the audience that is deliberately not shown the ad — estimates the counterfactual and isolates the causal effect. Incremental ROAS, not reported ROAS, should decide whether a campaign is profitable. Branded search and retargeting are the classic cases of impressive reported ROAS and modest incrementality."
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/80">
            Live: exposed {reported}/{N} ({((reported / N) * 100).toFixed(1)}%) · holdout {holdout}/{N} ({((holdout / N) * 100).toFixed(1)}%) · lift {((incremental / N) * 100).toFixed(1)} pp · reported ROAS {claimedRoas}× · iROAS {iRoas}×
          </div>
        }
      />
    </div>
  );
}
