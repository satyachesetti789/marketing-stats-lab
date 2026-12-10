"""Visual system, formatting, and accessible UI primitives for SignalLab."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from html import escape
import inspect
import math
from textwrap import dedent
from typing import Any, Sequence

import plotly.graph_objects as go
import streamlit as st


PALETTE = {
    "ink": "#182126",
    "muted": "#5D6872",
    "subtle": "#7A8490",
    "paper": "#F6F4EF",
    "card": "#FFFFFF",
    "cream": "#EFECE4",
    "border": "#E2DDD2",
    "grid": "#ECE8DF",
    "teal": "#0F766E",
    "teal_bright": "#14998D",
    "coral": "#D9553F",
    "amber": "#B7791F",
    "sun": "#E3A62F",
    "blue": "#2563EB",
    "purple": "#6D5BD0",
    "slate": "#8B95A1",
}

PLOTLY_CONFIG = {
    "displaylogo": False,
    "responsive": True,
    "displayModeBar": "hover",
    "modeBarButtonsToRemove": ["lasso2d", "select2d", "autoScale2d"],
}

TONE_COLORS = {
    "ink": PALETTE["ink"],
    "teal": PALETTE["teal"],
    "coral": PALETTE["coral"],
    "amber": PALETTE["amber"],
    "blue": PALETTE["blue"],
    "purple": PALETTE["purple"],
    "slate": PALETTE["slate"],
}


@dataclass(frozen=True)
class LabMeta:
    id: str
    number: str
    nav_label: str
    discipline: str
    title: str
    summary: str
    accent: str
    soft: str
    concepts: tuple[str, ...]
    mission: str
    prediction_question: str
    prediction_options: tuple[str, ...]


LABS: dict[str, LabMeta] = {
    "ab": LabMeta(
        id="ab",
        number="01",
        nav_label="01 · A/B test",
        discipline="Experimentation",
        title="Is the difference real, or just noise?",
        summary=(
            "Compare two landing-page versions, separate signal from sampling luck, "
            "and see how sample size shapes what a test can reliably detect."
        ),
        accent=PALETTE["coral"],
        soft="#FCECE8",
        concepts=("Two-proportion z-test", "p-value", "Power & MDE"),
        mission="Run one experiment, check its uncertainty, then compare planned power with hundreds of repeated tests.",
        prediction_question="B truly converts 15% better than A. With 3,500 visitors per version, will one test usually call B the winner?",
        prediction_options=("Almost certain", "More likely than not", "Often still inconclusive"),
    ),
    "mmm": LabMeta(
        id="mmm",
        number="02",
        nav_label="02 · Ad memory",
        discipline="Media mix modeling",
        title="Ad memory & diminishing returns",
        summary=(
            "Give every schedule the same $160k budget. Watch carryover stack week to week, "
            "then inspect where each extra $5k stops paying back at the same rate."
        ),
        accent=PALETTE["amber"],
        soft="#FCF3DF",
        concepts=("Geometric adstock", "Hill curve", "Marginal response"),
        mission="Compare burst, pulsed, and always-on schedules without giving any schedule more money.",
        prediction_question="With equal 16-week budgets, which schedule always produces the most response?",
        prediction_options=("A launch burst always wins", "Always-on always wins", "It depends on memory and curve shape"),
    ),
    "reach": LabMeta(
        id="reach",
        number="03",
        nav_label="03 · Reach & frequency",
        discipline="Media planning",
        title="Who actually sees your ad?",
        summary=(
            "Serve impressions to 100 people with heterogeneous attention. See why heavy users "
            "soak up delivery, how many people stay unreached, and what a cap changes."
        ),
        accent=PALETTE["blue"],
        soft="#EAF1FD",
        concepts=("Reach × frequency", "Negative binomial", "Frequency cap"),
        mission="Compare uncapped and capped delivery on the exact same audience, separating placed ads from failed attempts.",
        prediction_question="You buy 100 impressions for 100 equally likely people at random. Roughly how many see at least one?",
        prediction_options=("Nearly all 100", "About 63 people", "About 25 people"),
    ),
    "incrementality": LabMeta(
        id="incrementality",
        number="04",
        nav_label="04 · Incrementality",
        discipline="Causal measurement",
        title="Would they have bought anyway?",
        summary=(
            "Put platform-attributed conversions next to a randomized holdout. Separate baseline "
            "demand from caused conversions, incremental ROAS, and payback uncertainty."
        ),
        accent=PALETTE["teal"],
        soft="#E7F4F1",
        concepts=("Randomized holdout", "Selection bias", "Incremental ROAS"),
        mission="Change baseline purchase intent while holding true causal lift fixed, and watch attribution drift away from impact.",
        prediction_question="If more targeted buyers would have purchased anyway, what happens when true ad lift stays fixed?",
        prediction_options=("Reported ROAS rises; iROAS stays flat", "Both ROAS and iROAS rise equally", "Reported ROAS falls; iROAS rises"),
    ),
}


GLOBAL_CSS = """
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Sora:wght@600;700&display=swap');

