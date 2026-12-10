import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Users } from 'lucide-react';
import { mulberry32 } from '../../utils/rng';
import { computeFrequencyDistribution, fmtInt } from '../../utils/stats';
import {
  dispersionFromSkew,
  emptyReachState,
  makeKidWeights,
  stepReachDelivery,
  type ReachSimState,
} from '../../utils/toys';
import { cn } from '../../utils/cn';
import { Btn, Card, type Experiment, Experiments, Insight, LessonHeader, PersonDot, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

type Point = { served: number; reach: number };
type Game = {
  sim: ReachSimState;
  history: Point[];
  hits: number[];
  hitTick: number;
};

const PEOPLE = 100;
const SKY = '#2E86DE';

const emptyGame = (): Game => ({
  sim: emptyReachState(PEOPLE),
  history: [],
  hits: [],
  hitTick: 0,
});

function makeAudience(heavySkew: number, audienceSeed: number): number[] {
  return makeKidWeights(dispersionFromSkew(heavySkew), mulberry32(audienceSeed), PEOPLE);
}

export function ReachLab({ onComplete }: Props) {
  const [heavy, setHeavy] = useState(30);
  const [capOn, setCapOn] = useState(false);
  const [capN, setCapN] = useState(4);
  const [audienceSeed, setAudienceSeed] = useState(101);
  const [weights, setWeights] = useState<number[]>(() => makeAudience(30, 101));
  const [game, setGame] = useState<Game>(emptyGame);
  const queue = useRef(0);
  const streamTimer = useRef<number | null>(null);
  const params = useRef({ weights, capOn, capN, heavy, audienceSeed });
  params.current = { weights, capOn, capN, heavy, audienceSeed };

  const stopStream = () => {
    queue.current = 0;
    if (streamTimer.current !== null) {
      window.clearInterval(streamTimer.current);
      streamTimer.current = null;
    }
  };

  const changeSkew = (skew: number) => {
    stopStream();
    const nextSeed = audienceSeed + 1;
    setHeavy(skew);
    setAudienceSeed(nextSeed);
    setWeights(makeAudience(skew, nextSeed));
    setGame(emptyGame());
  };

  useEffect(() => {
    if (game.hits.length === 0) return;
    const tick = game.hitTick;
    const t = window.setTimeout(
      () => setGame((g) => (g.hitTick === tick ? { ...g, hits: [] } : g)),
      450
    );
    return () => window.clearTimeout(t);
  }, [game.hitTick, game.hits.length]);

  useEffect(() => stopStream, []);

  const serveBatch = (count: number) => {
    const { weights: w, capOn: on, capN: cn, heavy: hv, audienceSeed: seed } = params.current;
    setGame((prev) => {
      // Pure transition: safe if React StrictMode invokes the updater twice.
      const { state, hits } = stepReachDelivery(prev.sim, count, {
        weights: w,
        capOn: on,
        capN: cn,
        heavy: hv,
        audienceSeed: seed,
      });
      const reach = state.seen.reduce((s, c) => s + (c > 0 ? 1 : 0), 0);
      const lastPoint = prev.history[prev.history.length - 1];
      const crossedTen =
        prev.history.length === 0 || Math.floor(state.attempted / 10) > Math.floor(prev.sim.attempted / 10);
      let history = prev.history;
      if (crossedTen) {
        history = [...prev.history.filter((p) => p.served !== state.attempted), { served: state.attempted, reach }];
      } else if (lastPoint && lastPoint.served === state.attempted) {
        history = [...prev.history.slice(0, -1), { served: state.attempted, reach }];
      }
      return { sim: state, history, hits, hitTick: prev.hitTick + 1 };
    });
  };

  const stream = (count: number) => {
    queue.current += count;
    if (streamTimer.current !== null) return;
    streamTimer.current = window.setInterval(() => {
      if (queue.current <= 0) {
        stopStream();
        return;
      }
      const batch = Math.min(4, queue.current);
      queue.current -= batch;
      serveBatch(batch);
    }, 50);
  };

  /** Fresh attention weights AND fresh attempt seed. */
  const newAudience = () => {
    stopStream();
    const nextSeed = audienceSeed + 1;
    setAudienceSeed(nextSeed);
    setWeights(makeAudience(heavy, nextSeed));
    setGame(emptyGame());
  };

  /** Same people, same attempt seed — isolates cap vs no-cap choices. */
  const replayAudience = () => {
    stopStream();
    setGame(emptyGame());
  };

  const toggleCap = () => {
    setCapOn((v) => !v);
    setGame((g) => ({ ...g, sim: { ...g.sim, withCap: 0 } }));
  };

  const { seen, attempted, placed, wasted, withCap, atHeavy, maxReach } = game.sim;
  const { history } = game;
  const reach = seen.reduce((s, c) => s + (c > 0 ? 1 : 0), 0);
  const over = seen.reduce((s, c) => s + (c > capN ? 1 : 0), 0);
  const heaviest = seen.reduce((m, c) => Math.max(m, c), 0);
  const dispersion = dispersionFromSkew(heavy);

  const theory = useMemo(
    () => computeFrequencyDistribution(attempted, dispersion, 12),
    [attempted, dispersion]
  );

  const experiments: Experiment[] = [
    { id: 'serve100', text: 'Serve 100 impressions. Count the people who never saw the ad.', done: attempted >= 100 },
    { id: 'cap', text: 'Turn on the frequency cap, then serve 100 more impressions. Does reach go up?', done: capOn && withCap >= 100 },
    { id: 'heavy', text: 'Move "heavy-user concentration" to 70 or more and serve 100 impressions. Count the over-exposed people.', done: heavy >= 70 && atHeavy >= 100 },
    { id: 'reach80', text: 'Keep serving until at least 80 of 100 people have seen the ad. How many impressions did it take?', done: maxReach >= 80 },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const insight =
    attempted === 0
      ? 'Press "10" or "100" to start. Random delivery does not mean even delivery: heavy users draw far more than their share. At even odds (0 concentration), 100 random impressions still leave about 37 of 100 people unseen (1 − e⁻¹ ≈ 63.2% reach).'
      : over >= 5 && !capOn
        ? `${over} people have already seen the ad more than ${capN} times — wear-out on heavy users while ${PEOPLE - reach} people remain unseen. Turn on the frequency cap and serve more (or replay the same audience) to compare.`
        : capOn && wasted > 0
          ? `With the cap at ${capN}, saturated people redirect impressions toward eligible ones: reach is ${reach}% from ${fmtInt(placed)} placed impressions, while ${fmtInt(wasted)} redirected attempts (${((wasted / attempted) * 100).toFixed(1)}% of ${fmtInt(attempted)}) could not be placed.`
          : capOn
            ? `Cap ${capN} is active and every attempt has placed so far — nobody is above ${capN} exposures yet, or the first weighted redraw found an eligible person. Keep serving to see redirect losses appear.`
            : `${PEOPLE - reach} people have still never seen the ad, while the heaviest user has seen it ${heaviest} times. Each extra impression is more likely to land on someone already reached.`;

  const CW = 320;
  const CH = 150;
  const maxX = Math.max(100, attempted);
  const px = (v: number) => 20 + (v / maxX) * (CW - 30);
  const py = (v: number) => 10 + (1 - v / 100) * (CH - 28);
  const line = history.map((h, i) => `${i === 0 ? 'M' : 'L'} ${px(h.served).toFixed(1)} ${py(h.reach).toFixed(1)}`).join(' ');
  const last = history[history.length - 1];
  const buckets = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => seen.filter((c) => (k === 8 ? c >= 8 : c === k)).length);
  const maxBucket = Math.max(1, ...buckets);

  return (
    <div className="space-y-6">
      <LessonHeader
        kicker="Lab 03 · Reach & frequency"
        title="Who actually sees your ad?"
        intro="You buy impressions for an audience of 100 people. The ad server cannot aim perfectly: heavy users see the ad many times while others never do. Watch how reach grows, where impressions are wasted, and what a frequency cap changes."
        color={SKY}
      />

      <Predict question="You serve exactly 100 impressions to an audience of 100 people, at random. How many people will have seen the ad at least once?" options={['About 100', 'About 60 to 70', 'About 20']} />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-4 sm:p-5" color={`${SKY}55`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="font-display text-[18px] font-semibold">Audience of 100</div>
              <div className="flex flex-wrap gap-3 items-center text-[12.5px] text-inkmute">
                <span className="inline-flex items-center gap-1.5"><PersonDot size={18} /> not reached</span>
                <span className="inline-flex items-center gap-1.5"><PersonDot size={18} color="#CFE3F8" ink="#1B5FAE" /> seen 1–{capN}×</span>
                <span className="inline-flex items-center gap-1.5"><PersonDot size={18} color="#F8CFC8" ink="#B33A26" /> over {capN}×</span>
              </div>
            </div>
            <div className="grid grid-cols-10 gap-1 sm:gap-2 justify-items-center max-w-[520px] mx-auto" role="img" aria-label={`${reach} of 100 people reached; ${over} above ${capN} impressions; heaviest person saw ${heaviest}`}>
              {seen.map((c, i) => (
                <PersonDot
                  key={i}
                  fluid
                  color={c === 0 ? '#ECE7DE' : c > capN ? '#F8CFC8' : '#CFE3F8'}
                  ink={c === 0 ? '#A39C8F' : c > capN ? '#B33A26' : '#1B5FAE'}
                  badge={c > 0 ? c : undefined}
                  ring={game.hits.includes(i)}
                />
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Tile label="Reach" value={`${reach}%`} sub="saw the ad at least once" color={SKY} />
            <Tile label="Avg frequency" value={reach ? (placed / reach).toFixed(1) : '0'} sub="placed impressions per reached person" />
            <Tile label="Not reached" value={`${PEOPLE - reach}`} sub="people" color="#5B6470" />
            <Tile label="Over-exposed" value={`${over}`} sub={`saw it more than ${capN} times`} color={over > 0 ? '#B33A26' : '#1F2328'} />
            <Tile label="Unplaced" value={fmtInt(wasted)} sub="attempts lost on cap redirect" color={wasted > 0 ? '#B87F08' : '#1F2328'} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="p-4">
              <div className="font-display text-[16px] font-semibold mb-1">Reach grows fast, then flattens</div>
              <div className="text-[12.5px] text-inkmute mb-2">Points roughly every 10 attempts. Dashed = every attempt reaches someone new.</div>
              <svg viewBox={`0 0 ${CW} ${CH}`} className="w-full h-auto block" role="img" aria-label={`Reach curve: ${reach}% after ${attempted} attempts`}>
                {[0, 25, 50, 75, 100].map((v) => (
                  <g key={v}>
                    <line x1={20} y1={py(v)} x2={CW - 10} y2={py(v)} stroke="#EFEAE0" />
                    <text x={16} y={py(v) + 3.5} textAnchor="end" fontSize="9" fill="#5B6470" fontFamily="Inter, sans-serif">
                      {v}
                    </text>
                  </g>
                ))}
                <line x1={px(0)} y1={py(0)} x2={px(Math.min(100, maxX))} y2={py(Math.min(100, maxX))} stroke="#9CA3AF" strokeDasharray="4 3" />
                {history.length > 1 && last && (
                  <>
                    <path d={`${line} L ${px(last.served)} ${py(0)} L ${px(history[0].served)} ${py(0)} Z`} fill={SKY} fillOpacity="0.1" />
                    <path d={line} fill="none" stroke={SKY} strokeWidth="2.5" strokeLinejoin="round" />
                  </>
                )}
                {last && <circle cx={px(last.served)} cy={py(last.reach)} r="5" fill="#fff" stroke={SKY} strokeWidth="2.5" />}
                <text x={CW - 10} y={CH - 2} textAnchor="end" fontSize="9" fill="#5B6470" fontFamily="Inter, sans-serif">
                  impression attempts →
                </text>
              </svg>
            </Card>
            <Card className="p-4">
              <div className="font-display text-[16px] font-semibold mb-1">How many times did each person see it?</div>
              <div className="text-[12.5px] text-inkmute mb-2">A tall grey bar at 0 means many people were never reached.</div>
              <div className="flex items-end gap-1.5 h-[120px]" role="img" aria-label={`Exposure counts 0 to 8+: ${buckets.join(', ')}`}>
                {buckets.map((count, k) => (
                  <div key={k} className="flex-1 flex flex-col items-center justify-end h-full">
                    <span className="text-[10px] font-mono text-inkmute">{count > 0 ? count : ''}</span>
                    <div
                      className="w-full rounded-t-md transition-[height] duration-300"
                      style={{ height: `${(count / maxBucket) * 92}px`, background: k === 0 ? '#D9D2C5' : k > capN ? '#E8563F' : SKY }}
                    />
                    <span className="text-[10px] font-mono mt-0.5">{k === 8 ? '8+' : k}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Insight text={insight} tone={over >= 5 && !capOn ? 'warn' : 'neutral'} />
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <Card className="p-5 space-y-5">
            <div className="font-display text-[18px] font-semibold">Controls</div>
            <Slider
              label="Heavy-user concentration"
              value={heavy}
              min={0}
              max={100}
              step={5}
              display={heavy === 0 ? 'even (Poisson)' : heavy >= 70 ? 'very concentrated' : `${heavy}`}
              onChange={changeSkew}
              color={SKY}
              hint={`0 = equal chance (Poisson). 100 = heavy concentration (NB r = ${dispersion.toFixed(2)}). Changing this draws a fresh audience.`}
            />
            <button
              type="button"
              role="switch"
              aria-checked={capOn}
              onClick={toggleCap}
              className={cn(
                'w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors',
                capOn ? 'border-teal bg-teal/10' : 'border-line bg-paper hover:border-ink'
              )}
            >
              <div>
                <div className="font-semibold text-[14px]">Frequency cap: max {capN} per person</div>
                <div className="text-[12.5px] text-inkmute">Saturated draws get one weighted redraw among eligible people; 15% of redirects go unplaced.</div>
              </div>
              <span className={cn('w-11 h-6 rounded-full p-0.5 flex transition-colors shrink-0', capOn ? 'bg-teal justify-end' : 'bg-[#CFC7B8] justify-start')} aria-hidden="true">
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </span>
            </button>
            <Slider label="Cap limit" value={capN} min={2} max={8} display={`${capN} impressions`} onChange={setCapN} color="#129B8A" />
            <div className="grid grid-cols-3 gap-2">
              <Btn color="sky" onClick={() => serveBatch(1)} title="Serve 1 impression">+1</Btn>
              <Btn color="sky" onClick={() => stream(10)} title="Stream 10 impressions">+10</Btn>
              <Btn color="sky" onClick={() => stream(100)} title="Stream 100 impressions">+100</Btn>
            </div>
            <div className="text-center text-[13px] text-inkmute">
              <b className="text-ink font-mono">{fmtInt(attempted)}</b> attempted · <b className="text-ink font-mono">{fmtInt(placed)}</b> placed · <b className="text-ink font-mono">{fmtInt(wasted)}</b> unplaced
            </div>
            <div className="grid grid-cols-1 gap-2">
              <Btn color="ghost" className="w-full" onClick={newAudience} title="Draw new attention weights and a fresh attempt sequence">
                <Users className="w-4 h-4" /> New audience
              </Btn>
              <Btn color="ghost" size="sm" className="w-full" onClick={replayAudience} title="Clear impressions but keep these exact people and random sequence">
                <RotateCcw className="w-4 h-4" /> Replay same audience
              </Btn>
            </div>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Reach · frequency · negative binomial (Poisson–Gamma) exposure"
        formula="GRPs = Reach% × Avg Freq     X ~ NegBin(r, μ), μ = GRP/100     P(X=0) = (r/(r+μ))^r"
        plain="Impressions are won in auctions, not dealt out evenly. Gamma-distributed attention across people turns Poisson arrivals into a Negative Binomial exposure count: small r means heavy concentration (many zero-exposure people alongside a few heavily exposed ones), while r → ∞ recovers Poisson (reach 1 − e^−μ). The benchmark below evaluates the exact NB/Poisson formulas over full support — no histogram truncation. Capping trades some unplaceable redirected attempts for broader reach."
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/85 leading-relaxed">
            Live sim: {fmtInt(attempted)} attempted ({(attempted / PEOPLE).toFixed(0)} GRPs) · {fmtInt(placed)} placed + {fmtInt(wasted)} unplaced · reach {reach}% · avg freq {reach ? (placed / reach).toFixed(2) : '0.00'} · r = {dispersion >= 45 ? '∞ (Poisson)' : dispersion.toFixed(3)}
            <br />
            Uncapped {dispersion >= 45 ? 'Poisson' : 'NB'} benchmark at {fmtInt(attempted)} GRPs: reach {theory.reachPct.toFixed(1)}% · avg freq {theory.avgFreq.toFixed(2)} · P(0) = {(100 - theory.reachPct).toFixed(1)}% · P(12+) = {(theory.bins[theory.bins.length - 1].probability * 100).toFixed(2)}%
          </div>
        }
      />
    </div>
  );
}
