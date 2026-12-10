import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { simulateHoldout } from '../../utils/holdoutSim';
import {
  computeIncrementality,
  fmtCurrency,
  newcombeDiffInterval,
  normalInv,
} from '../../utils/stats';
import { cn } from '../../utils/cn';
import { Btn, Card, type Experiment, Experiments, Insight, LessonHeader, PersonDot, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

const N = 40;
const PRICE = 40; // average order value, $
const COST = 200; // campaign cost, $
const TEAL = '#129B8A';

export function IncrementalityLab({ onComplete }: Props) {
  const [baseline, setBaseline] = useState(30);
  const [adLift, setAdLift] = useState(15);
  const [marginPct, setMarginPct] = useState(60);
  const [seed, setSeed] = useState(1);
  const [reruns, setReruns] = useState(0);
  const [sawHigh, setSawHigh] = useState(false);

  // Seeded & pure: StrictMode double-render / double-memo produces identical draws.
  const data = useMemo(() => simulateHoldout(baseline, adLift, seed, N), [baseline, adLift, seed]);

  useEffect(() => {
    if (baseline >= 80) setSawHigh(true);
  }, [baseline]);

  const reported = data.expBuy.reduce((s, b) => s + (b ? 1 : 0), 0);
  const holdout = data.holdBuy.reduce((s, b) => s + (b ? 1 : 0), 0);
  const econ = useMemo(
    () =>
      computeIncrementality({
        nExposed: N,
        nHoldout: N,
        exposedConversions: reported,
        holdoutConversions: holdout,
        aov: PRICE,
        spend: COST,
        grossMargin: marginPct / 100,
      }),
    [reported, holdout, marginPct]
  );
  const [liftCiLo, liftCiHi] = useMemo(
    () => newcombeDiffInterval(reported / N, holdout / N, N, N, normalInv(0.975)),
    [reported, holdout]
  );

  const { incremental, profitable, wouldBuyAnywayPer10, causedByAdPer10 } = econ;
  const wouldText = wouldBuyAnywayPer10 === null ? '—' : `≈${wouldBuyAnywayPer10} of 10`;
  const causedText = causedByAdPer10 === null ? '—' : `≈${causedByAdPer10} of 10`;
  const liftPp = econ.liftRate * 100;
  const marginNote = marginPct === 100 ? '100% margin: incremental revenue = contribution' : `${marginPct}% gross margin`;

  const experiments: Experiment[] = [
    { id: 'high', text: 'Raise "baseline purchase intent" to 80%. What happens to incremental purchases?', done: sawHigh },
    { id: 'inflated', text: 'Find settings where the platform reports 20 or more purchases but the ad only caused 5 or fewer.', done: reported >= 20 && incremental <= 5 },
    { id: 'rerun', text: 'Re-run the test three times with the same settings and watch the incremental number wobble — that is sampling noise.', done: reruns >= 3 },
    { id: 'good', text: 'Make ad lift ≥30% with baseline intent ≤15% and clear break-even after gross margin.', done: adLift >= 30 && baseline <= 15 && profitable },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const insight =
    reported === 0
      ? `No purchases were reported in either group this draw, so per-10 shares are undefined. The 95% CI on the rate gap is [${(liftCiLo * 100).toFixed(1)}, +${(liftCiHi * 100).toFixed(1)} pp] — ${N} people per arm can only detect large lifts.`
      : incremental < 0
        ? `The holdout bought more than the exposed group this time (${holdout} vs ${reported}), giving a noisy ${liftPp.toFixed(1)} pp gap (95% CI [${(liftCiLo * 100).toFixed(1)}, ${(liftCiHi * 100).toFixed(1)} pp]). With ${N} people per arm that happens by chance — negative “caused” purchases are estimation noise, not people un-buying because of the ad. Re-run to see it move.`
        : profitable
          ? `Of ~10 purchases the platform credits to the campaign, roughly ${wouldBuyAnywayPer10} would have happened anyway (matching the holdout rate) and ~${causedByAdPer10} were caused by the ad. Those ${incremental} incremental purchases generate ${fmtCurrency(econ.incrementalRevenue)} revenue → ${fmtCurrency(econ.incrementalContribution)} contribution at ${marginPct}% margin, clearing the ${fmtCurrency(COST)} spend (net ${fmtCurrency(econ.netContribution)}). iROAS ${econ.iRoas.toFixed(2)}× beats the ${econ.breakEvenRoas.toFixed(2)}× break-even.`
          : `The platform reports ${reported} purchases (${econ.reportedRoas.toFixed(2)}× reported ROAS), but ~${wouldBuyAnywayPer10} in 10 match the holdout baseline and only ~${causedByAdPer10} in 10 are incremental (${incremental} purchases). iROAS is ${econ.iRoas.toFixed(2)}×, below the ${econ.breakEvenRoas.toFixed(2)}× needed at ${marginPct}% margin: ${fmtCurrency(econ.incrementalContribution)} contribution vs ${fmtCurrency(COST)} spend (${fmtCurrency(econ.netContribution)} net).`;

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
              <div className="text-[13px] text-inkmute mb-3">Purchases the platform reports: <b className="text-ink">{reported}</b> of {N}</div>
              {group(data.expIntent, data.expBuy)}
            </Card>
            <Card className="p-4" color={`${TEAL}88`}>
              <div className="font-display text-[18px] font-semibold text-tealdark">Holdout group · ad suppressed</div>
              <div className="text-[13px] text-inkmute mb-3">Purchases without the ad: <b className="text-ink">{holdout}</b> of {N}</div>
              {group(data.holdIntent, data.holdBuy)}
            </Card>
          </div>

          <div className="flex flex-wrap gap-4 text-[13px] text-inkmute px-1">
            <span className="inline-flex items-center gap-1.5"><PersonDot size={18} color="#ECE7DE" ink="#A39C8F" intent /> already intended to buy</span>
            <span className="inline-flex items-center gap-1.5"><PersonDot size={18} color="#CFE3F8" ink="#1B5FAE" mark="check" /> purchased</span>
            <span className="inline-flex items-center gap-1.5"><PersonDot size={18} /> did not purchase</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Tile label="Platform reports" value={`${reported}`} sub={`${((reported / N) * 100).toFixed(1)}% of exposed`} color="#B87F08" />
            <Tile label="Holdout purchases" value={`${holdout}`} sub={`${((holdout / N) * 100).toFixed(1)}% with no ad`} color={TEAL} />
            <Tile label="Incremental" value={`${reported} − ${holdout} = ${incremental}`} sub={`${liftPp >= 0 ? '+' : ''}${liftPp.toFixed(1)} pp rate gap (equal n)`} color="#0B6E62" />
            <Tile label="Would buy anyway" value={wouldText} sub="holdout share of reported (clamped)" color="#B33A26" />
            <Tile label="Caused by the ad" value={causedText} sub="incremental share of reported" color="#0B6E62" />
            <Tile
              label="iROAS vs break-even"
              value={`${econ.iRoas.toFixed(2)}× / ${econ.breakEvenRoas.toFixed(2)}×`}
              sub={marginNote}
              color={profitable ? '#2F7D33' : '#B33A26'}
            />
          </div>

          <Card className="p-5" color={profitable ? '#4CAF50' : '#E8563F'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 text-[14px] text-inkmute">
                <div className="font-display text-[18px] font-semibold text-ink">Was the campaign worth it?</div>
                <div>
                  Incremental revenue: {incremental} × ${PRICE} = <b className="text-ink">{fmtCurrency(econ.incrementalRevenue)}</b>
                </div>
                <div>
                  Contribution ({marginPct}% margin): <b className="text-ink">{fmtCurrency(econ.incrementalContribution)}</b> − spend <b className="text-ink">{fmtCurrency(COST)}</b> ={' '}
                  <b className={profitable ? 'text-leafdark' : 'text-coraldark'}>{fmtCurrency(econ.netContribution)} net</b>
                </div>
                <div className="text-[12.5px]">
                  Break-even iROAS = 1 / {(marginPct / 100).toFixed(2)} = <b className="text-ink">{econ.breakEvenRoas.toFixed(2)}×</b>
                  {marginPct < 100 ? ` (revenue iROAS ${econ.iRoas.toFixed(2)}× × ${marginPct}% margin = ${econ.contributionRoas.toFixed(2)}× contribution return)` : ' (revenue payback: every incremental dollar is contribution)'}
                  {econ.iCpa !== null ? ` · incremental CPA ${fmtCurrency(econ.iCpa)}` : ' · incremental CPA — (no positive lift)'}
                </div>
              </div>
              <div className={cn('font-display text-[18px] font-semibold px-4 py-2 rounded-xl text-white pop shrink-0', profitable ? 'bg-leaf' : 'bg-coral')}>
                {profitable ? 'Profitable' : incremental <= 0 ? 'No positive lift' : 'Below break-even'}
              </div>
            </div>
          </Card>

          <Insight text={insight} tone={incremental < 0 || reported === 0 ? 'neutral' : profitable ? 'good' : 'warn'} />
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
              hint="Share who buy within the window even with no ad. High intent inflates platform-reported ROAS."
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
              hint={`Persuades ${adLift}% of non-intenders → true exposed rate ${(baseline + ((100 - baseline) * adLift) / 100).toFixed(1)}%.`}
            />
            <Slider
              label="Gross margin"
              value={marginPct}
              min={20}
              max={100}
              step={5}
              display={`${marginPct}%`}
              onChange={setMarginPct}
              color="#B87F08"
              hint={`Break-even iROAS = 1 / margin = ${(100 / marginPct).toFixed(2)}×.${marginPct === 100 ? ' At 100%, revenue payback equals contribution payback.' : ''}`}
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
        term="Randomized holdout · counterfactual lift · Newcombe CI · margin-adjusted iROAS"
        formula="iROAS = (p̂_exp − p̂_hold) · N_exp · AOV / spend     Break-even iROAS = 1 / gross margin"
        plain={`Ad platforms count every post-exposure conversion, which conflates selection (who saw the ad) with causation (what the ad changed). Equal-sized randomized groups here let holdout purchases estimate baseline conversions in the exposed group: baseline share = holdout / reported, incremental share = (reported − holdout) / reported. Display counters clamp to 0–10 under small-sample noise; the unclamped rate gap and its Newcombe 95% score CI stay honest about uncertainty. Profitability requires incremental contribution (iROAS × margin) to cover spend — i.e. iROAS ≥ 1 / margin (${econ.breakEvenRoas.toFixed(2)}× here).`}
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/85 leading-relaxed">
            Live: exposed {reported}/{N} ({((reported / N) * 100).toFixed(1)}%) · holdout {holdout}/{N} ({((holdout / N) * 100).toFixed(1)}%) · lift {liftPp >= 0 ? '+' : ''}{liftPp.toFixed(1)} pp · 95% Newcombe CI [{(liftCiLo * 100).toFixed(1)}, +{(liftCiHi * 100).toFixed(1)} pp] · reported ROAS {econ.reportedRoas.toFixed(2)}× · iROAS {econ.iRoas.toFixed(2)}× · contribution return {econ.contributionRoas.toFixed(2)}× · net {fmtCurrency(econ.netContribution)}
          </div>
        }
      />
    </div>
  );
}
