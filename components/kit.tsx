import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useId, useState } from 'react';
import { Check, ChevronDown, FlaskConical } from 'lucide-react';
import { cn } from '../utils/cn';

export const C = {
  ink: ['#1F2328', '#0D0F12'],
  teal: ['#129B8A', '#0B6E62'],
  coral: ['#E8563F', '#B33A26'],
  sky: ['#2E86DE', '#1B5FAE'],
  grape: ['#7C5CD6', '#5439B0'],
  leaf: ['#4CAF50', '#2F7D33'],
  ghost: ['#FFFFFF', '#CFC7B8'],
} as const;
export type BtnColor = keyof typeof C;

export function Btn({
  children,
  onClick,
  color = 'ink',
  size = 'md',
  disabled = false,
  className = '',
  title,
  ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  color?: BtnColor;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  title?: string;
  ariaLabel?: string;
}) {
  const [c, cd] = C[color];
  const sizes = { sm: 'px-3 py-1.5 text-[13px]', md: 'px-4 py-2 text-[14px]', lg: 'px-5 py-3 text-[15px]' };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      className={cn('btn', sizes[size], className)}
      style={{ '--c': c, '--cd': cd, color: color === 'ghost' ? '#1F2328' : '#FFFFFF' } as CSSProperties}
    >
      {children}
    </button>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
  color = '#2E86DE',
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display: string;
  onChange: (v: number) => void;
  color?: string;
  hint?: string;
}) {
  const hintId = useId();
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[14px] font-semibold text-ink leading-snug">{label}</span>
        <span
          className="font-mono text-[13px] font-semibold px-2 py-0.5 rounded-lg bg-white border tabular-nums shrink-0"
          style={{ borderColor: color, color: '#1F2328' }}
        >
          {display}
        </span>
      </div>
      <input
        type="range"
        className="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label={label}
        aria-valuetext={display}
        aria-describedby={hint ? hintId : undefined}
        style={{
          background: `linear-gradient(to right, ${color} 0%, ${color} ${pct}%, #F1ECE3 ${pct}%, #F1ECE3 100%)`,
        }}
      />
      {hint && (
        <p id={hintId} className="text-[12.5px] text-inkmute mt-1 leading-snug">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Tile({ label, value, sub, color = '#1F2328' }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="rounded-2xl bg-white border border-line p-3.5 min-w-0">
      <div className="text-[11.5px] font-semibold uppercase tracking-wide text-inkmute">{label}</div>
      <div className="font-display text-[24px] font-semibold leading-tight tabular-nums mt-0.5" style={{ color }}>
        {value}
      </div>
      {sub && <div className="text-[12px] text-inkmute mt-1 leading-snug">{sub}</div>}
    </div>
  );
}

export function Card({ children, className = '', color }: { children: ReactNode; className?: string; color?: string }) {
  return (
    <div className={cn('rounded-2xl bg-white border', className)} style={{ borderColor: color ?? '#E4DED2' }}>
      {children}
    </div>
  );
}

/* ---------- Neutral "person" marker used in the audience grids ---------- */
export function PersonDot({
  size = 28,
  fluid,
  color = '#ECE7DE',
  ink = '#A39C8F',
  badge,
  ring,
  mark,
  intent,
  className = '',
}: {
  size?: number;
  fluid?: boolean;
  color?: string;
  ink?: string;
  badge?: number;
  ring?: boolean;
  mark?: 'check';
  /** already intended to purchase (shown as a small cart, top-left) */
  intent?: boolean;
  className?: string;
}) {
  const rawId = useId();
  const clipId = `pd-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      viewBox="0 0 32 32"
      width={fluid ? '100%' : size}
      height={fluid ? undefined : size}
      overflow="visible"
      className={cn(fluid && 'block h-auto', className, ring && 'pop')}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="16" cy="16" r="13.2" />
        </clipPath>
      </defs>
      {ring && <circle cx="16" cy="16" r="14.6" fill="none" stroke="#F5B82E" strokeWidth="2.5" />}
      <circle cx="16" cy="16" r="13.2" fill={color} stroke="#1F2328" strokeOpacity="0.18" strokeWidth="1" />
      <g clipPath={`url(#${clipId})`} fill={ink}>
        <circle cx="16" cy="12.5" r="4.6" />
        <ellipse cx="16" cy="27.5" rx="9" ry="7" />
      </g>
      {badge !== undefined && (
        <g>
          <circle cx="6.5" cy="6.5" r="6.3" fill="#1F2328" />
          <text x="6.5" y="9" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" fontFamily="Inter, sans-serif">
            {badge}
          </text>
        </g>
      )}
      {intent && (
        <g>
          <circle cx="6.5" cy="6.5" r="6.3" fill="#E36D9C" stroke="#fff" strokeWidth="1.2" />
          <path d="M2.9 4.2 h1.6 l1.3 5.4 h5.2 l1.2-4 h-7" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {mark === 'check' && (
        <g>
          <circle cx="26" cy="6.5" r="6.3" fill="#129B8A" stroke="#fff" strokeWidth="1.2" />
          <path d="M22.8 6.7 l2.2 2.2 l4.2-4.4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

/* ---------- Live explanation ---------- */
const TONES = {
  neutral: { bar: '#1F2328', bg: '#F7F3EC', label: "What's happening" },
  good: { bar: '#129B8A', bg: '#EEF8F6', label: "What's happening" },
  warn: { bar: '#E8563F', bg: '#FDF0ED', label: "What's happening" },
};

export function Insight({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'good' | 'warn' }) {
  const t = TONES[tone];
  return (
    <div className="rounded-2xl border border-line p-4 sm:p-5 flex gap-4" style={{ background: t.bg, borderLeft: `5px solid ${t.bar}` }} aria-live="polite">
      <div className="flex-1">
        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-inkmute mb-1">{t.label}</div>
        <p className="text-[15px] leading-relaxed text-ink">{text}</p>
      </div>
    </div>
  );
}

/* ---------- Prediction prompt ---------- */
export function Predict({ question, options }: { question: string; options: string[] }) {
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => setPick(null), [question]);
  return (
    <div className="rounded-2xl bg-white border border-line p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-grapedark mb-0.5">Before you press play — predict</div>
        <div className="font-display text-[17px] font-semibold leading-snug text-ink">{question}</div>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0" role="group" aria-label={question}>
        {options.map((o, i) => (
          <button
            key={o}
            type="button"
            onClick={() => setPick(i)}
            aria-pressed={pick === i}
            className={cn(
              'px-3.5 py-1.5 rounded-xl border text-[13.5px] font-semibold transition-colors',
              pick === i ? 'bg-ink text-white border-ink' : 'bg-white border-line hover:border-ink text-ink'
            )}
          >
            {o}
          </button>
        ))}
      </div>
      {pick !== null && (
        <div className="sm:basis-full text-[13px] text-inkmute pop" role="status">
          Prediction noted: “{options[pick]}”. Run the simulation and see whether the data agrees.
        </div>
      )}
    </div>
  );
}

/* ---------- Auto-completing experiments ---------- */
export interface Experiment {
  id: string;
  text: string;
  done: boolean;
}

export function Experiments({ items }: { items: Experiment[] }) {
  const all = items.every((c) => c.done);
  return (
    <div className="rounded-2xl bg-white border border-line p-5">
      <div className="flex items-center gap-2 mb-3 font-display text-[18px] font-semibold text-ink">
        <FlaskConical className="w-5 h-5 text-sky" />
        Experiments to try
      </div>
      <ul className="space-y-2">
        {items.map((c) => (
          <li
            key={c.id}
            className={cn(
              'flex items-start gap-3 rounded-xl px-3 py-2.5 border',
              c.done ? 'bg-leaf/10 border-leaf/40' : 'bg-paper border-line'
            )}
          >
            <span
              className={cn(
                'w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                c.done ? 'bg-leaf text-white pop' : 'border-2 border-inkmute/40'
              )}
              aria-hidden="true"
            >
              {c.done && <Check size={12} strokeWidth={3.5} />}
            </span>
            <span className={cn('text-[14px] leading-snug', c.done ? 'text-inkmute' : 'text-ink')}>{c.text}</span>
          </li>
        ))}
      </ul>
      {all && (
        <div className="mt-3 text-[13.5px] font-semibold text-tealdark" role="status">
          All done — you have seen the core idea from every angle.
        </div>
      )}
    </div>
  );
}

/* ---------- The statistics ---------- */
export function UnderTheHood({
  term,
  formula,
  plain,
  extra,
}: {
  term: string;
  formula: string;
  plain: string;
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="rounded-2xl bg-ink text-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span className="flex items-center gap-2.5 font-display text-[17px] font-semibold">
          <ChevronDown className={cn('w-5 h-5 text-white/70 transition-transform', open && 'rotate-180')} />
          Under the hood: the statistics behind this
        </span>
      </button>
      {open && (
        <div id={panelId} className="px-5 pb-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-white/10 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">What it is called</div>
            <div className="font-display text-[20px] font-semibold mt-0.5">{term}</div>
            <div className="font-mono text-[12.5px] text-sun mt-2 break-words">{formula}</div>
          </div>
          <div className="rounded-xl bg-white/10 p-4 text-[14px] leading-relaxed text-white/90">{plain}</div>
          {extra}
        </div>
      )}
    </div>
  );
}

export function LessonHeader({ kicker, title, intro, color }: { kicker: string; title: string; intro: string; color: string }) {
  return (
    <div className="mb-6">
      <span className="inline-block px-3 py-1 rounded-full text-[12px] font-semibold uppercase tracking-wide text-white" style={{ background: color }}>
        {kicker}
      </span>
      <h1 className="font-display text-[32px] sm:text-[40px] font-bold leading-[1.1] mt-3 text-ink">{title}</h1>
      <p className="text-[16.5px] text-inkmute mt-3 max-w-3xl leading-relaxed">{intro}</p>
    </div>
  );
}