:root {
  --sl-ink: #182126;
  --sl-muted: #5d6872;
  --sl-subtle: #7a8490;
  --sl-paper: #f6f4ef;
  --sl-card: #ffffff;
  --sl-cream: #efece4;
  --sl-border: #e2ddd2;
  --sl-teal: #0f766e;
  --sl-coral: #d9553f;
  --sl-amber: #b7791f;
  --sl-blue: #2563eb;
}

html, body, .stApp, [data-testid="stAppViewContainer"] {
  font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--sl-ink);
}

[data-testid="stAppViewContainer"] {
  background:
    radial-gradient(circle at 88% 0%, rgba(15, 118, 110, 0.065), transparent 30rem),
    radial-gradient(circle at 4% 18%, rgba(227, 166, 47, 0.055), transparent 24rem),
    var(--sl-paper);
}

[data-testid="stHeader"] {
  background: rgba(246, 244, 239, 0.88);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(226, 221, 210, 0.7);
}

[data-testid="stAppDeployButton"] {
  display: none;
}

[data-testid="stMainBlockContainer"], .block-container {
  max-width: 1220px;
  padding-top: 4.75rem;
  padding-bottom: 2.75rem;
  padding-left: 2rem;
  padding-right: 2rem;
}

[data-testid="stMainBlockContainer"] > [data-testid="stVerticalBlock"] {
  gap: 1rem;
}

[data-testid="stSidebar"] {
  background: #efece4;
  border-right: 1px solid var(--sl-border);
}

[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] p {
  color: var(--sl-ink);
}

h1, h2, h3, h4 {
  font-family: "Sora", "Inter", system-ui, sans-serif !important;
  color: var(--sl-ink);
  letter-spacing: -0.025em;
}

p, li {
  line-height: 1.58;
}

[data-testid="stWidgetLabel"] p,
[data-testid="stRadio"] label,
[data-testid="stSelectbox"] label,
[data-testid="stNumberInput"] label,
[data-testid="stSlider"] label,
[data-testid="stToggle"] label,
[data-testid="stCheckbox"] label {
  color: var(--sl-ink);
  font-size: 0.86rem;
  font-weight: 600;
}

[data-testid="stCaptionContainer"], [data-testid="stCaptionContainer"] p {
  color: var(--sl-muted);
}

/* Bordered Streamlit containers become quiet studio panels.
   Streamlit <=1.57 wraps them in stVerticalBlockBorderWrapper; newer releases (1.68+)
   put the border directly on stLayoutWrapper > stVerticalBlock. Every SignalLab bordered
   container carries .sl-panel-head or .sl-mission-kicker, so :has() targets only real
   panels without depending on generated Emotion class names. */
