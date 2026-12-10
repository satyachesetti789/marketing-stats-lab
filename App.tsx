import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Eye,
  FlaskConical,
  Home,
  Lightbulb,
  Map as MapIcon,
  MousePointerClick,
  Play,
  Send,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Btn } from './components/kit';
import { HeroDemo } from './components/HeroDemo';
import { AbTestLab } from './components/labs/AbTestLab';
import { AdMemoryLab } from './components/labs/AdMemoryLab';
import { ReachLab } from './components/labs/ReachLab';
import { IncrementalityLab } from './components/labs/IncrementalityLab';
import { BuildOptionsView } from './components/BuildOptionsView';
import { StudyRoadmapView } from './components/StudyRoadmapView';
import { LabId, ROADMAP_PHASES } from './data/roadmap';
import { parseRouteHash, parseStoredIds, toggleId, type AppMode } from './utils/progress';
import { cn } from './utils/cn';

type Mode = AppMode;

const LABS: {
  id: LabId;
  color: string;
  dark: string;
  soft: string;
  Icon: LucideIcon;
  kicker: string;
  title: string;
  tag: string;
  learns: string;
}[] = [
  {
    id: 'ab',
    color: '#E8563F',
    dark: '#B33A26',
    soft: '#FDEEEB',
    Icon: MousePointerClick,
    kicker: 'Lab 01 · A/B testing',
    title: 'Is the difference real?',
    tag: 'Two landing-page versions; one looks ahead. Genuine improvement or random noise?',
    learns: 'A/B testing · p-values · sample size',
  },
  {
    id: 'mmm',
    color: '#F5B82E',
    dark: '#B87F08',
    soft: '#FEF5DF',
    Icon: TrendingUp,
    kicker: 'Lab 02 · Media mix modeling',
    title: 'Ad memory & diminishing returns',
    tag: "Plan 16 weeks on an equal $160k budget: watch early spend build to an inflection point before saturating, and last week's spend keep selling.",
    learns: 'Adstock · saturation · marginal ROAS',
  },
  {
    id: 'reach',
    color: '#2E86DE',
    dark: '#1B5FAE',
    soft: '#E8F1FC',
    Icon: Send,
    kicker: 'Lab 03 · Reach & frequency',
    title: 'Who actually sees your ad?',
    tag: 'Serve impressions to 100 people. Heavy users get too many, a third get none. Fix it with a frequency cap.',
    learns: 'Reach · frequency · wear-out · capping',
  },
  {
    id: 'incrementality',
    color: '#129B8A',
    dark: '#0B6E62',
    soft: '#E6F5F3',
    Icon: ShoppingCart,
    kicker: 'Lab 04 · Incrementality',
    title: 'Would they have bought anyway?',
    tag: 'The platform reports 20 purchases. A holdout group shows how many the ad really caused.',
    learns: 'Incrementality · holdouts · iROAS',
  },
];

const KEY_LABS = 'signallab_labs_v2';
const KEY_TOPICS = 'signallab_topics_v2';
const LAB_IDS = new Set<string>(LABS.map((l) => l.id));
const TOPIC_IDS = new Set<string>(ROADMAP_PHASES.flatMap((p) => p.topics.map((t) => t.id)));

const fromHash = (): Mode => parseRouteHash(window.location.hash);

function readList(key: string, allowed: ReadonlySet<string>): string[] {
  try {
    return parseStoredIds(window.localStorage.getItem(key), allowed);
  } catch {
    return [];
  }
}

function Logo() {
  return (
    <span className="w-9 h-9 rounded-xl bg-ink flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path d="M3 17c3.5 0 4.5-10 8-10s4.5 10 10 10" fill="none" stroke="#FAF7F2" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12.5" cy="12.2" r="2" fill="#F5B82E" />
      </svg>
    </span>
  );
}

