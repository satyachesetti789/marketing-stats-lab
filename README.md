# SignalLab — Interactive Marketing Statistics

Plain language first, formulas one click away. SignalLab is a free-to-run learning lab for **marketing, media, and marketing-science statistics**, available as **two frontends over the same four lessons**:

| Frontend | Entry point | Stack | Best for |
| --- | --- | --- | --- |
| **Streamlit app** | `app.py` | Python · Streamlit · NumPy/SciPy · Plotly | Hosted demos (Streamlit Community Cloud / Spaces), data-editor workflows, Python learners |
| **React SPA** | `index.html` → `main.tsx` | TypeScript · React 19 · Vite 7 · Tailwind 4 · Recharts | Single-file static build (`dist/index.html`), keyboard-first interactive sims, JS/TS learners |

Both apps implement four hands-on labs:

1. **Lab 01 · A/B test: real or noise?** — two-proportion z-test, Newcombe score confidence intervals, A/A false-positive runs, and live power / 80%-power MDE / sample-size planning.
2. **Lab 02 · Ad memory & diminishing returns** — equal-budget ($160k) 16-week schedules, geometric adstock, Hill saturation with exact derivative (`df/dx`), inflection point, and next-$5k increments.
3. **Lab 03 · Reach & frequency** — 100-person seeded audience, exact negative-binomial vs. Poisson benchmarks, frequency caps separating placed impressions from unplaced cap waste, and deterministic replay vs. a new audience.
4. **Lab 04 · Incrementality (holdout lift)** — platform-attributed conversions vs. scaled holdout counterfactual, incremental ROAS (iROAS), gross-margin contribution break-even (`1 / margin`), Newcombe intervals, and fixed-lift selection-bias sensitivity.

Everything is computed live from seeded simulations and closed-form statistics — nothing is pre-recorded.

---

## Quickstart

### 1. Streamlit app (Python ≥ 3.11)

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
streamlit run app.py
```

Open <http://localhost:8501>. Deep links use `?lab=ab`, `?lab=mmm`, `?lab=reach`, or `?lab=incrementality`.

### 2. React SPA (Node `^22.22.2 || ^24.15.0 || >=26.0.0`)

```bash
npm ci
npm run dev
```

Open <http://localhost:5173>. Routes are hash-based (`#/ab`, `#/mmm`, `#/reach`, `#/incrementality`, `#roadmap`, `#/build`), so the built file works from any static host or sub-path.

---

## Tests & checks

### Python

```bash
python -m pip install -r requirements-dev.txt   # layers pytest>=8,<9 on requirements.txt
python -m pytest                                # bare `pytest` also works (pythonpath = .)
```

`pytest.ini` promotes warnings to errors (`filterwarnings = error`). The suite uses `streamlit.testing.v1.AppTest` to exercise defaults, resets, seeded redraws, preset switches, custom spend edits, edge margins (including 100%), collapsed/expanded hoods, and absence of raw HTML when `allow_html` is off. It also:

- checks statistical identities (normal tails/inverse, Wilson/Newcombe intervals, 144-combination `ab_design` power ≥ 0.80, exact NB reach/mean, Hill derivative vs. central differences, holdout economics);
- compiles and executes both `codeLanguage: 'python'` starter snippets in `data/buildOptions.ts`;
- verifies packaging bounds, `.streamlit/config.toml`, and `.gitignore` rules.

### React / TypeScript

```bash
npm run typecheck   # tsc --noEmit (strict)
npm test            # Vitest (stats/sim units + Testing Library component tests)
npm run build       # typecheck + Vite single-file build → dist/index.html
npm run check       # all three in sequence
```

### Verified version matrix

| Layer | Lower bounds | Latest tested |
| --- | --- | --- |
| Python runtime | Python 3.11 · Streamlit 1.50 · NumPy 2.0 · pandas 2.2 · SciPy 1.14 · Plotly 6.3 · pytest 8 | Python 3.11 · Streamlit 1.68 · NumPy 2.4 · pandas 3.1 · SciPy 1.17 · Plotly 7.2 |
| Web toolchain | Node 22.22 · TypeScript 5.9 · Vite 7 · Vitest 5 · React 19 · Tailwind 4 | Node 22.22 / 24 (CI) |

CI (`.github/workflows/ci.yml`) runs the Python suite against both latest and lower-bound dependencies and runs `npm ci && npm run check` on Node 22 and 24.

---

## Repository map

```text
app.py                         Streamlit four-lab app
signallab/
  stats.py                     NumPy/SciPy statistics & seeded simulation layer
  ui.py                        Warm-paper theme, CSS, Plotly helpers, mission/hood/KPI kit
.streamlit/config.toml         Streamlit theme + headless/telemetry-safe defaults
requirements.txt               Bounded runtime dependencies (>= lower, < next major)
requirements-dev.txt           -r requirements.txt + pytest
tests/                         pytest + Vitest suites (test_*.py, *.test.ts(x))
main.tsx / App.tsx / index.css React shell, routing, global tokens
components/
  kit.tsx                      Shared UI primitives (Btn, Tile, Slider, UnderTheHood, …)
  HeroDemo.tsx                 Pure-stepped live home demo (reduced-motion aware)
  labs/                        AbTestLab, AdMemoryLab, ReachLab, IncrementalityLab
  StudyRoadmapView.tsx         15-topic syllabus with whitelisted local progress
  BuildOptionsView.tsx         Implementation chooser + runnable starter snippets
data/                          Roadmap topics, build matrix, starter code
utils/                         Seeded RNG, normal/Wilson/Newcombe/Hill/NB math, pure sim steps
```

`signallab/` is imported by `app.py`, so the **whole repository** (not only `app.py`) is needed to run the Streamlit app.

---

## Deploy free online

### Streamlit Community Cloud (Streamlit app)

1. Push the full repository (`app.py`, `signallab/`, `requirements.txt`, `.streamlit/config.toml`) to GitHub.
2. On [share.streamlit.io](https://share.streamlit.io), choose **New app** → select the repo and branch → set **Main file path** to `app.py` → **Deploy**.
3. Keep Python at the default (3.11+). No secrets are required; never commit `.streamlit/secrets.toml`.
4. **Redeploy after pulling this branch:** in the app’s **⋮ → Reboot app** (or **Manage app → Reboot**), clear the cache if an older deploy cached `signallab.*` modules. `requirements.txt` now installs Streamlit `>=1.50,<2.0`; both 1.50 and 1.68 are supported by the DOM/CSS selectors and tests.

Other options: **Hugging Face Spaces** (Streamlit SDK, same repo) or **Render** (`streamlit run app.py --server.port $PORT --server.address 0.0.0.0`).

### Static hosting (React SPA)

```bash
npm ci
npm run build
```

`vite-plugin-singlefile` emits one self-contained `dist/index.html` (JS + CSS inlined; Google Fonts load from the network with system-font fallbacks). Upload that file to GitHub Pages, Cloudflare Pages, Netlify, S3, or any static server — no backend or environment variables required.

---

## Customise & extend

- Change presets or copy in `app.py` / `components/labs/*` and `signallab/stats.py` / `utils/*`; keep paired Python and TypeScript formulas aligned.
- Add CSV uploads (`st.file_uploader` or a file input) to analyse real campaign exports.
- Both math layers are dependency-light and deterministic under explicit seeds — straightforward to extend with Bayesian tests, geo-lift designs, or richer MMM priors.