[data-testid="stVerticalBlockBorderWrapper"],
[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(.sl-panel-head),
[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(.sl-mission-kicker) {
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid var(--sl-border) !important;
  border-radius: 16px !important;
  box-shadow: 0 2px 10px -8px rgba(24, 33, 38, 0.22);
}

[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(.sl-panel-head),
[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(.sl-mission-kicker) {
  padding: 1.05rem 1.15rem;
  gap: 0.8rem;
}

[data-testid="stVerticalBlockBorderWrapper"] > [data-testid="stVerticalBlock"] {
  gap: 0.8rem;
}

/* Horizontal radios act as compact navigation / preset pills (React-Aria + legacy DOM). */
[data-testid="stRadio"] [role="radiogroup"] {
  gap: 0.45rem;
  flex-wrap: wrap;
}

[data-testid="stRadio"] [role="radiogroup"] > div {
  margin: 0;
}

[data-testid="stRadio"] [role="radiogroup"] [data-testid="stRadioOption"],
[data-testid="stRadio"] [role="radiogroup"] > label {
  background: rgba(255, 255, 255, 0.8);
  border: 1px solid var(--sl-border);
  border-radius: 10px;
  padding: 0.4rem 0.72rem;
  min-height: 2.15rem;
  gap: 0.45rem;
  margin: 0;
  transition: border-color 120ms ease, background 120ms ease, color 120ms ease;
}

[data-testid="stRadio"] [role="radiogroup"] [data-testid="stRadioOption"]:hover,
[data-testid="stRadio"] [role="radiogroup"] > label:hover {
  border-color: #a9a091;
  background: #ffffff;
}

[data-testid="stRadio"] [role="radiogroup"] [data-testid="stRadioOption"][data-selected="true"],
[data-testid="stRadio"] [role="radiogroup"] > label:has(input:checked) {
  background: var(--sl-ink);
  border-color: var(--sl-ink);
}

[data-testid="stRadio"] [role="radiogroup"] [data-testid="stRadioOption"][data-selected="true"] p,
[data-testid="stRadio"] [role="radiogroup"] > label:has(input:checked) p,
[data-testid="stRadio"] [role="radiogroup"] > label:has(input:checked) span {
  color: #ffffff !important;
}

[data-testid="stRadioOption"][data-selected="true"] > div > div:first-child {
  border-color: #ffffff !important;
  background: transparent !important;
}

[data-testid="stRadioOption"][data-selected="true"] > div > div:first-child > div {
  background: #7dd3c8 !important;
}

[data-testid="stRadioOption"]:has(input:focus-visible) {
  outline: 2px solid var(--sl-teal);
  outline-offset: 2px;
}

.stButton > button, [data-testid="stBaseButton-secondary"], [data-testid="stBaseButton-primary"] {
  border-radius: 10px;
  font-weight: 600;
  min-height: 2.45rem;
}

[data-testid="stBaseButton-secondary"], .stButton > button[kind="secondary"] {
  border-color: #d7d0c3;
  background: #ffffff;
  color: var(--sl-ink);
}

[data-testid="stBaseButton-primary"], .stButton > button[kind="primary"] {
  background: var(--sl-teal);
  border-color: var(--sl-teal);
}

[data-testid="stExpander"] {
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid var(--sl-border);
  border-radius: 14px !important;
  overflow: hidden;
}

[data-testid="stExpander"] summary {
  font-weight: 600;
  color: var(--sl-ink);
}

[data-testid="stDataFrame"], [data-testid="stDataEditor"] {
  border-radius: 12px;
  overflow: hidden;
}

hr {
  border-color: var(--sl-border) !important;
  margin: 0.4rem 0 !important;
}

.sl-brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin: 0 0 0.85rem;
}

.sl-brand-left {
  display: flex;
  align-items: center;
  gap: 0.72rem;
}

.sl-logo {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: var(--sl-ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px -6px rgba(24, 33, 38, 0.45);
  flex: 0 0 auto;
}

.sl-brand-name {
  font-family: "Sora", sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.sl-brand-sub {
  color: var(--sl-muted);
  font-size: 0.76rem;
  margin-top: 0.15rem;
}

.sl-brand-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--sl-muted);
  font-size: 0.76rem;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.76);
  border: 1px solid var(--sl-border);
  border-radius: 999px;
  padding: 0.38rem 0.72rem;
}

.sl-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--sl-teal);
  display: inline-block;
}

.sl-hero {
  --accent: var(--sl-teal);
  --soft: #e7f4f1;
  padding: 0.45rem 0 0.2rem;
}

.sl-eyebrow {
  color: var(--accent, var(--sl-teal));
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.085em;
  text-transform: uppercase;
  margin: 0 0 0.45rem;
}

.sl-hero h1 {
  font-size: clamp(1.85rem, 3vw, 2.5rem);
  line-height: 1.13;
  margin: 0 0 0.65rem;
  padding: 0;
}

