import React from 'react';
import { ArrowUpRight, BookOpen, Check, Hammer } from 'lucide-react';
import { LabId, REFERENCE_SHELF, ROADMAP_PHASES } from '../data/roadmap';

interface StudyRoadmapViewProps {
  checkedTopics: string[];
  onToggleTopic: (id: string) => void;
  onLaunchLab: (labId: LabId) => void;
}

export const StudyRoadmapView: React.FC<StudyRoadmapViewProps> = ({
  checkedTopics,
  onToggleTopic,
  onLaunchLab,
}) => {
  const totalTopics = ROADMAP_PHASES.reduce((sum, p) => sum + p.topics.length, 0);
  const completedCount = checkedTopics.length;
  const pct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Header + compact mastery progress */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="max-w-2xl">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#0F766E]">
            Self-Paced Curriculum · 10-Week Sequence
          </p>
            <h2 className="font-display text-[30px] sm:text-[36px] font-bold text-[#161B22] leading-[1.12] mt-1">
              Full syllabus: every idea, in order
            </h2>
            <p className="text-[15px] text-[#4B5563] mt-2 leading-relaxed">
              Four stages from "averages can lie" to real marketing science, roughly ten weeks at your own pace. Each topic comes with the question it answers and a small exercise, often in one of the labs. Tick a topic once you can explain it in your own words; progress is saved in your browser.
            </p>
        </div>

        <div className="bg-white border border-[#E5E0D6] rounded-xl px-4 py-3.5 min-w-[230px]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
              Syllabus Progress
            </span>
            <span className="font-mono text-[14px] font-semibold text-[#0F766E] tabular-nums">
              {completedCount}/{totalTopics} ({pct}%)
            </span>
          </div>
          <div
            className="mt-2 h-2 rounded-full bg-[#EFECE5] overflow-hidden"
            role="progressbar"
            aria-label="Syllabus topics completed"
            aria-valuemin={0}
            aria-valuemax={totalTopics}
            aria-valuenow={completedCount}
            aria-valuetext={`${completedCount} of ${totalTopics} topics (${pct}%)`}
          >
            <div
              className="h-full rounded-full bg-[#0F766E] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Phases */}
      <div className="space-y-6">
        {ROADMAP_PHASES.map((phase) => {
          const phaseDone = phase.topics.filter((t) => checkedTopics.includes(t.id)).length;
          return (
            <section
              key={phase.id}
              className="bg-white border border-[#E5E0D6] rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E5E0D6] bg-[#FBF9F5] flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[11.5px] font-mono text-[#6B7280]">
                    <span className="font-semibold text-[#0F766E] uppercase">{phase.number}</span>
                    <span>·</span>
                    <span>{phase.duration}</span>
                  </div>
                  <h3 className="font-display text-[22px] font-medium text-[#161B22] mt-0.5">
                    {phase.title}
                  </h3>
                  <p className="text-[13px] text-[#4B5563] mt-0.5">{phase.focus}</p>
                </div>
                <span className="font-mono text-[12px] text-[#4B5563] bg-white border border-[#E5E0D6] rounded-full px-2.5 py-0.5 tabular-nums">
                  {phaseDone} / {phase.topics.length} done
                </span>
              </div>

              <div className="divide-y divide-[#E5E0D6]">
                {phase.topics.map((topic) => {
                  const done = checkedTopics.includes(topic.id);
                  return (
                    <div
                      key={topic.id}
                      className={`p-4 sm:px-5 flex items-start gap-3.5 transition-colors ${
                        done ? 'bg-[#0F766E]/[0.03]' : 'hover:bg-[#FBF9F5]/60'
                      }`}
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={done}
                        aria-label={`Mark ${topic.title} complete`}
                        onClick={() => onToggleTopic(topic.id)}
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-[#0F766E] border-[#0F766E] text-white'
                            : 'bg-white border-[#CFC8BA] hover:border-[#0F766E]'
                        }`}
                      >
                        {done && <Check className="w-3.5 h-3.5 stroke-[2.7]" />}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4
                            className={`text-[15px] font-semibold leading-snug ${
                              done ? 'line-through text-[#6B7280]' : 'text-[#161B22]'
                            }`}
                          >
                            {topic.title}
                          </h4>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F3EFE7] text-[#4B5563]">
                            {topic.formulaTag}
                          </span>
                        </div>

                        <p className="text-[13.5px] text-[#4B5563] italic font-display">
                          “{topic.question}”
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <p className="text-[12.5px] text-[#4B5563] inline-flex items-start gap-1.5 leading-relaxed">
                            <Hammer className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                            <span>
                              <strong className="font-semibold text-[#161B22]">Try it:</strong>{' '}
                              {topic.buildExercise}
                            </span>
                          </p>

                          {topic.labLink && (
                            <button
                              type="button"
                              onClick={() => onLaunchLab(topic.labLink!.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] font-semibold bg-[#161B22] text-white hover:bg-[#0F766E] transition-colors shrink-0"
                            >
                              {topic.labLink.label}
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Essential Reference Shelf */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#0F766E]" />
          <h3 className="font-display text-[23px] font-medium text-[#161B22]">
            Essential Reference Shelf
          </h3>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {REFERENCE_SHELF.map((ref) => (
            <div
              key={ref.title}
              className="bg-white border border-[#E5E0D6] rounded-xl p-4 flex flex-col justify-between space-y-2"
            >
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wide text-[#0F766E]">
                  {ref.type}
                </div>
                <h4 className="font-display text-[17.5px] font-medium text-[#161B22] leading-snug mt-0.5">
                  {ref.title}
                </h4>
                <div className="text-[12px] text-[#6B7280]">{ref.author}</div>
              </div>
              <p className="text-[12.5px] text-[#4B5563] leading-relaxed pt-1 border-t border-[#EFECE5]">
                {ref.note}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
