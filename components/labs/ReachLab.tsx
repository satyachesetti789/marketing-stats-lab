import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { dispersionFromSkew, makeKidWeights, pickWeighted } from '../../utils/toys';
import { Btn, Card, Experiment, Experiments, Insight, LessonHeader, PersonDot, Predict, Slider, Tile, UnderTheHood } from '../kit';

interface Props {
  onComplete: () => void;
}

type Point = { served: number; reach: number };
type Game = {
  seen: number[];
  served: number;
  wasted: number;
  history: Point[];
  hits: number[];
  withCap: number;
  atHeavy: number;
  maxReach: number;
};

const PEOPLE = 100;
const SKY = '#2E86DE';

const emptyGame = (): Game => ({
  seen: new Array<number>(PEOPLE).fill(0),
  served: 0,
  wasted: 0,
  history: [],
  hits: [],
  withCap: 0,
  atHeavy: 0,
  maxReach: 0,
});

export function ReachLab({ onComplete }: Props) {
  const [heavy, setHeavy] = useState(30);
  const [capOn, setCapOn] = useState(false);
  const [capN, setCapN] = useState(4);
  const [weights, setWeights] = useState<number[]>(() => makeKidWeights(dispersionFromSkew(30)));
  const [game, setGame] = useState<Game>(emptyGame);
  const queue = useRef(0);
  const streamTimer = useRef<number | null>(null);
  const params = useRef({ weights, capOn, capN, heavy });
  params.current = { weights, capOn, capN, heavy };

  useEffect(() => {
    queue.current = 0;
    setWeights(makeKidWeights(dispersionFromSkew(heavy)));
    setGame(emptyGame());
  }, [heavy]);

  useEffect(() => {
    if (game.hits.length === 0) return;
    const t = window.setTimeout(() => setGame((g) => ({ ...g, hits: [] })), 450);
    return () => window.clearTimeout(t);
  }, [game.served, game.hits.length]);

  useEffect(
    () => () => {
      if (streamTimer.current !== null) window.clearInterval(streamTimer.current);
    },
    []
  );

  const serveBatch = (count: number) => {
    const { weights: w, capOn: on, capN: cn, heavy: hv } = params.current;
    setGame((prev) => {
      const c = [...prev.seen];
      const hits: number[] = [];
      let wasted = prev.wasted;
      let withCap = prev.withCap;
      let atHeavy = prev.atHeavy;
      let served = prev.served;
      for (let i = 0; i < count; i++) {
        served++;
        if (on) withCap++;
        if (hv >= 70) atHeavy++;
        let idx = pickWeighted(w);
        if (on) {
          let tries = 0;
          while (c[idx] >= cn && tries < 5) {
            idx = Math.floor(Math.random() * PEOPLE);
            tries++;
          }
          if (c[idx] >= cn) {
            wasted++;
            continue;
          }
          if (tries > 0 && Math.random() < 0.25) {
            wasted++;
            continue;
          }
        }
        c[idx]++;
        hits.push(idx);
      }
      const reach = c.filter((x) => x > 0).length;
      const history =
        prev.history.length === 0 || Math.floor(served / 10) > Math.floor(prev.served / 10)
          ? [...prev.history, { served, reach }]
          : prev.history;
      return { seen: c, served, wasted, history, hits, withCap, atHeavy, maxReach: Math.max(prev.maxReach, reach) };
    });
  };

  const stream = (count: number) => {
    queue.current += count;
    if (streamTimer.current !== null) return;
    streamTimer.current = window.setInterval(() => {
      if (queue.current <= 0) {
        if (streamTimer.current !== null) window.clearInterval(streamTimer.current);
        streamTimer.current = null;
        return;
      }
      const batch = Math.min(4, queue.current);
      queue.current -= batch;
      serveBatch(batch);
    }, 50);
  };

  const reset = () => {
    queue.current = 0;
    setGame(emptyGame());
  };
  const toggleCap = () => {
    setCapOn((v) => !v);
    setGame((g) => ({ ...g, withCap: 0 }));
  };

  const { seen, served, wasted, history } = game;
  const reach = seen.filter((c) => c > 0).length;
  const over = seen.filter((c) => c > capN).length;
  const delivered = seen.reduce((s, c) => s + c, 0);

  const experiments: Experiment[] = [
    { id: 'serve100', text: 'Serve 100 impressions. Count the people who never saw the ad.', done: served >= 100 },
    { id: 'cap', text: 'Turn on the frequency cap, then serve 100 more impressions. Does reach go up?', done: capOn && game.withCap >= 100 },
    { id: 'heavy', text: 'Move "heavy-user concentration" to 70 or more and serve 100 impressions. Count the over-exposed people.', done: heavy >= 70 && game.atHeavy >= 100 },
    { id: 'reach80', text: 'Keep serving until at least 80 of 100 people have seen the ad. How many impressions did it take?', done: game.maxReach >= 80 },
  ];
  const allDone = experiments.every((c) => c.done);
  useEffect(() => {
    if (allDone) onComplete();
  }, [allDone, onComplete]);

  const insight =
    served === 0
      ? 'Press "Serve 10" to start. Each impression lands on a random person — but random does not mean evenly spread. Heavy users (bigger circles of attention) receive far more than their share.'
      : over >= 5 && !capOn
        ? `${over} people have already seen the ad more than ${capN} times — that is wear-out and wasted budget. Turn on the frequency cap and serve more to see what changes.`
        : capOn && wasted > 0
          ? `With the cap on, impressions bounce off saturated people and find new ones: reach is now ${reach}%. The cost is ${wasted} impressions that could not be placed (shown as "wasted").`
          : `${100 - reach} people have still never seen the ad, while the heaviest user has seen it ${Math.max(...seen)} times. Every extra impression reaches fewer new people than the one before.`;

  const CW = 320;
  const CH = 150;
  const maxX = Math.max(100, served);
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
            <div className="grid grid-cols-10 gap-1 sm:gap-2 justify-items-center max-w-[520px] mx-auto">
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
            <Tile label="Avg frequency" value={reach ? `${(delivered / reach).toFixed(1)}` : '0'} sub="impressions per reached person" />
            <Tile label="Not reached" value={`${100 - reach}`} sub="people" color="#5B6470" />
            <Tile label="Over-exposed" value={`${over}`} sub={`saw it more than ${capN} times`} color={over > 0 ? '#B33A26' : '#1F2328'} />
            <Tile label="Wasted" value={`${wasted}`} sub="could not be placed under the cap" color={wasted > 0 ? '#B87F08' : '#1F2328'} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="p-4">
              <div className="font-display text-[16px] font-semibold mb-1">Reach grows fast, then flattens</div>
              <div className="text-[12.5px] text-inkmute mb-2">Each point = after 10 more impressions. Dashed line = if every impression reached someone new.</div>
              <svg viewBox={`0 0 ${CW} ${CH}`} className="w-full h-auto block">
                {[0, 25, 50, 75, 100].map((v) => (
                  <g key={v}>
                    <line x1={20} y1={py(v)} x2={CW - 10} y2={py(v)} stroke="#EFEAE0" />
                    <text x={16} y={py(v) + 3.5} textAnchor="end" fontSize="9" fill="#5B6470" fontFamily="Inter, sans-serif">
                      {v}
                    </text>
                  </g>
                ))}
                <line x1={px(0)} y1={py(0)} x2={px(Math.min(100, maxX))} y2={py(Math.min(100, maxX))} stroke="#9CA3AF" strokeDasharray="4 3" />
                {history.length > 1 && (
                  <>
                    <path d={`${line} L ${px(last.served)} ${py(0)} L ${px(history[0].served)} ${py(0)} Z`} fill={SKY} fillOpacity="0.1" />
                    <path d={line} fill="none" stroke={SKY} strokeWidth="2.5" strokeLinejoin="round" />
                  </>
                )}
                {last && <circle cx={px(last.served)} cy={py(last.reach)} r="5" fill="#fff" stroke={SKY} strokeWidth="2.5" />}
                <text x={CW - 10} y={CH - 2} textAnchor="end" fontSize="9" fill="#5B6470" fontFamily="Inter, sans-serif">
                  impressions served →
                </text>
              </svg>
            </Card>
            <Card className="p-4">
              <div className="font-display text-[16px] font-semibold mb-1">How many times did each person see it?</div>
              <div className="text-[12.5px] text-inkmute mb-2">A tall grey bar at 0 means many people were never reached.</div>
              <div className="flex items-end gap-1.5 h-[120px]">
                {buckets.map((count, k) => (
                  <div key={k} className="flex-1 flex flex-col items-center justify-end h-full">
                    <span className="text-[10px] font-mono text-inkmute">{count > 0 ? count : ''}</span>
                    <div
                      className="w-full rounded-t-md transition-all duration-300"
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
              display={heavy === 0 ? 'even' : heavy >= 70 ? 'very concentrated' : `${heavy}`}
              onChange={setHeavy}
              color={SKY}
              hint="0 = everyone equally likely to see an ad. 100 = a handful of heavy users receive most impressions."
            />
            <button
              type="button"
              onClick={toggleCap}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors ${
                capOn ? 'border-teal bg-teal/10' : 'border-line bg-paper hover:border-ink'
              }`}
            >
              <div>
                <div className="font-semibold text-[14px]">Frequency cap: max {capN} per person</div>
                <div className="text-[12.5px] text-inkmute">Extra impressions are re-directed to unreached people; some cannot be placed.</div>
              </div>
              <span className={`w-11 h-6 rounded-full p-0.5 flex transition-colors shrink-0 ${capOn ? 'bg-teal justify-end' : 'bg-[#CFC7B8] justify-start'}`}>
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </span>
            </button>
            <Slider label="Cap limit" value={capN} min={2} max={8} display={`${capN} impressions`} onChange={setCapN} color="#129B8A" />
            <div className="grid grid-cols-3 gap-2">
              <Btn color="sky" onClick={() => serveBatch(1)}>1</Btn>
              <Btn color="sky" onClick={() => stream(10)}>10</Btn>
              <Btn color="sky" onClick={() => stream(100)}>100</Btn>
            </div>
            <div className="text-center text-[13px] text-inkmute">
              <b className="text-ink font-mono">{served}</b> impressions served · <b className="text-ink font-mono">{delivered}</b> placed
            </div>
            <Btn color="ghost" className="w-full" onClick={reset}>
              <RotateCcw className="w-4 h-4" /> New audience
            </Btn>
          </Card>
          <Experiments items={experiments} />
        </aside>
      </div>

      <UnderTheHood
        term="Reach · frequency · negative binomial exposure"
        formula="GRPs = Reach% × Avg Frequency      X ~ NegBin(r, μ)      P(X=0) = [r/(r+μ)]^r"
        plain="Impressions are allocated by auction, not evenly. Because heavy users are far more likely to be exposed, the number of ads a person sees follows a negative-binomial (over-dispersed Poisson) distribution — so even 100 impressions per 100 people leave roughly a third unreached while a few people see it many times (wear-out). The heavy-user slider is the dispersion parameter r. Frequency capping trades some auction efficiency (wasted impressions) for broader reach."
        extra={
          <div className="sm:col-span-2 rounded-xl bg-white/10 p-4 font-mono text-[13px] text-white/80">
            Live: {served} served · reach {reach}% · avg frequency {reach ? (delivered / reach).toFixed(2) : '0'} · dispersion r = {dispersionFromSkew(heavy).toFixed(2)}
          </div>
        }
      />
    </div>
  );
}