.sl-hero-copy {
  color: var(--sl-muted);
  font-size: 1rem;
  line-height: 1.65;
  max-width: 46rem;
  margin: 0;
}

.sl-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.42rem;
  margin-top: 0.85rem;
}

.sl-chip {
  display: inline-flex;
  align-items: center;
  border: 1px solid color-mix(in srgb, var(--accent, var(--sl-teal)) 22%, white);
  background: var(--soft, #e7f4f1);
  color: var(--sl-ink);
  border-radius: 999px;
  padding: 0.28rem 0.62rem;
  font-size: 0.73rem;
  font-weight: 600;
}

.sl-mission-kicker, .sl-panel-kicker {
  color: var(--sl-muted);
  font-size: 0.69rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin: 0 0 0.3rem;
}

.sl-mission-text {
  color: var(--sl-ink);
  font-size: 0.9rem;
  line-height: 1.5;
  margin: 0;
}

.sl-predict-q {
  font-weight: 600;
  font-size: 0.86rem;
  line-height: 1.45;
  color: var(--sl-ink);
  margin: 0.65rem 0 0.1rem;
}

.sl-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.8rem;
  margin-bottom: 0.1rem;
}

.sl-panel-title {
  font-family: "Sora", "Inter", system-ui, sans-serif;
  font-weight: 600;
  font-size: 1.12rem;
  line-height: 1.32;
  letter-spacing: -0.02em;
  color: var(--sl-ink);
  margin: 0;
}

.sl-panel-sub {
  color: var(--sl-muted);
  font-size: 0.81rem;
  line-height: 1.5;
  margin: 0.2rem 0 0;
}

.sl-tag {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--sl-muted);
  background: var(--sl-cream);
  border-radius: 7px;
  padding: 0.28rem 0.5rem;
}

.sl-kpis {
  display: grid;
  grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0.1rem 0 0.15rem;
}

.sl-kpi {
  --tone: var(--sl-ink);
  background: var(--sl-card);
  border: 1px solid var(--sl-border);
  border-top: 3px solid var(--tone);
  border-radius: 13px;
  padding: 0.82rem 0.92rem 0.78rem;
  min-width: 0;
  box-shadow: 0 2px 8px -7px rgba(24, 33, 38, 0.22);
}

.sl-kpi dt {
  color: var(--sl-muted);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.055em;
  text-transform: uppercase;
  margin: 0;
}