export default function App() {
  const [mode, setMode] = useState<Mode>(fromHash);
  const [done, setDone] = useState<string[]>(() => readList(KEY_LABS, LAB_IDS));
  const [topics, setTopics] = useState<string[]>(() => readList(KEY_TOPICS, TOPIC_IDS));

  useEffect(() => {
    const onHash = () => setMode(fromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY_LABS, JSON.stringify(done));
      window.localStorage.setItem(KEY_TOPICS, JSON.stringify(topics));
    } catch {
      /* storage unavailable — progress simply will not persist */
    }
  }, [done, topics]);

  const go = (m: Mode) => {
    setMode(m);
    try {
      window.location.hash = m === 'home' ? '' : m;
    } catch {
      /* ignore */
    }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const markLab = useCallback(
    (id: LabId) => setDone((d) => (LAB_IDS.has(id) && !d.includes(id) ? [...d, id] : d)),
    []
  );
  const toggleTopic = (id: string) => setTopics((t) => toggleId(t, id, TOPIC_IDS));
  const totalTopics = ROADMAP_PHASES.reduce((s, p) => s + p.topics.length, 0);

  const navBtn = (active: boolean) =>
    cn(
      'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13.5px] font-semibold transition-colors',
      active ? 'bg-ink text-white' : 'text-inkmute hover:bg-cream hover:text-ink'
    );

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-paper/90 backdrop-blur border-b border-line">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-[64px] flex items-center justify-between gap-3">
          <button type="button" onClick={() => go('home')} className="flex items-center gap-2.5 shrink-0">
            <Logo />
            <div className="text-left leading-none">
              <div className="font-display text-[18px] font-bold text-ink">SignalLab</div>
              <div className="text-[11px] text-inkmute mt-0.5 hidden sm:block">Interactive statistics for marketing &amp; media</div>
            </div>
          </button>

          <nav aria-label="Main" className="flex items-center gap-0.5 overflow-x-auto">
            <button type="button" aria-current={mode === 'home' ? 'page' : undefined} className={cn(navBtn(mode === 'home'), 'hidden sm:inline-flex')} onClick={() => go('home')} title="Home">
              <Home className="w-4 h-4" /> Home
            </button>
            <span className="w-px h-6 bg-line mx-1 shrink-0 hidden sm:block" />
            {LABS.map((l) => (
              <button key={l.id} type="button" aria-current={mode === l.id ? 'page' : undefined} className={cn(navBtn(mode === l.id), 'shrink-0')} onClick={() => go(l.id)} title={l.title}>
                <l.Icon className="w-4 h-4" />
                <span className="hidden md:inline">{l.kicker.split('·')[0].trim()}</span>
                {done.includes(l.id) && <CheckCircle2 className="w-4 h-4 text-leaf" />}
              </button>
            ))}
            <span className="w-px h-6 bg-line mx-1 shrink-0" />
            <button type="button" aria-current={mode === 'roadmap' ? 'page' : undefined} className={cn(navBtn(mode === 'roadmap'), 'shrink-0')} onClick={() => go('roadmap')} title="Full syllabus">
              <MapIcon className="w-4 h-4" /> <span className="hidden sm:inline">Syllabus</span>
            </button>
            <button type="button" aria-current={mode === 'build' ? 'page' : undefined} className={cn(navBtn(mode === 'build'), 'shrink-0')} onClick={() => go('build')} title="Build your own">
              <Compass className="w-4 h-4" /> <span className="hidden sm:inline">Build your own</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {mode === 'home' && (
          <div className="space-y-14">
            <section className="grid md:grid-cols-2 gap-10 items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ink text-white text-[12px] font-semibold uppercase tracking-wide">
                  <FlaskConical className="w-3.5 h-3.5 text-sun" /> Learn by doing, not by formula
                </span>
                <h1 className="font-display text-[36px] sm:text-[46px] font-bold leading-[1.08] mt-4 text-ink">
                  Marketing statistics, explained through <span className="text-coraldark">simulations you control</span>.
                </h1>
                <p className="text-[17px] text-inkmute mt-4 leading-relaxed max-w-xl">
                  Four interactive labs cover the ideas every marketing and media analyst needs: when a test result is real, how ad budgets build memory and saturate, who actually sees your ads, and how many conversions your ads truly caused. Plain language first; the formulas are one click away.
                </p>
                <div className="flex flex-wrap gap-3 mt-6">
                  <Btn color="ink" size="lg" onClick={() => go('ab')}>
                    <Play className="w-4 h-4" fill="currentColor" /> Start with Lab 01
                  </Btn>
                  <Btn color="ghost" size="lg" onClick={() => go('roadmap')}>
                    <MapIcon className="w-4 h-4" /> See the full syllabus
                  </Btn>
                </div>
                <div className="mt-5 text-[13.5px] text-inkmute">
                  <b className="text-ink">{done.length}</b> of 4 labs completed · <b className="text-ink">{topics.length}</b> of {totalTopics} syllabus topics ticked
                </div>
              </div>
              <HeroDemo />
            </section>

            <section>
              <div className="flex items-end justify-between gap-3 mb-5">
                <div>
                  <h2 className="font-display text-[28px] font-bold text-ink">The four labs</h2>
                  <p className="text-[15px] text-inkmute mt-1">Each one is a real simulation running in your browser.</p>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-5">
                {LABS.map((l) => {
                  const isDone = done.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => go(l.id)}
                      className="group text-left rounded-2xl bg-white border border-line hover:border-ink overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-16px_rgba(31,35,40,0.5)]"
                    >
                      <div className="h-1.5" style={{ background: l.color }} />
                      <div className="p-5 flex gap-4">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0" style={{ background: l.soft }}>
                          <l.Icon className="w-6 h-6" style={{ color: l.dark }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-[11.5px] font-semibold uppercase tracking-wide" style={{ color: l.dark }}>
                              {l.kicker}
                            </div>
                            {isDone && (
                              <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-leafdark bg-leaf/10 px-2 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-[20px] font-semibold leading-tight text-ink mt-1">{l.title}</h3>
                          <p className="text-[14px] text-inkmute mt-1.5 leading-snug">{l.tag}</p>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-medium text-inkmute">You will learn: {l.learns}</span>
                            <span className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-ink group-hover:text-coraldark">
                              Open <ArrowRight className="w-4 h-4" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-line p-6 sm:p-8">
              <h2 className="font-display text-[24px] font-bold text-ink">How each lab works</h2>
              <div className="grid sm:grid-cols-3 gap-6 mt-5">
                {[
                  { Icon: Play, color: '#E8563F', title: '1. Run the simulation', text: 'Visitors arrive, budgets get spent, impressions land. Everything is generated live from the settings you choose.' },
                  { Icon: Eye, color: '#2E86DE', title: '2. Predict, then check', text: 'Each lab asks you to predict the outcome before you press play. The live readout then tells you what the data is actually saying.' },
                  { Icon: Lightbulb, color: '#129B8A', title: '3. Go under the hood', text: 'When the intuition clicks, open "Under the hood" for the name of the concept, the formula and how it is used in practice.' },
                ].map((step) => (
                  <div key={step.title} className="flex gap-3">
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${step.color}18` }}>
                      <step.Icon className="w-5 h-5" style={{ color: step.color }} />
                    </div>
                    <div>
                      <div className="font-display text-[17px] font-semibold text-ink">{step.title}</div>
                      <p className="text-[14px] text-inkmute leading-relaxed mt-0.5">{step.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-ink text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6">
              <div className="flex-1">
                <div className="flex items-center gap-2 text-sun font-semibold uppercase tracking-wide text-[12px]">
                  <Lightbulb className="w-4 h-4" /> Go further
                </div>
                <h2 className="font-display text-[24px] font-bold mt-1">These labs are real statistics.</h2>
                <p className="text-white/70 text-[15px] mt-1.5 leading-relaxed max-w-2xl">
                  Lab 01 is a two-proportion z-test, Lab 02 is the adstock and Hill-saturation step of a media mix model, Lab 03 draws from a negative-binomial exposure model and Lab 04 is a randomized holdout experiment. Follow the syllabus for the full 10-week path, or build a tool like this yourself.
                </p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <Btn color="ghost" onClick={() => go('roadmap')} className="!bg-white">
                  <MapIcon className="w-4 h-4" /> Full syllabus
                </Btn>
                <Btn color="sky" onClick={() => go('build')}>
                  <Compass className="w-4 h-4" /> Build your own tool
                </Btn>
              </div>
            </section>
          </div>
        )}

        {mode === 'ab' && (
          <div className="space-y-6">
            <AbTestLab onComplete={() => markLab('ab')} />
            <NextLab to="mmm" label="Next: Lab 02 — Ad memory & diminishing returns" color="#B87F08" go={go} />
          </div>
        )}
        {mode === 'mmm' && (
          <div className="space-y-6">
            <AdMemoryLab onComplete={() => markLab('mmm')} />
            <NextLab to="reach" label="Next: Lab 03 — Who actually sees your ad?" color="#1B5FAE" go={go} />
          </div>
        )}
        {mode === 'reach' && (
          <div className="space-y-6">
            <ReachLab onComplete={() => markLab('reach')} />
            <NextLab to="incrementality" label="Next: Lab 04 — Would they have bought anyway?" color="#0B6E62" go={go} />
          </div>
        )}
        {mode === 'incrementality' && (
          <div className="space-y-6">
            <IncrementalityLab onComplete={() => markLab('incrementality')} />
            <NextLab to="roadmap" label="You finished all four labs — continue with the full syllabus" color="#0D0F12" go={go} />
          </div>
        )}

        {mode === 'roadmap' && <StudyRoadmapView checkedTopics={topics} onToggleTopic={toggleTopic} onLaunchLab={(id) => go(id)} />}
        {mode === 'build' && <BuildOptionsView />}
      </main>

      <footer className="border-t border-line py-5 mt-8">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-inkmute">
          <span>
            <b className="font-display text-ink">SignalLab</b> — every number on this page is computed live in your browser. Nothing is pre-recorded.
          </span>
          <span className="font-mono text-[11.5px]">z-test · adstock · Hill · negative binomial · holdout lift</span>
        </div>
      </footer>
    </div>
  );
}

function NextLab({ to, label, color, go }: { to: Mode; label: string; color: string; go: (m: Mode) => void }) {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={() => go(to)}
        className="btn px-5 py-3 text-[14.5px] text-white"
        style={{ '--c': color, '--cd': '#0D0F12' } as CSSProperties}
      >
        {label} <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
