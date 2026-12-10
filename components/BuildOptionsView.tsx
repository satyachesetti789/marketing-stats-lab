import React, { useId, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Code2,
  Copy,
  FlaskConical,
  Layers,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import {
  LearningGoal,
  rankBuildOptions,
  SkillLevel,
  TimeBudget,
} from '../data/buildOptions';

const SKILL_CHOICES: { value: SkillLevel; label: string }[] = [
  { value: 'nocode', label: 'No-code / Excel' },
  { value: 'python', label: 'Beginner Python' },
  { value: 'web', label: 'JavaScript / Web' },
  { value: 'pro', label: 'Analytics / DS Pro' },
];

const GOAL_CHOICES: { value: LearningGoal; label: string }[] = [
  { value: 'intuition', label: 'Visual intuition' },
  { value: 'datasets', label: 'Real CSV datasets' },
  { value: 'portfolio', label: 'Portfolio project' },
  { value: 'team', label: 'Share with a team' },
];

const TIME_CHOICES: { value: TimeBudget; label: string }[] = [
  { value: 'weekend', label: '1 weekend' },
  { value: 'month', label: '2–4 weeks' },
  { value: 'ongoing', label: 'Ongoing repo' },
];

export const BuildOptionsView: React.FC = () => {
  const [skill, setSkill] = useState<SkillLevel>('python');
  const [goal, setGoal] = useState<LearningGoal>('intuition');
  const [time, setTime] = useState<TimeBudget>('weekend');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'plan' | 'code'>('plan');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const tabId = useId();
  const planTabId = `${tabId}-plan`;
  const codeTabId = `${tabId}-code`;
  const panelId = `${tabId}-panel`;

  const ranked = useMemo(() => rankBuildOptions(skill, goal, time), [skill, goal, time]);
  const topMatch = ranked[0];
  const activeEntry =
    ranked.find((r) => r.option.id === selectedId) ?? topMatch;
  const active = activeEntry.option;

  const handleFilterChange = <T,>(setter: React.Dispatch<React.SetStateAction<T>>) => (val: T) => {
    setter(val);
    setSelectedId(null); // Snap preview smoothly to newly top-ranked recommendation
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.starterCode);
      setCopiedId(active.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === active.id ? null : prev)), 2000);
    } catch {
      // Clipboard fallback ignored quietly
    }
  };

  return (
    <div className="space-y-8">
      {/* Intro heading */}
      <div className="max-w-3xl">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#0F766E]">
          Architecture Guide · 6 Practical Paths
        </p>
        <h2 className="font-display text-[30px] sm:text-[36px] font-medium text-[#161B22] leading-[1.12] mt-1">
          Options for building your own interactive learning solution
        </h2>
        <p className="text-[15px] text-[#4B5563] mt-2 leading-relaxed">
          The best way to truly understand marketing science is to build tiny interactive toys for each formula. Tell us your background below to rank six proven stacks—each includes a Day-1 mini-project, honest trade-offs, and starter code you can run right away.
        </p>
      </div>

      {/* Compact Recommender Strip */}
      <section className="bg-white border border-[#E5E0D6] rounded-xl p-5">
        <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.07em] text-[#6B7280] mb-4">
          <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
          Find Your Best Starting Stack
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          <div>
            <div className="text-[12.5px] font-semibold text-[#161B22] mb-2">
              1. Coding comfort
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Coding comfort">
              {SKILL_CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={skill === c.value}
                  onClick={() => handleFilterChange(setSkill)(c.value)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${
                    skill === c.value
                      ? 'bg-[#161B22] text-white border-[#161B22]'
                      : 'bg-[#FBF9F5] text-[#4B5563] border-[#E5E0D6] hover:border-[#D4CEC1] hover:text-[#161B22]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-[#161B22] mb-2">
              2. Primary goal
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Primary goal">
              {GOAL_CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={goal === c.value}
                  onClick={() => handleFilterChange(setGoal)(c.value)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${
                    goal === c.value
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : 'bg-[#FBF9F5] text-[#4B5563] border-[#E5E0D6] hover:border-[#D4CEC1] hover:text-[#161B22]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-[#161B22] mb-2">
              3. Time budget
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time budget">
              {TIME_CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={time === c.value}
                  onClick={() => handleFilterChange(setTime)(c.value)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${
                    time === c.value
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-[#FBF9F5] text-[#4B5563] border-[#E5E0D6] hover:border-[#D4CEC1] hover:text-[#161B22]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Master-Detail Option Browser */}
      <section className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Ranked List */}
        <div className="lg:col-span-5 space-y-2.5">
          {ranked.map(({ option, matchPct }, index) => {
            const isSelected = option.id === active.id;
            const isTop = index === 0;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedId(option.id)}
                className={`w-full text-left rounded-xl p-4 border transition-all ${
                  isSelected
                    ? 'bg-white border-[#161B22] shadow-sm'
                    : 'bg-white/75 border-[#E5E0D6] hover:bg-white hover:border-[#D4CEC1]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isTop && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold uppercase tracking-wide bg-[#0F766E]/12 text-[#0F766E]">
                          Best Match
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#6B7280]">
                        {option.difficulty} · {option.prototypeTime}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[#161B22] mt-1 leading-snug">
                      {option.name}
                    </h3>
                  </div>
                  <span
                    className={`font-mono text-[13px] font-semibold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${
                      isTop
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-[#F3EFE7] text-[#4B5563]'
                    }`}
                  >
                    {matchPct}%
                  </span>
                </div>
                <p className="text-[12.5px] text-[#4B5563] mt-1.5 leading-relaxed">
                  {option.tagline}
                </p>
              </button>
            );
          })}
        </div>

        {/* Focused Detail Inspector */}
        <article className="lg:col-span-7 bg-white border border-[#E5E0D6] rounded-xl overflow-hidden lg:sticky lg:top-20">
          <div className="p-6 border-b border-[#E5E0D6]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {active.stack.map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-0.5 rounded-md bg-[#F3EFE7] text-[#161B22] font-mono text-[11px] font-medium"
                  >
                    {tech}
                  </span>
                ))}
              </div>
              <span className="inline-flex items-center gap-1 text-[12px] text-[#6B7280] font-mono">
                <Clock className="w-3.5 h-3.5" />
                First demo: {active.prototypeTime}
              </span>
            </div>

            <h3 className="font-display text-[26px] font-medium text-[#161B22] leading-tight mt-3">
              {active.name}
            </h3>
            <p className="text-[14px] text-[#4B5563] leading-relaxed mt-2">
              {active.summary}
            </p>

            {/* Day-1 Mini Project highlight */}
            <div className="mt-4 rounded-lg bg-[#0F766E]/[0.06] border border-[#0F766E]/20 px-4 py-3 text-[13px] text-[#134E4A] leading-relaxed">
              <strong className="font-semibold">Suggested Day-1 build: </strong>
              {active.firstProject}
            </div>

            {/* Sub-tab toggle: Blueprint vs Starter Code */}
            <div className="mt-5 inline-flex p-0.5 rounded-lg bg-[#F3EFE7] border border-[#E5E0D6]" role="tablist" aria-label="Stack detail view">
              <button
                type="button"
                role="tab"
                id={planTabId}
                aria-selected={inspectorTab === 'plan'}
                aria-controls={panelId}
                onClick={() => setInspectorTab('plan')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
                  inspectorTab === 'plan'
                    ? 'bg-white text-[#161B22] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#161B22]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                4-Step Plan &amp; Trade-Offs
              </button>
              <button
                type="button"
                role="tab"
                id={codeTabId}
                aria-selected={inspectorTab === 'code'}
                aria-controls={panelId}
                onClick={() => setInspectorTab('code')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
                  inspectorTab === 'code'
                    ? 'bg-white text-[#161B22] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#161B22]'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                Starter Template
              </button>
            </div>
          </div>

          {inspectorTab === 'plan' ? (
            <div id={panelId} role="tabpanel" aria-labelledby={planTabId} className="p-6 space-y-6">
              {/* 4 steps */}
              <div>
                <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[#6B7280] mb-3">
                  Recommended Build Sequence
                </h4>
                <ol className="space-y-3">
                  {active.steps.map((step, i) => (
                    <li key={step.title} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#161B22] text-white font-mono text-[11.5px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#161B22]">
                          {step.title}
                        </div>
                        <p className="text-[13px] text-[#4B5563] leading-relaxed mt-0.5">
                          {step.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Strengths & Trade-offs */}
              <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-[#E5E0D6]">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0F766E]">
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Why choose this
                  </div>
                  <ul className="space-y-1.5 text-[12.5px] text-[#4B5563] leading-relaxed">
                    {active.strengths.map((s) => (
                      <li key={s} className="flex gap-2">
                        <span className="text-[#0F766E] font-bold">·</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#C2410C]">
                    <ThumbsDown className="w-3.5 h-3.5" />
                    Honest trade-offs
                  </div>
                  <ul className="space-y-1.5 text-[12.5px] text-[#4B5563] leading-relaxed">
                    {active.tradeoffs.map((t) => (
                      <li key={t} className="flex gap-2">
                        <span className="text-[#C2410C] font-bold">·</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="text-[12px] text-[#6B7280] pt-3 border-t border-[#E5E0D6] flex flex-wrap justify-between gap-2">
                <span>
                  <strong className="text-[#161B22]">Hosting:</strong> {active.hostingCost}
                </span>
                <button
                  type="button"
                  onClick={() => setInspectorTab('code')}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  View starter code →
                </button>
              </div>
            </div>
          ) : (
            <div id={panelId} role="tabpanel" aria-labelledby={codeTabId} className="p-5 bg-[#FBF9F5]">
              <div className="rounded-xl overflow-hidden border border-[#2B323D] bg-[#161B22]">
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#2B323D] bg-[#1C222B]">
                  <span className="font-mono text-[11.5px] text-[#D4CEC1] truncate">
                    {active.codeFilename}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-[#2A323F] text-white hover:bg-[#364050] transition-colors shrink-0"
                  >
                    {copiedId === active.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>

                  <span role="status" aria-live="polite" className="sr-only">
                    {copiedId === active.id ? 'Starter code copied to clipboard.' : ''}
                  </span>
                </div>
                <pre className="p-4 overflow-x-auto text-[12px] leading-relaxed font-mono text-[#F3EFE7]">
                  <code>{active.starterCode}</code>
                </pre>
              </div>
            </div>
          )}
        </article>
      </section>

      {/* Side-by-side comparison matrix */}
      <section className="space-y-3">
        <h3 className="font-display text-[23px] font-medium text-[#161B22]">
          Side-by-side comparison
        </h3>
        <div className="bg-white border border-[#E5E0D6] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#E5E0D6] bg-[#FBF9F5] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                <th className="py-3 px-4">Option</th>
                <th className="py-3 px-3">Coding</th>
                <th className="py-3 px-3">Math Power</th>
                <th className="py-3 px-3">Interactivity</th>
                <th className="py-3 px-3">Real CSVs</th>
                <th className="py-3 px-3">Portfolio</th>
                <th className="py-3 px-4">Free Hosting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E0D6] text-[12.5px]">
              {ranked.map(({ option, matchPct }, i) => {
                const isTop = i === 0;
                return (
                  <tr
                    key={option.id}
                    className={`transition-colors ${
                      option.id === active.id
                        ? 'bg-[#0F766E]/[0.06]'
                        : 'hover:bg-[#FBF9F5]'
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold text-[#161B22] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedId(option.id)}
                        aria-pressed={option.id === active.id}
                        className="font-semibold text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#0F766E] rounded-sm"
                        title={`Inspect ${option.name}`}
                      >
                        {option.shortName}
                      </button>
                      <span
                        className={`ml-2 font-mono text-[11px] px-1.5 py-0.5 rounded ${
                          isTop
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#F3EFE7] text-[#6B7280]'
                        }`}
                      >
                        {matchPct}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#4B5563]">{option.matrix.codingRequired}</td>
                    <td className="py-3 px-3 text-[#4B5563] font-mono text-[11.5px]">{option.matrix.mathPower}</td>
                    <td className="py-3 px-3 text-[#4B5563] font-mono text-[11.5px]">{option.matrix.interactivity}</td>
                    <td className="py-3 px-3 text-[#4B5563]">{option.matrix.realCsvReady}</td>
                    <td className="py-3 px-3 text-[#4B5563]">{option.matrix.portfolioValue}</td>
                    <td className="py-3 px-4 text-[#6B7280]">{option.matrix.freeHost}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pro tip callout: Hybrid recommendation */}
      <section className="rounded-xl border border-[#E5E0D6] bg-[#F3EFE7] p-5 sm:p-6 flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-white border border-[#E5E0D6] flex items-center justify-center shrink-0 mt-0.5">
          <FlaskConical className="w-5 h-5 text-[#0F766E]" />
        </div>
        <div className="space-y-1">
          <h4 className="font-display text-[20px] font-medium text-[#161B22]">
            A practical hybrid approach: simulate before you touch real ad data
          </h4>
          <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
            Most learners stall hunting for clean public MMM or incrementality datasets—and even when you find one, you never know the true underlying lift. Whichever option above you pick, <strong>start with synthetic data</strong> where <em>you</em> set the hidden truth (e.g., <span className="font-mono text-[#161B22]">true lift = +1.4 pp</span>, <span className="font-mono text-[#161B22]">adstock λ = 0.55</span>), then verify whether your interactive formula or model can recover it. Many top learners pair <strong>Google Sheets (Week 1)</strong> → <strong>Marimo/Streamlit (Weeks 2–4)</strong> → <strong>Quarto or React (Showcase)</strong>.
          </p>
        </div>
      </section>
    </div>
  );
};