.sl-kpi-value {
  font-family: "Sora", sans-serif;
  color: var(--sl-ink);
  font-size: clamp(1.28rem, 2vw, 1.72rem);
  font-weight: 700;
  letter-spacing: -0.035em;
  line-height: 1.2;
  margin: 0.34rem 0 0.22rem;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.sl-kpi-note {
  color: var(--sl-muted);
  font-size: 0.75rem;
  line-height: 1.38;
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.sl-insight {
  --tone: var(--sl-ink);
  --bg: #f2efe8;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.75rem;
  align-items: start;
  background: var(--bg);
  border: 1px solid color-mix(in srgb, var(--tone) 16%, white);
  border-left: 4px solid var(--tone);
  border-radius: 12px;
  padding: 0.9rem 1rem;
}

.sl-insight.good { --tone: var(--sl-teal); --bg: #edf7f4; }
.sl-insight.warn { --tone: var(--sl-coral); --bg: #fdf0ed; }
.sl-insight.info { --tone: var(--sl-blue); --bg: #eef4fd; }
.sl-insight.amber { --tone: var(--sl-amber); --bg: #fcf5e7; }

.sl-insight-icon {
  width: 25px;
  height: 25px;
  border-radius: 8px;
  background: var(--tone);
  color: white;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.78rem;
  font-weight: 700;
  margin-top: 0.05rem;
}

.sl-insight-title {
  font-weight: 700;
  font-size: 0.9rem;
  color: var(--sl-ink);
  margin: 0 0 0.2rem;
}

.sl-insight-body {
  color: #33404a;
  font-size: 0.86rem;
  line-height: 1.58;
  margin: 0;
}

.sl-plan-list {
  display: grid;
  gap: 0.55rem;
  margin-top: 0.35rem;
}

.sl-plan-row {
  display: grid;
  grid-template-columns: minmax(115px, 0.8fr) minmax(130px, 2fr) 72px;
  align-items: center;
  gap: 0.8rem;
  font-size: 0.83rem;
}

.sl-plan-name { font-weight: 700; color: var(--sl-ink); }
.sl-plan-desc { display: block; color: var(--sl-muted); font-size: 0.73rem; font-weight: 400; margin-top: 0.1rem; }
.sl-track { height: 8px; border-radius: 999px; background: var(--sl-cream); overflow: hidden; }
.sl-fill { height: 100%; border-radius: 999px; background: #b7bec6; }
.sl-fill.best { background: var(--sl-teal); }
.sl-plan-val { font-family: "JetBrains Mono", monospace; text-align: right; font-weight: 600; color: var(--sl-ink); }

.sl-formula {
  background: #182126;
  color: #f8f5ee;
  border-radius: 12px;
  padding: 0.85rem 1rem;
  margin: 0.35rem 0 0.8rem;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 0.79rem;
  line-height: 1.65;
  overflow-x: auto;
}

.sl-assumptions {
  display: grid;
  gap: 0.45rem;
  margin: 0.3rem 0 0;
  padding: 0;
  list-style: none;
}

.sl-assumptions li {
  color: var(--sl-muted);
  font-size: 0.82rem;
  padding-left: 0.95rem;
  position: relative;
}

.sl-assumptions li::before {
  content: "•";
  color: var(--sl-teal);
  position: absolute;
  left: 0;
  font-weight: 700;
}

.sl-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.85rem 0 0.2rem;
  color: var(--sl-muted);
  font-size: 0.8rem;
}

.sl-footer {
  border-top: 1px solid var(--sl-border);
  margin-top: 1.2rem;
  padding-top: 1rem;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  color: var(--sl-muted);
  font-size: 0.74rem;
}

.sl-mono { font-family: "JetBrains Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; }

@media (max-width: 820px) {
  [data-testid="stMainBlockContainer"], .block-container {
    padding: 4.35rem 1rem 2rem;
  }
  .sl-brand-meta { display: none; }
  .sl-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
  .sl-plan-row { grid-template-columns: minmax(100px, 1fr) minmax(80px, 1.3fr) 60px; gap: 0.5rem; }
}

@media (max-width: 460px) {
  .sl-kpis { gap: 0.55rem; }
  .sl-kpi { padding: 0.7rem 0.72rem 0.66rem; }
  .sl-kpi-value { font-size: 1.24rem; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; }
}
"""


@dataclass(frozen=True)
class Kpi:
    label: str
    value: str
    note: str = ""
    tone: str = "ink"


def inject_styles() -> None:
    st.markdown(f"<style>{GLOBAL_CSS}</style>", unsafe_allow_html=True)


def fmt_count(value: float | int | None) -> str:
    if value is None or not math.isfinite(float(value)):
        return "—"
    return f"{float(value):,.0f}"


def fmt_money(value: float | None, compact: bool = True) -> str:
    if value is None or not math.isfinite(float(value)):
        return "—"
    number = float(value)
    sign = "-" if number < 0 else ""
    magnitude = abs(number)
    if compact and magnitude >= 1_000_000:
        return f"{sign}${magnitude / 1_000_000:,.2f}M"
    if compact and magnitude >= 1_000:
        return f"{sign}${magnitude / 1_000:,.1f}k"
    return f"{sign}${magnitude:,.0f}"


def fmt_pct(ratio: float | None, digits: int = 1, signed: bool = False) -> str:
    if ratio is None or not math.isfinite(float(ratio)):
        return "—"
    spec = f"+.{digits}f" if signed else f".{digits}f"
    return f"{float(ratio) * 100:{spec}}%"


def fmt_pp(pp: float | None, digits: int = 2, signed: bool = True) -> str:
    if pp is None or not math.isfinite(float(pp)):
        return "—"
    spec = f"+.{digits}f" if signed else f".{digits}f"
    return f"{float(pp):{spec}} pp"


def fmt_p_value(p_value: float) -> str:
    if not math.isfinite(p_value):
        return "—"
    if p_value < 0.0001:
        return "<0.0001"
    return f"{p_value:.4f}"


def fmt_p_as_noise_pct(p_value: float) -> str:
    if not math.isfinite(p_value):
        return "—"
    pct_value = p_value * 100
    if pct_value < 0.01:
        return "<0.01%"
    if pct_value < 1:
        return f"{pct_value:.2f}%"
    return f"{pct_value:.1f}%"


def brand_bar() -> None:
    st.markdown(
        dedent(
            """
            <div class="sl-brand">
              <div class="sl-brand-left">
                <span class="sl-logo" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="22" height="22">
                    <path d="M3 17c3.5 0 4.5-10 8-10s4.5 10 10 10" fill="none" stroke="#FAF7F2" stroke-width="2.2" stroke-linecap="round"/>
                    <circle cx="12.5" cy="12.2" r="2" fill="#E3A62F"/>
                  </svg>
                </span>
                <div>
                  <div class="sl-brand-name">SignalLab</div>
                  <div class="sl-brand-sub">Interactive statistics for marketing &amp; media</div>
                </div>
              </div>
              <div class="sl-brand-meta"><span class="sl-dot"></span>Live simulations · formulas one click away</div>
            </div>
            """
        ).strip(),
        unsafe_allow_html=True,
    )


def _on_nav_change() -> None:
    selected = st.session_state["sl_lab_nav"]
    st.session_state["sl_active_lab"] = selected
    st.query_params["lab"] = selected


def switch_lab(lab_id: str) -> None:
    if lab_id not in LABS:
        return
    st.session_state["sl_active_lab"] = lab_id
    st.session_state["sl_lab_nav"] = lab_id
    st.query_params["lab"] = lab_id


def lab_navigation() -> LabMeta:
    lab_ids = list(LABS)
    requested = st.query_params.get("lab")
    valid_request = requested if isinstance(requested, str) and requested in LABS else None
    if "sl_active_lab" not in st.session_state:
        st.session_state["sl_active_lab"] = valid_request or lab_ids[0]
    elif valid_request is not None and valid_request != st.session_state["sl_active_lab"]:
        # Honor direct edits to ?lab=... in an already-running session.
        st.session_state["sl_active_lab"] = valid_request
        st.session_state["sl_lab_nav"] = valid_request
    if "sl_lab_nav" not in st.session_state:
        st.session_state["sl_lab_nav"] = st.session_state["sl_active_lab"]

    st.radio(
        "Choose an interactive lab",
        options=lab_ids,
        format_func=lambda key: LABS[key].nav_label,
        horizontal=True,
        label_visibility="collapsed",
        key="sl_lab_nav",
        on_change=_on_nav_change,
    )
    return LABS[st.session_state["sl_active_lab"]]


def revision(lab_id: str) -> int:
    return int(st.session_state.get(f"sl_rev_{lab_id}", 0))


def reset_lab(lab_id: str) -> None:
    key = f"sl_rev_{lab_id}"
    st.session_state[key] = revision(lab_id) + 1
    st.session_state.pop(f"sl_mc_{lab_id}", None)


def lab_hero(meta: LabMeta, rev: int) -> None:
    left, right = st.columns([1.55, 1.0], gap="large")
    chips = "".join(f'<span class="sl-chip">{escape(c)}</span>' for c in meta.concepts)
    with left:
        st.markdown(
            dedent(
                f"""
                <section class="sl-hero" style="--accent:{meta.accent};--soft:{meta.soft}">
                  <p class="sl-eyebrow">Lab {meta.number} · {escape(meta.discipline)}</p>
                  <h1>{escape(meta.title)}</h1>
                  <p class="sl-hero-copy">{escape(meta.summary)}</p>
                  <div class="sl-chips">{chips}</div>
                </section>
                """
            ).strip(),
            unsafe_allow_html=True,
        )
    with right:
        with st.container(border=True):
            st.markdown(
                dedent(
                    f"""
                    <p class="sl-mission-kicker">Your mission</p>
                    <p class="sl-mission-text">{escape(meta.mission)}</p>
                    <p class="sl-predict-q">{escape(meta.prediction_question)}</p>
                    """
                ).strip(),
                unsafe_allow_html=True,
            )
            placeholder = "Choose a prediction…"
            pick = st.selectbox(
                "Your prediction before exploring",
                options=(placeholder, *meta.prediction_options),
                label_visibility="collapsed",
                key=f"sl_pred_{meta.id}_{rev}",
            )
            if pick != placeholder:
                st.caption("Prediction noted for this session. Adjust the controls and compare with the evidence.")


def panel_header(title: str, subtitle: str = "", kicker: str = "", tag: str = "") -> None:
    kicker_html = f'<p class="sl-panel-kicker">{escape(kicker)}</p>' if kicker else ""
    sub_html = f'<p class="sl-panel-sub">{escape(subtitle)}</p>' if subtitle else ""
    tag_html = f'<span class="sl-tag">{escape(tag)}</span>' if tag else ""
    st.markdown(
        dedent(
            f"""
            <div class="sl-panel-head">
              <div>{kicker_html}<div class="sl-panel-title" role="heading" aria-level="3">{escape(title)}</div>{sub_html}</div>
              {tag_html}
            </div>
            """
        ).strip(),
        unsafe_allow_html=True,
    )


@lru_cache(maxsize=1)
def _button_supports_icon() -> bool:
    return "icon" in inspect.signature(st.button).parameters


def icon_kwargs(name: str) -> dict[str, str]:
    """Material icon kwarg when supported (avoids missing-glyph boxes on minimal fonts)."""
    return {"icon": f":material/{name}:"} if _button_supports_icon() else {}


def controls_header(rev: int, lab_id: str, subtitle: str) -> None:
    left, right = st.columns([5.5, 1.1], vertical_alignment="center")
    with left:
        panel_header("Scenario controls", subtitle, kicker="Set up the world")
    with right:
        st.button(
            "Reset",
            key=f"sl_reset_{lab_id}_{rev}",
            on_click=reset_lab,
            args=(lab_id,),
            help="Restore this lab's default controls.",
            **icon_kwargs("restart_alt"),
        )


def kpi_grid(items: Sequence[Kpi], *, columns: int | None = None) -> None:
    cards: list[str] = []
    for item in items:
        tone = TONE_COLORS.get(item.tone, item.tone)
        note = f'<dd class="sl-kpi-note">{escape(item.note)}</dd>' if item.note else ""
        cards.append(
            dedent(
                f"""
                <div class="sl-kpi" style="--tone:{tone}">
                  <dt>{escape(item.label)}</dt>
                  <dd class="sl-kpi-value">{escape(item.value)}</dd>
                  {note}
                </div>
                """
            ).strip()
        )
    column_count = max(1, columns if columns is not None else len(items))
    st.markdown(
        f'<dl class="sl-kpis" style="--cols:{column_count}">{"".join(cards)}</dl>',
        unsafe_allow_html=True,
    )


def insight(title: str, body_html: str, tone: str = "neutral", symbol: str = "i") -> None:
    """Render a callout. Callers pass trusted markup with all dynamic values escaped."""
    st.markdown(
        dedent(
            f"""
            <aside class="sl-insight {escape(tone)}">
              <span class="sl-insight-icon" aria-hidden="true">{escape(symbol)}</span>
              <div>
                <p class="sl-insight-title">{escape(title)}</p>
                <p class="sl-insight-body">{body_html}</p>
              </div>
            </aside>
            """
        ).strip(),
        unsafe_allow_html=True,
    )


def assumptions(items: Sequence[str]) -> None:
    rows = "".join(f"<li>{escape(item)}</li>" for item in items)
    st.markdown(f'<ul class="sl-assumptions">{rows}</ul>', unsafe_allow_html=True)


def formula_box(text: str) -> None:
    st.markdown(f'<div class="sl-formula">{escape(text)}</div>', unsafe_allow_html=True)


def plan_ranking(rows: Sequence[tuple[str, str, float]], best_value: float) -> None:
    rendered: list[str] = []
    safe_max = max(best_value, 1e-9)
    for name, description, value in rows:
        is_best = abs(value - best_value) < 1e-9
        width = max(0.0, min(100.0, value / safe_max * 100.0))
        rendered.append(
            dedent(
                f"""
                <div class="sl-plan-row">
                  <div class="sl-plan-name">{escape(name)}<span class="sl-plan-desc">{escape(description)}</span></div>
                  <div class="sl-track"><div class="sl-fill {'best' if is_best else ''}" style="width:{width:.1f}%"></div></div>
                  <div class="sl-plan-val">{value:,.1f}</div>
                </div>
                """
            ).strip()
        )
    st.markdown(f'<div class="sl-plan-list">{"".join(rendered)}</div>', unsafe_allow_html=True)


def style_figure(
    fig: go.Figure,
    *,
    height: int = 360,
    x_title: str = "",
    y_title: str = "",
    hovermode: str | bool | None = None,
    show_legend: bool = True,
    margin: dict[str, int] | None = None,
) -> go.Figure:
    fig.update_layout(
        height=height,
        font=dict(family="Inter, sans-serif", size=12, color=PALETTE["ink"]),
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        margin=margin or dict(l=48, r=22, t=24, b=46),
        hoverlabel=dict(bgcolor="#182126", font=dict(color="#FFFFFF", family="Inter, sans-serif")),
        showlegend=show_legend,
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.02,
            xanchor="left",
            x=0,
            font=dict(size=11, color=PALETTE["muted"]),
            bgcolor="rgba(0,0,0,0)",
        ),
        xaxis_title=x_title,
        yaxis_title=y_title,
        bargap=0.28,
    )
    if hovermode is not None:
        fig.update_layout(hovermode=hovermode)
    fig.update_xaxes(
        gridcolor=PALETTE["grid"],
        linecolor="#D8D1C5",
        tickfont=dict(color=PALETTE["muted"], size=11),
        title_font=dict(color=PALETTE["muted"], size=11),
        zerolinecolor="#D8D1C5",
    )
    fig.update_yaxes(
        gridcolor=PALETTE["grid"],
        linecolor="#D8D1C5",
        tickfont=dict(color=PALETTE["muted"], size=11),
        title_font=dict(color=PALETTE["muted"], size=11),
        zerolinecolor="#D8D1C5",
    )
    return fig


@lru_cache(maxsize=1)
def _plotly_kwargs() -> dict[str, bool]:
    params = inspect.signature(st.plotly_chart).parameters
    return {"modern_width": "width" in params, "alt": "alt" in params}


@lru_cache(maxsize=1)
def _editor_modern_width() -> bool:
    return "width" in inspect.signature(st.data_editor).parameters


def render_chart(fig: go.Figure, *, key: str, alt: str) -> None:
    support = _plotly_kwargs()
    kwargs: dict[str, Any] = {"key": key, "config": PLOTLY_CONFIG}
    if support["modern_width"]:
        kwargs["width"] = "stretch"
    else:
        kwargs["use_container_width"] = True
    if support["alt"]:
        kwargs["alt"] = alt
    st.plotly_chart(fig, **kwargs)


def stretch_editor(**kwargs: Any):
    if _editor_modern_width():
        kwargs["width"] = "stretch"
    else:
        kwargs["use_container_width"] = True
    return st.data_editor(**kwargs)


def lab_pager(meta: LabMeta) -> None:
    ids = list(LABS)
    idx = ids.index(meta.id)
    prev_id = ids[idx - 1] if idx > 0 else None
    next_id = ids[idx + 1] if idx + 1 < len(ids) else None
    left, center, right = st.columns([1.2, 1.4, 1.2], vertical_alignment="center")
    with left:
        if prev_id:
            st.button(
                f"← {LABS[prev_id].nav_label}",
                key=f"sl_prev_{meta.id}",
                on_click=switch_lab,
                args=(prev_id,),
            )
    with center:
        st.markdown(
            f'<div style="text-align:center;color:{PALETTE["muted"]};font-size:.78rem">Lab {idx + 1} of {len(ids)}</div>',
            unsafe_allow_html=True,
        )
    with right:
        if next_id:
            st.button(
                f"Next: {LABS[next_id].nav_label} →",
                key=f"sl_next_{meta.id}",
                type="primary",
                on_click=switch_lab,
                args=(next_id,),
            )


def footer() -> None:
    st.markdown(
        dedent(
            """
            <footer class="sl-footer">
              <span><strong>SignalLab</strong> · Synthetic worlds with known truth, computed in your session.</span>
              <span class="sl-mono">z-test · Newcombe CI · adstock · Hill · negative binomial · holdout lift</span>
            </footer>
            """
        ).strip(),
        unsafe_allow_html=True,
    )
