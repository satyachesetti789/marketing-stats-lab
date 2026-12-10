export type SkillLevel = 'nocode' | 'python' | 'web' | 'pro';
export type LearningGoal = 'intuition' | 'datasets' | 'portfolio' | 'team';
export type TimeBudget = 'weekend' | 'month' | 'ongoing';

export interface BuildOption {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  stack: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  prototypeTime: string;
  hostingCost: string;
  bestFor: string;
  firstProject: string;
  summary: string;
  strengths: string[];
  tradeoffs: string[];
  steps: { title: string; detail: string }[];
  codeLanguage: string;
  codeFilename: string;
  starterCode: string;
  scores: {
    skill: Record<SkillLevel, number>;
    goal: Record<LearningGoal, number>;
    time: Record<TimeBudget, number>;
  };
  matrix: {
    codingRequired: string;
    mathPower: string;
    interactivity: string;
    realCsvReady: string;
    portfolioValue: string;
    freeHost: string;
  };
}

export const BUILD_OPTIONS: BuildOption[] = [
  {
    id: 'streamlit-marimo',
    name: 'Python Reactive App (Marimo or Streamlit)',
    shortName: 'Streamlit / Marimo',
    tagline: 'Fastest way to pair real statistical libraries with instant sliders and CSV uploads.',
    stack: ['Python', 'Streamlit or Marimo', 'SciPy', 'Plotly', 'PyMC'],
    difficulty: 'Beginner',
    prototypeTime: '2–3 hours',
    hostingCost: 'Free (Community Cloud / GitHub Pages WASM)',
    bestFor: 'Learners who want real marketing math (t-tests, OLS, Bayesian MMM) without wrestling with CSS or front-end state.',
    firstProject: 'A 1-page A/B Test Power & Sample Size Calculator where you upload a campaign CSV or test slider scenarios.',
    summary:
      'Marimo (reactive Python notebooks that also run in the browser via WebAssembly) and Streamlit turn ~40 lines of readable Python straight into an interactive lab. Unlike front-end JS, you get battle-tested SciPy, statsmodels, scikit-learn, and PyMC-Marketing right out of the box—the exact tools marketing scientists use at work.',
    strengths: [
      'Direct access to real marketing science packages (SciPy, statsmodels, CausalPy, PyMC-Marketing).',
      'Zero HTML/CSS boilerplate—add a slider in one single line of Python.',
      'Marimo prevents stale hidden-state bugs found in classic Jupyter notebooks.',
      'Easy to switch from textbook formulas to uploading real Meta/Google Ads exports.',
    ],
    tradeoffs: [
      'Less silky micro-animations and custom visual storytelling polish than React + SVG/D3.',
      'Streamlit re-runs scripts top-to-bottom on slider drag (needs @st.cache_data for heavy simulations).',
    ],
    steps: [
      { title: 'Pick Marimo or Streamlit', detail: 'Choose Marimo if you want prose + math notes + live sliders in one notebook file; choose Streamlit for a crisp multi-page web tool.' },
      { title: 'Build a synthetic simulator first', detail: 'Write a 15-line NumPy function generating campaign conversions or weekly spend with hidden true parameters.' },
      { title: 'Wire 3–4 sliders to one Plotly chart', detail: 'Expose decay λ, half-saturation K, sample size n, or holdout %, so you see the curve shift immediately.' },
      { title: 'Publish a public URL', detail: 'Deploy free on Streamlit Community Cloud (or export Marimo to GitHub Pages via molab/WASM) and log what surprised you.' },
    ],
    codeLanguage: 'python',
    codeFilename: 'ab_mmm_lab.py  (run: streamlit run ab_mmm_lab.py)',
    starterCode: `import numpy as np
import streamlit as st
from scipy.stats import norm

st.title("Mini Marketing Science Lab")
tab1, tab2 = st.tabs(["A/B Test Z-Test", "Adstock + Hill"])

with tab1:
    n = st.slider("Visitors per variant", 200, 15000, 3000, step=100)
    p_a = st.slider("True control CVR (%)", 1.0, 15.0, 4.0) / 100
    lift = st.slider("True relative lift (%)", -20, 40, 15) / 100
    p_b = p_a * (1 + lift)
    seed = st.number_input("Random seed", 0, 99999, 42)

    # Simulate observed sample counts; test p_hat, NOT the hidden true rates.
    rng = np.random.default_rng(int(seed))
    conv_a, conv_b = int(rng.binomial(n, p_a)), int(rng.binomial(n, p_b))
    phat_a, phat_b = conv_a / n, conv_b / n
    p_pool = (conv_a + conv_b) / (2 * n)
    if p_pool in (0.0, 1.0):
        z, p_val = 0.0, 1.0
    else:
        se = np.sqrt(2 * p_pool * (1 - p_pool) / n)
        z = (phat_b - phat_a) / se
        p_val = float(2 * norm.sf(abs(z)))
    st.write(f"Observed: {conv_a}/{n} ({phat_a:.2%}) vs {conv_b}/{n} ({phat_b:.2%})")
    st.metric("Two-sided p-value", f"{p_val:.4f}", "Significant" if p_val < 0.05 else "Not significant")

with tab2:
    lam = st.slider("Adstock retention (λ)", 0.0, 0.85, 0.45)
    k = st.slider("Half-saturation K ($k)", 20, 120, 55)
    s = st.slider("Hill shape (S)", 0.7, 3.5, 1.6)
    spend = np.array([40, 40, 40, 0, 0, 0, 40, 40, 40, 0, 0, 0], dtype=float)
    adstock = np.zeros_like(spend)
    for t in range(len(spend)):
        adstock[t] = spend[t] + (lam * adstock[t - 1] if t > 0 else 0.0)
    revenue = 220 * (adstock ** s) / (adstock ** s + k ** s)
    st.line_chart({"Spend ($k)": spend, "Adstock": adstock, "Revenue ($k)": revenue})`,
    scores: {
      skill: { nocode: 55, python: 98, web: 72, pro: 92 },
      goal: { intuition: 86, datasets: 98, portfolio: 85, team: 90 },
      time: { weekend: 96, month: 92, ongoing: 88 },
    },
    matrix: {
      codingRequired: 'Low Python',
      mathPower: '★★★★★ Full SciPy/PyMC',
      interactivity: '★★★★☆ Fast sliders',
      realCsvReady: 'Yes (native pandas)',
      portfolioValue: 'High (Data/MktSci)',
      freeHost: 'Streamlit Cloud / WASM',
    },
  },
  {
    id: 'react-explorable',
    name: 'Interactive Web Explorables (React + SVG/D3)',
    shortName: 'React + D3 / SVG',
    tagline: 'Seeing Theory–style visual labs with 60fps tactile curves—the exact pattern powering SignalLab.',
    stack: ['React', 'TypeScript', 'Tailwind CSS', 'SVG / D3.js', 'Vite'],
    difficulty: 'Intermediate',
    prototypeTime: '1 weekend',
    hostingCost: 'Free (Vercel / Netlify / Cloudflare Pages)',
    bestFor: 'Building deep first-principles intuition (because coding each equation yourself cements it!) plus a show-stopping portfolio site.',
    firstProject: 'Fork the formula logic for Hill saturation + tangent lines and add a 2-channel optimal budget allocator slider.',
    summary:
      'When you implement normal tails, Wilson/Newcombe score intervals, and Hill derivatives right inside browser SVG, nothing stays a black box. Instant 60fps transitions let learners *feel* how sample size squeezes variance or how S-curves reward pulsing—and anyone can open it on phone or desktop with zero cold-start spin-up.',
    strengths: [
      'Best-in-class speed, aesthetics, responsive feel, and custom editorial storytelling.',
      'Zero backend server costs—static bundles load instantaneously forever.',
      'Implementing the formulas directly forces crystal-clear mathematical comprehension.',
      'Unmatched recruiter & LinkedIn shareability compared to raw notebook screenshots.',
    ],
    tradeoffs: [
      'No built-in Bayesian MCMC sampler (PyMC/Stan)—advanced inference needs WebAssembly or pre-computed grids.',
      'Requires JavaScript/TypeScript fluency and manual chart accessibility work.',
    ],
    steps: [
      { title: 'Isolate pure math in utils/stats.ts', detail: 'Keep statistical formulas framework-free and cross-check every output against Python SciPy in unit tests.' },
      { title: 'Design 1 visual concept per lab', detail: 'Avoid bloated dashboards. Pair 3–5 purposeful sliders with one unmistakable diagram and a plain-English verdict.' },
      { title: 'Add real-world presets + randomness', detail: 'Include presets ("Branded Search", "A/A Test") and a "Simulate draw" button to build intuition for sampling variance.' },
      { title: 'End with a 1-question check', detail: 'Prompt yourself (or readers) to predict what happens before dragging a slider—active recall doubles retention.' },
    ],
    codeLanguage: 'typescript',
    codeFilename: 'utils/mmm.ts',
    starterCode: `export function geometricAdstock(spends: readonly number[], lambda: number): number[] {
  if (!(lambda >= 0 && lambda < 1)) throw new RangeError("lambda must be in [0, 1)");
  let carry = 0;
  return spends.map((spend) => {
    carry = spend + lambda * carry;
    return carry;
  });
}

// Hill response f(x), average return f(x)/x, and exact marginal slope f'(x).
// At x <= 0: f'(0) is 0 for s > 1, vMax/k for s = 1, and Infinity for s < 1.
export function hillMetrics(x: number, k: number, s: number, vMax: number) {
  if (x <= 0) {
    const mRoas = s > 1 ? 0 : s === 1 ? vMax / k : Infinity;
    return { revenue: 0, avgRoas: 0, mRoas };
  }
  const ratioS = (x / k) ** s;
  const revenue = (vMax * ratioS) / (1 + ratioS);
  const mRoas = ((vMax * s) / k) * (x / k) ** (s - 1) / (1 + ratioS) ** 2;
  return { revenue, avgRoas: revenue / x, mRoas };
}`,
    scores: {
      skill: { nocode: 25, python: 62, web: 99, pro: 86 },
      goal: { intuition: 99, datasets: 62, portfolio: 99, team: 92 },
      time: { weekend: 76, month: 96, ongoing: 98 },
    },
    matrix: {
      codingRequired: 'Moderate JS/TS',
      mathPower: '★★★☆☆ Closed-form + MC',
      interactivity: '★★★★★ 60fps custom SVG',
      realCsvReady: 'Medium (PapaParse)',
      portfolioValue: '★★★★★ Standout',
      freeHost: 'Vercel / Netlify / GH Pages',
    },
  },
  {
    id: 'spreadsheet-sandbox',
    name: 'No-Code Spreadsheet Science Sandbox',
    shortName: 'Google Sheets / Excel',
    tagline: 'Zero setup, full formula transparency—see every adstock row and z-score live inside cells.',
    stack: ['Google Sheets or Excel', 'Data Tables', 'Excel Solver', 'Sparklines'],
    difficulty: 'Beginner',
    prototypeTime: '45 minutes',
    hostingCost: 'Free (Google Sheets)',
    bestFor: 'Starting *today* with zero coding friction, or explaining MMM & A/B testing to finance/media stakeholders who live in Excel.',
    firstProject: 'Build a 24-week MMM tab with lambda in cell $C$2, add Solver to maximize total revenue across 3 channels for a fixed $100k budget.',
    summary:
      'Surprisingly, many VP-level marketing scientists still prototype models in spreadsheets first. Writing `=B5 + $C$2*C4` and dragging down 24 rows makes adstock memory click viscerally. Excel Solver even lets you run real constrained non-linear budget optimization across multiple Hill curves without writing a single line of code.',
    strengths: [
      'Zero installation or programming barrier—start modeling inside 5 minutes.',
      'Total transparency: click any cell to inspect intermediate numbers visually.',
      'Instantly usable during real marketing budget planning meetings.',
      'Built-in `NORM.S.DIST`, `T.TEST`, `BINOM.DIST`, and `POISSON.DIST` functions.',
    ],
    tradeoffs: [
      'Sliders and Monte Carlo resampling feel clunky beyond ~1,000 trials.',
      'Easy to accidentally break a dragged formula; lacks clean Git version history.',
    ],
    steps: [
      { title: 'Create a single "Inputs" box in shaded cells', detail: 'Put parameters like Visitors (B2), Control CVR (B3), Lift (B4), Decay λ (B5) in dedicated blue-text cells.' },
      { title: 'Compute every intermediate step in visible columns', detail: 'Never nest 5 formulas in one cell while learning—keep Spend, Carryover, Adstock, Response, and mROAS side by side.' },
      { title: 'Link dynamic line & bar charts', detail: 'Change one input cell (e.g., λ from 0.1 to 0.7) and watch both the time series and response chart update together.' },
      { title: 'Run Solver for 3-channel allocation', detail: 'Ask Solver to maximize sum(Revenue) subject to sum(Spend) = $100k and discover it automatically equalizes mROAS!' },
    ],
    codeLanguage: 'excel',
    codeFilename: 'Google Sheets / Excel — copy straight into cells',
    starterCode: `[TAB 1: TWO-PROPORTION A/B TEST]
Inputs: B2 = visitors per arm, B3 = control conversions, B4 = variant conversions
Paste only the =formula part into the target cell:

B5  (pA)       =B3/B2
B6  (pB)       =B4/B2
B7  (pPool)    =(B3+B4)/(2*B2)
B8  (SE)       =SQRT(B7*(1-B7)*(2/B2))
B9  (Z score)  =IF(B8=0, 0, (B6-B5)/B8)
B10 (p-value)  =2*NORM.S.DIST(-ABS(B9), TRUE)

[TAB 2: GEOMETRIC ADSTOCK + HILL SATURATION]
Inputs: C1 = retention λ (0.5), C2 = half-sat K (50), C3 = shape S (1.6), C4 = Vmax (230)
Column B6:B21 = weekly spend for weeks 1–16

C6  (week 1 adstock)  =B6
C7  (week 2+ adstock) =B7 + $C$1*C6     [fill C7 down to C21]
D6  (Hill response)   =IF(C6=0, 0, $C$4*(C6^$C$3)/((C6^$C$3)+($C$2^$C$3)))   [fill D6 down to D21]

[TAB 3: POISSON REACH FROM GRPs]
Input: F2 = GRPs (for example 150)
F3  (Reach 1+)   =1-POISSON.DIST(0, F2/100, FALSE)
F4  (Avg Freq)   =(F2/100)/F3`,
    scores: {
      skill: { nocode: 99, python: 74, web: 52, pro: 64 },
      goal: { intuition: 82, datasets: 78, portfolio: 58, team: 96 },
      time: { weekend: 99, month: 76, ongoing: 60 },
    },
    matrix: {
      codingRequired: 'None (formulas)',
      mathPower: '★★★☆☆ + Solver opt.',
      interactivity: '★★☆☆☆ Cell inputs',
      realCsvReady: 'Yes (up to ~100k rows)',
      portfolioValue: 'Moderate (Ops/Planning)',
      freeHost: 'Google Sheets link',
    },
  },
  {
    id: 'quarto-observable',
    name: 'Interactive Study Blog (Quarto + Observable JS)',
    shortName: 'Quarto + Observable',
    tagline: 'Write beautiful textbook notes with LaTeX equations and live reactive widgets inside Markdown.',
    stack: ['Quarto', 'Markdown + LaTeX', 'Observable JS', 'Observable Plot', 'Python / R'],
    difficulty: 'Intermediate',
    prototypeTime: '1 afternoon',
    hostingCost: 'Free (Quarto Pub / GitHub Pages)',
    bestFor: 'Learners who retain concepts by writing public "explain it in my own words" essays combining prose, LaTeX math, and live charts.',
    firstProject: 'Publish "Chapter 1: Why 100 GRPs Never Reaches 100% of Your Audience" with a live GRP slider and Poisson bar chart.',
    summary:
      'Quarto (built by Posit) lets you combine Python or R analysis chunks with native client-side Observable JS (`{ojs}`) sliders and charts in the very same `.qmd` Markdown file. Render it into an online digital textbook—applying the Feynman Technique while creating credible published writing.',
    strengths: [
      'First-class LaTeX formulas, footnotes, citations, and clean scientific journal layout.',
      'Run heavy R (Robyn) or Python simulations at build time, while `{ojs}` sliders stay instant with no server.',
      'Grows naturally chapter-by-chapter into your own open-source Marketing Science handbook.',
    ],
    tradeoffs: [
      'Mixing Python/R syntax with Observable JS reactivity takes a weekend to get fluent.',
      'Less flexible for complex multi-step quizzes or custom app workflows than React.',
    ],
    steps: [
      { title: 'Install Quarto CLI', detail: 'Run `quarto create project book mkt-sci-notes` to scaffold a clean multi-chapter website.' },
      { title: 'Follow the Feynman template per chapter', detail: 'Structure every note as: Business Question → Live Widget → Plain-English Intuition → Formula → Real Pitfall.' },
      { title: 'Add lightweight {ojs} sliders', detail: 'Use `viewof grp = Inputs.range([10, 400])` + `Plot.barY(...)`—charts recompute reactively in milliseconds.' },
      { title: 'Ship one chapter per week', detail: 'Publish straight via `quarto publish gh-pages` to build compounding learning accountability.' },
    ],
    codeLanguage: 'markdown',
    codeFilename: 'reach-frequency.qmd  (run: quarto preview)',
    starterCode: `---
title: "Reach & Frequency Basics"
format: html
---

Under random (Poisson) exposure with mean $\\mu = \\text{GRP}/100$, the share
seeing $k$ ads is $P(X=k) = e^{-\\mu} \\mu^k / k!$.

\`\`\`{ojs}
viewof grp = Inputs.range([20, 350], {value: 140, step: 10, label: "Total GRPs"})
mu = grp / 100
reach = (1 - Math.exp(-mu)) * 100

bins = d3.range(0, 10).map(k => {
  const fact = d3.range(1, k + 1).reduce((a, b) => a * b, 1);
  return { exposures: k, pct: Math.exp(-mu) * (mu ** k) / fact * 100 };
})

md\`**Reach (1+):** \${reach.toFixed(1)}% · **Avg Freq:** \${(grp / reach).toFixed(2)}×\`

Plot.plot({
  y: { label: "% of target audience", domain: [0, 50] },
  marks: [Plot.barY(bins, { x: "exposures", y: "pct", fill: "#0F766E" })]
})
\`\`\``,
    scores: {
      skill: { nocode: 38, python: 80, web: 88, pro: 95 },
      goal: { intuition: 93, datasets: 84, portfolio: 94, team: 89 },
      time: { weekend: 82, month: 95, ongoing: 99 },
    },
    matrix: {
      codingRequired: 'Low–Mod MD + JS/Py',
      mathPower: '★★★★★ LaTeX + Py/R',
      interactivity: '★★★★☆ Reactive Plot',
      realCsvReady: 'Yes (pre-processed)',
      portfolioValue: '★★★★★ Digital Book',
      freeHost: 'Quarto Pub / GH Pages',
    },
  },
  {
    id: 'simulation-bayesian',
    name: 'Synthetic Data Lab (Jupyter + PyMC-Marketing)',
    shortName: 'PyMC Simulation Lab',
    tagline: 'Generate fake worlds where you know the hidden truth—then verify if real MMM & causal models recover it.',
    stack: ['Python', 'NumPy', 'CausalPy', 'PyMC-Marketing', 'Google Meridian'],
    difficulty: 'Advanced',
    prototypeTime: '1–2 weekends',
    hostingCost: 'Free (Google Colab)',
    bestFor: 'Aspiring or practicing Marketing Scientists ready to go from conceptual intuition to real Bayesian econometrics & causal recovery.',
    firstProject: 'Simulate 104 weeks of TV + Search spend + seasonality, fit an OLS vs Bayesian MMM, and measure parameter recovery error.',
    summary:
      'The fastest way to master causal inference and MMM isn’t downloading messy CSVs (where nobody knows the true lift!). It’s writing a Data Generating Process (DGP) where *you* hard-code true `lambda = 0.6` and `true_lift = +2%`, deliberately inject confounding like holiday demand spikes, and watch naive regression fail while properly specified Bayesian models recover the truth.',
    strengths: [
      'Trains exact production skills tested in Meta, Google, Uber, and agency Marketing Science interviews.',
      'Teaches subtle pitfalls you never notice on clean plots: multicollinearity, omitted-variable bias, wide posteriors.',
      'Free Colab GPUs remove local environment setup headaches.',
    ],
    tradeoffs: [
      'Not instantaneously interactive—MCMC posterior sampling takes 30 seconds to several minutes per run.',
      'Steeper math prerequisites (probability distributions, priors, linear algebra, Bayes theorem).',
    ],
    steps: [
      { title: 'Write a 30-line Data Generating Process', detail: 'Simulate seasonality, base sales, Search correlated with seasonality (confounder!), TV with adstock, and Gaussian noise.' },
      { title: 'Break a naive regression on purpose', detail: 'Omit seasonality and watch OLS wildly exaggerate Paid Search ROAS—just like real attribution bias.' },
      { title: 'Add controls & saturation transforms', detail: 'Fit PyMC-Marketing or ridge regression and plot 94% Highest Density Intervals around your known true numbers.' },
      { title: 'Calibrate with a simulated lift test', detail: 'Feed a noisy randomized geo-lift estimate as a Bayesian prior and inspect how posterior uncertainty collapses.' },
    ],
    codeLanguage: 'python',
    codeFilename: 'synthetic_mmm_dgp.py  (works in Google Colab)',
    starterCode: `import numpy as np
import pandas as pd

rng = np.random.default_rng(42)
weeks = np.arange(104)

# Hidden seasonality creates real-world confounding if spend chases demand
seasonality = 20 * np.sin(2 * np.pi * weeks / 52)
tv_spend = rng.uniform(10, 60, size=104)
search_spend = 25 + 0.6 * seasonality + rng.normal(0, 4, size=104)

# TRUE hidden parameters (goal: see if your model recovers these!)
TRUE_LAMBDA_TV, TRUE_K_TV, TRUE_BETA_TV = 0.60, 45.0, 140.0
TRUE_BETA_SEARCH = 1.4

tv_adstock = np.zeros(104)
for t in range(104):
    tv_adstock[t] = tv_spend[t] + (TRUE_LAMBDA_TV * tv_adstock[t - 1] if t else 0)

tv_effect = TRUE_BETA_TV * (tv_adstock ** 1.5) / (tv_adstock ** 1.5 + TRUE_K_TV ** 1.5)
sales = 300 + 2.5 * seasonality + tv_effect + TRUE_BETA_SEARCH * search_spend + rng.normal(0, 12, 104)

df = pd.DataFrame({"week": weeks, "tv": tv_spend, "search": search_spend, "sales": sales})
print(df.head())  # Next: fit OLS with vs without seasonality, then PyMC-Marketing!`,
    scores: {
      skill: { nocode: 10, python: 70, web: 35, pro: 99 },
      goal: { intuition: 80, datasets: 99, portfolio: 92, team: 68 },
      time: { weekend: 62, month: 90, ongoing: 98 },
    },
    matrix: {
      codingRequired: 'High Python + Stats',
      mathPower: '★★★★★ Bayesian MCMC',
      interactivity: '★★☆☆☆ Batch notebook',
      realCsvReady: 'Yes (industry native)',
      portfolioValue: '★★★★★ Senior MktSci',
      freeHost: 'Colab / GitHub repo',
    },
  },
  {
    id: 'duckdb-evidence',
    name: 'SQL Impression Sandbox (DuckDB + Evidence.dev)',
    shortName: 'DuckDB + SQL App',
    tagline: 'Learn measurement by writing real SQL on synthetic user-level touchpoint and holdout logs.',
    stack: ['DuckDB', 'SQL', 'Evidence.dev (or Hex)', 'Parquet', 'Markdown'],
    difficulty: 'Intermediate',
    prototypeTime: '1 weekend',
    hostingCost: 'Free (Evidence Studio / local DuckDB)',
    bestFor: 'Marketing analysts transitioning toward science who think naturally in SQL tables, attribution windows, cohorts, and funnels.',
    firstProject: 'Generate 500k synthetic impression & order rows in Parquet and query 1-day vs 7-day click attribution beside a holdout table.',
    summary:
      'Textbook formulas assume someone already handed you clean summary counts. In real media teams, half the statistical traps happen in SQL: broken join keys, survivorship bias in cohorts, peeking across dates, and leaky attribution windows. DuckDB runs analytics on millions of rows right on your laptop, and Evidence turns SQL + Markdown into crisp interactive reports with dropdowns.',
    strengths: [
      'Bridges statistics with real marketing engineering (log-level impressions, holdout assignment, LTV cohorts).',
      'Instant sub-second queries over million-row local Parquet files with zero warehouse bill.',
      'Evidence.dev creates polished executive-ready interactive data docs from plain SQL.',
    ],
    tradeoffs: [
      'SQL is awkward for iterative calculus, probability densities, or continuous slider curves.',
      'Better paired with a small Python script that generates realistic synthetic event logs.',
    ],
    steps: [
      { title: 'Generate 3 core synthetic tables', detail: 'Create `assignment(user_id, group)`, `impressions(user_id, channel, ts)`, and `orders(user_id, revenue, ts)`.' },
      { title: 'Compare attribution windows in SQL', detail: 'Write CTEs for 1-day click, 7-day click, and 7-day view to measure how arbitrary window choices move ROAS.' },
      { title: 'Compute randomized holdout lift + SE', detail: 'Join `assignment` strictly with LEFT JOIN (never INNER JOIN on impressions!) so you preserve intent-to-treat validity.' },
      { title: 'Build cohort retention curves', detail: 'Group first-time buyers by acquisition channel and track 90-day cumulative payback LTV.' },
    ],
    codeLanguage: 'sql',
    codeFilename: 'incrementality_itt.sql  (DuckDB)',
    starterCode: `-- Intent-to-Treat (ITT) holdout evaluation in DuckDB
WITH user_outcomes AS (
  SELECT
    a.test_group,                           -- 'exposed' or 'holdout'
    a.user_id,
    COALESCE(SUM(o.revenue), 0) AS rev,
    CASE WHEN COUNT(o.order_id) > 0 THEN 1.0 ELSE 0.0 END AS converted
  FROM assignment a
  LEFT JOIN orders o
    ON a.user_id = o.user_id
   AND o.order_ts BETWEEN a.assigned_ts AND a.assigned_ts + INTERVAL 14 DAY
  GROUP BY 1, 2
),
summary AS (
  SELECT
    test_group,
    COUNT(*) AS n,
    AVG(converted) AS cvr,
    AVG(rev) AS rev_per_user,
    VAR_SAMP(rev) / COUNT(*) AS var_mean_rev
  FROM user_outcomes
  GROUP BY 1
)
SELECT
  t.cvr - c.cvr AS abs_cvr_lift,
  (t.rev_per_user - c.rev_per_user) * t.n AS incremental_revenue,
  1.96 * SQRT(t.var_mean_rev + c.var_mean_rev) * t.n AS ci95_margin
FROM summary t
JOIN summary c ON t.test_group = 'exposed' AND c.test_group = 'holdout';`,
    scores: {
      skill: { nocode: 32, python: 78, web: 68, pro: 94 },
      goal: { intuition: 68, datasets: 96, portfolio: 86, team: 91 },
      time: { weekend: 80, month: 91, ongoing: 90 },
    },
    matrix: {
      codingRequired: 'Moderate SQL',
      mathPower: '★★★☆☆ Aggregations',
      interactivity: '★★★☆☆ Filter dropdowns',
      realCsvReady: '★★★★★ Millions of rows',
      portfolioValue: 'High (Mkt Analytics)',
      freeHost: 'Evidence / GH Pages',
    },
  },
];

export function rankBuildOptions(
  skill: SkillLevel,
  goal: LearningGoal,
  time: TimeBudget
): { option: BuildOption; matchPct: number }[] {
  return BUILD_OPTIONS.map((option) => {
    const weighted =
      option.scores.skill[skill] * 0.45 +
      option.scores.goal[goal] * 0.35 +
      option.scores.time[time] * 0.2;
    return { option, matchPct: Math.round(weighted) };
  }).sort((a, b) => b.matchPct - a.matchPct);
}
