import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st
from scipy import stats

# -----------------------------
# Page config & styling
# -----------------------------
st.set_page_config(
    page_title="SignalLab — Marketing Statistics",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    """
<style>
    .block-container { padding-top: 2rem; padding-bottom: 2rem; }
    h1, h2, h3 { letter-spacing: -0.01em; }
    .small-note { color: #5b6470; font-size: 0.92rem; }
    .insight {
        background: #f7f3ec;
        border-left: 4px solid #1f2328;
        padding: 0.9rem 1rem;
        border-radius: 0.25rem;
        margin: 0.5rem 0 0.5rem 0;
    }
    .insight.good { background: #eef8f6; border-left-color: #129b8a; }
    .insight.warn { background: #fdf0ed; border-left-color: #e8563f; }
</style>
""",
    unsafe_allow_html=True,
)


# -----------------------------
# Helpers
# -----------------------------
def money(x: float) -> str:
    if abs(x) >= 1_000_000:
        return f"${x/1_000_000:,.2f}M"
    if abs(x) >= 1_000:
        return f"${x/1_000:,.1f}k"
    return f"${x:,.0f}"


def pct(x: float, digits: int = 1) -> str:
    return f"{x * 100:.{digits}f}%"


def ab_test(n: int, conv_a: int, conv_b: int, alpha: float = 0.05):
    p_a = conv_a / n
    p_b = conv_b / n
    p_pool = (conv_a + conv_b) / (2 * n)
    se_pool = np.sqrt(p_pool * (1 - p_pool) * (2 / n))
    se_unpooled = np.sqrt(p_a * (1 - p_a) / n + p_b * (1 - p_b) / n)
    z = (p_b - p_a) / se_pool if se_pool > 0 else 0.0
    p_value = 2 * (1 - stats.norm.cdf(abs(z)))
    z_crit = stats.norm.ppf(1 - alpha / 2)
    ci_low = (p_b - p_a) - z_crit * se_unpooled
    ci_high = (p_b - p_a) + z_crit * se_unpooled

    # Power against the observed effect (two-sided)
    effect = abs(p_b - p_a)
    if effect == 0:
        power = alpha
    else:
        se_alt = max(se_unpooled, 1e-9)
        power = (1 - stats.norm.cdf((z_crit * se_pool - effect) / se_alt)) + stats.norm.cdf(
            (-z_crit * se_pool - effect) / se_alt
        )
        power = float(np.clip(power, 0, 1))

    # MDE at 80% power (relative to baseline)
    z_beta = stats.norm.ppf(0.8)
    mde_abs = (z_crit + z_beta) * np.sqrt(2 * p_a * (1 - p_a) / n)
    mde_rel = mde_abs / p_a if p_a > 0 else np.nan

    # Required n for 80% power at observed effect (per version)
    if effect < 1e-6:
        n_required = np.inf
    else:
        n_required = (
            z_crit * np.sqrt(2 * p_pool * (1 - p_pool))
            + z_beta * np.sqrt(p_a * (1 - p_a) + p_b * (1 - p_b))
        ) ** 2 / (effect ** 2)

    return {
        "p_a": p_a,
        "p_b": p_b,
        "lift_abs": p_b - p_a,
        "lift_rel": (p_b - p_a) / p_a if p_a > 0 else np.nan,
        "z": z,
        "p_value": p_value,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "power": power,
        "mde_rel": mde_rel,
        "n_required": n_required,
        "z_crit": z_crit,
    }


# -----------------------------
# Sidebar
# -----------------------------
st.sidebar.markdown("## SignalLab")
st.sidebar.caption("Interactive statistics for marketing & media")
lab = st.sidebar.radio(
    "Choose a lab",
    [
        "1. A/B test: real or noise?",
        "2. Ad memory & diminishing returns",
        "3. Reach & frequency",
        "4. Incrementality (holdout lift)",
    ],
)
st.sidebar.divider()
st.sidebar.markdown("**How to use this**")
st.sidebar.markdown(
    "- Move the sliders and watch the charts update.\n"
    "- Read the plain-language takeaway.\n"
    "- Open *Under the hood* for the formula."
)
st.sidebar.divider()
st.sidebar.markdown("**Deploy this free**")
st.sidebar.markdown(
    "1. Push this folder to a GitHub repo\n"
    "2. Go to [share.streamlit.io](https://share.streamlit.io)\n"
    "3. Pick the repo and `app.py` → Deploy"
)
st.sidebar.caption("Built with Streamlit + SciPy + Plotly. No backend needed.")

# -----------------------------
# Header
# -----------------------------
st.title("Marketing statistics, by simulation")
st.markdown(
    "Four interactive labs for the ideas every marketing, media, and marketing-science analyst "
    "actually uses. Plain language first — formulas one click away."
)

# =========================================================
# LAB 1 — A/B TEST
# =========================================================
if lab.startswith("1"):
    st.header("1. Is the difference real, or just noise?")
    st.write(
        "You are testing a new landing page. Version A is the control, Version B is the challenger. "
        "Visitors are split evenly and either convert or not. The question: is B genuinely better, "
        "or did it just get a lucky batch of visitors?"
    )

    preset = st.selectbox(
        "Scenario preset",
        [
            "Typical website test",
            "Small lift, underpowered",
            "Big sample, well powered",
            "No real difference (A/A)",
        ],
        index=0,
    )
    presets = {
        "Typical website test": (4.0, 15, 3500),
        "Small lift, underpowered": (3.0, 8, 800),
        "Big sample, well powered": (5.0, 12, 12000),
        "No real difference (A/A)": (4.5, 0, 3000),
    }
    base_rate_default, lift_default, n_default = presets[preset]

    c1, c2, c3 = st.columns(3)
    with c1:
        base_rate = st.slider("Control conversion rate (A)", 0.5, 20.0, float(base_rate_default), 0.1, format="%.1f%%") / 100
        lift_pct = st.slider("True lift of B (relative)", -30, 60, int(lift_default), 1, format="%d%%") / 100
    with c2:
        n = st.slider("Visitors per version", 100, 50000, int(n_default), 100)
        alpha = st.select_slider("Significance threshold (α)", options=[0.10, 0.05, 0.01], value=0.05)
    with c3:
        mode = st.radio("Data to analyse", ["Expected (no randomness)", "Simulate one experiment"], horizontal=False)
        seed = st.number_input("Random seed (for simulation)", min_value=0, value=42, step=1)

    true_b = np.clip(base_rate * (1 + lift_pct), 0.001, 0.99)
    rng = np.random.default_rng(int(seed))
    if mode == "Simulate one experiment":
        conv_a = int(rng.binomial(n, base_rate))
        conv_b = int(rng.binomial(n, true_b))
    else:
        conv_a = int(round(n * base_rate))
        conv_b = int(round(n * true_b))

    r = ab_test(n, conv_a, conv_b, alpha=alpha)

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Version A rate", pct(r["p_a"], 2), f"{conv_a:,} / {n:,}")
    m2.metric("Version B rate", pct(r["p_b"], 2), f"{conv_b:,} / {n:,}")
    m3.metric("Observed lift", f"{r['lift_rel']*100:+.1f}%", f"{r['lift_abs']*100:+.2f} pp")
    sig_label = "Significant" if r["p_value"] < alpha else "Not significant"
    m4.metric("p-value", f"{r['p_value']:.4f}", sig_label)

    # Plain-language takeaway
    if r["p_value"] < alpha and r["lift_abs"] > 0:
        tone = "good"
        msg = (
            f"**Version B looks genuinely better.** The observed lift is {r['lift_rel']*100:+.1f}% "
            f"({r['lift_abs']*100:+.2f} percentage points). If A and B were truly identical, a gap this large "
            f"would appear by chance in only about {r['p_value']*100:.1f}% of experiments — below your {alpha*100:.0f}% threshold."
        )
    elif r["p_value"] < alpha and r["lift_abs"] <= 0:
        tone = "warn"
        msg = (
            f"**Version B looks genuinely worse** in this sample ({r['lift_rel']*100:+.1f}%). "
            f"The chance of seeing a drop this large by luck alone is about {r['p_value']*100:.1f}%."
        )
    else:
        tone = "warn" if abs(lift_pct) > 0.001 else "good"
        msg = (
            f"**Not enough evidence to call a winner.** The observed gap is {r['lift_rel']*100:+.1f}%, "
            f"but a gap this size would show up by chance in about {r['p_value']*100:.1f}% of experiments "
            f"even if there were no real difference. "
        )
        if abs(lift_pct) > 0.001:
            msg += (
                f"There *is* a real {lift_pct*100:+.0f}% lift in this scenario — but this test has only "
                f"{r['power']*100:.0f}% power to detect it. You'd need roughly **{int(np.ceil(r['n_required'])):,} visitors per version** "
                f"for 80% power."
            )
        else:
            msg += "Since the true lift is 0%, this is the correct conclusion."
    st.markdown(f'<div class="insight {tone}">{msg}</div>', unsafe_allow_html=True)

    # Chart: null distribution vs observed difference
    se_pool = np.sqrt(((conv_a + conv_b) / (2 * n)) * (1 - (conv_a + conv_b) / (2 * n)) * (2 / n))
    se_unpooled = np.sqrt(r["p_a"] * (1 - r["p_a"]) / n + r["p_b"] * (1 - r["p_b"]) / n)
    se_pool = max(se_pool, 1e-6)
    x_min = min(-4 * se_pool, r["lift_abs"] - 4 * se_unpooled)
    x_max = max(4 * se_pool, r["lift_abs"] + 4 * se_unpooled)
    xs = np.linspace(x_min, x_max, 500)
    null_y = stats.norm.pdf(xs, loc=0, scale=se_pool)
    obs_y = stats.norm.pdf(xs, loc=r["lift_abs"], scale=max(se_unpooled, 1e-6))

    fig = go.Figure()
    fig.add_trace(go.Scatter(x=xs * 100, y=null_y, mode="lines", name="Null: no real difference",
                             line=dict(color="#5b6470", width=2)))
    fig.add_trace(go.Scatter(x=xs * 100, y=obs_y, mode="lines", name="Observed difference (sampling uncertainty)",
                             line=dict(color="#2e86de", width=2, dash="dash")))
    # critical regions
    crit = r["z_crit"] * se_pool
    mask_left = xs <= -crit
    mask_right = xs >= crit
    fig.add_trace(go.Scatter(x=xs[mask_left] * 100, y=null_y[mask_left], fill="tozeroy",
                             name="Rejection region (α)", line=dict(color="#e8563f"), fillcolor="rgba(232,86,63,0.25)"))
    fig.add_trace(go.Scatter(x=xs[mask_right] * 100, y=null_y[mask_right], fill="tozeroy",
                             showlegend=False, line=dict(color="#e8563f"), fillcolor="rgba(232,86,63,0.25)"))
    # observed line
    fig.add_vline(x=r["lift_abs"] * 100, line=dict(color="#129b8a", width=3),
                  annotation_text=f"Observed: {r['lift_abs']*100:+.2f} pp", annotation_position="top right")
    fig.add_vline(x=0, line=dict(color="#999", width=1, dash="dot"))
    fig.update_layout(
        height=380,
        margin=dict(l=20, r=20, t=30, b=20),
        xaxis_title="Difference in conversion rate (percentage points, B − A)",
        yaxis_title="Probability density",
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0),
        plot_bgcolor="white",
    )
    fig.update_xaxes(zeroline=False, gridcolor="#eee")
    fig.update_yaxes(gridcolor="#eee")
    st.plotly_chart(fig, use_container_width=True)

    d1, d2, d3 = st.columns(3)
    d1.metric("Statistical power", pct(r["power"], 0), "Chance of detecting the true lift")
    d2.metric("Minimum detectable effect (80% power)", pct(r["mde_rel"], 1) if not np.isnan(r["mde_rel"]) else "—", "At this sample size")
    d3.metric("Sample needed for 80% power", f"{int(np.ceil(r['n_required'])):,}" if np.isfinite(r["n_required"]) else "—", "Visitors per version")

    with st.expander("Simulate many experiments (see how often you get fooled)"):
        st.write(
            "Run the same experiment many times. When there is no real lift (A/A), you should see "
            f"about {alpha*100:.0f}% false 'winners'. When there is a real lift, the share of detected winners is the power."
        )
        runs = st.slider("Number of simulated experiments", 50, 1000, 200, 50)
        if st.button("Run simulation", type="primary"):
            rng2 = np.random.default_rng(int(seed) + 7)
            a_sims = rng2.binomial(n, base_rate, size=runs)
            b_sims = rng2.binomial(n, true_b, size=runs)
            p_pool = (a_sims + b_sims) / (2 * n)
            se = np.sqrt(p_pool * (1 - p_pool) * (2 / n))
            z = np.where(se > 0, (b_sims / n - a_sims / n) / se, 0.0)
            pvals = 2 * (1 - stats.norm.cdf(np.abs(z)))
            winners_b = int(np.sum((pvals < alpha) & (b_sims > a_sims)))
            winners_a = int(np.sum((pvals < alpha) & (a_sims > b_sims)))
            inconclusive = runs - winners_b - winners_a

            s1, s2, s3 = st.columns(3)
            s1.metric("B called winner", f"{winners_b} / {runs}", pct(winners_b / runs, 1))
            s2.metric("A called winner (false direction)", f"{winners_a} / {runs}", pct(winners_a / runs, 1))
            s3.metric("Inconclusive", f"{inconclusive} / {runs}", pct(inconclusive / runs, 1))

            sim_df = pd.DataFrame({
                "lift_pp": (b_sims / n - a_sims / n) * 100,
                "p_value": pvals,
                "result": np.where((pvals < alpha) & (b_sims > a_sims), "B wins",
                          np.where((pvals < alpha) & (a_sims > b_sims), "A wins", "Inconclusive")),
            })
            fig2 = go.Figure()
            for name, color in [("Inconclusive", "#cfc7b8"), ("B wins", "#129b8a"), ("A wins", "#e8563f")]:
                sub = sim_df[sim_df["result"] == name]
                fig2.add_trace(go.Histogram(x=sub["lift_pp"], name=name, marker_color=color, opacity=0.85, nbinsx=40))
            fig2.add_vline(x=0, line=dict(color="#333", width=1, dash="dot"))
            fig2.add_vline(x=lift_pct * base_rate * 100, line=dict(color="#2e86de", width=2),
                           annotation_text="True lift", annotation_position="top")
            fig2.update_layout(barmode="stack", height=320, margin=dict(l=20, r=20, t=20, b=20),
                               xaxis_title="Observed lift (percentage points)", yaxis_title="Number of experiments",
                               plot_bgcolor="white", legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0))
            fig2.update_xaxes(gridcolor="#eee")
            fig2.update_yaxes(gridcolor="#eee")
            st.plotly_chart(fig2, use_container_width=True)

    with st.expander("Under the hood: the formula"):
        st.markdown(
            r"""
**Two-proportion z-test**

- Pooled standard error: $SE = \sqrt{\bar p (1-\bar p)\left(\frac{1}{n_A} + \frac{1}{n_B}\right)}$
- Test statistic: $z = (\hat p_B - \hat p_A) / SE$
- p-value (two-sided): $p = 2 \cdot (1 - \Phi(|z|))$

The *p-value* is the probability of seeing a difference at least this large if A and B were truly identical.
Power is the probability the test detects a real effect of a given size. Bigger samples shrink the standard error, which is why small tests miss real lifts.
"""
        )

# =========================================================
# LAB 2 — ADSTOCK & DIMINISHING RETURNS
# =========================================================
elif lab.startswith("2"):
    st.header("2. Ad memory and diminishing returns")
    st.write(
        "A media budget works in two steps. First, **ad memory** (adstock): last week's spend still "
        "influences people this week. Second, **saturation**: the first dollars do the most work; "
        "each extra dollar adds less. This lab lets you plan 16 weeks of spend and see both effects."
    )

    plan_name = st.selectbox("Spend pattern", ["Always-on", "Burst then pause", "Pulsing", "Custom (edit below)"], index=0)
    weeks = 16
    plans = {
        "Always-on": np.array([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], dtype=float),
        "Burst then pause": np.array([6, 6, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], dtype=float),
        "Pulsing": np.array([3, 3, 3, 0, 0, 3, 3, 3, 0, 0, 3, 3, 3, 0, 0, 0], dtype=float),
        "Custom (edit below)": np.array([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], dtype=float),
    }
    base_spend = plans[plan_name].copy()

    st.caption("Spend per week (units of $5k). You can edit these values directly.")
    spend_df = pd.DataFrame({"Week": [f"W{i+1}" for i in range(weeks)], "Spend ($5k units)": base_spend})
    edited = st.data_editor(
        spend_df,
        hide_index=True,
        use_container_width=True,
        column_config={
            "Week": st.column_config.TextColumn(disabled=True),
            "Spend ($5k units)": st.column_config.NumberColumn(min_value=0.0, max_value=12.0, step=1.0, format="%.0f"),
        },
        disabled=["Week"],
        key=f"spend_editor_{plan_name}",
    )
    spend = edited["Spend ($5k units)"].to_numpy(dtype=float)

    c1, c2, c3 = st.columns(3)
    with c1:
        retention = st.slider("Memory retention per week (λ)", 0, 90, 50, 5, format="%d%%") / 100
    with c2:
        half_sat = st.slider("Saturation point K (units)", 1.0, 10.0, 3.0, 0.5)
    with c3:
        slope = st.slider("Curve steepness S", 0.8, 3.0, 1.6, 0.1)

    # Adstock
    adstock = np.zeros(weeks)
    for t in range(weeks):
        adstock[t] = spend[t] + (retention * adstock[t - 1] if t > 0 else 0)

    # Hill response (index 0-100)
    def hill(x, k, s, vmax=100.0):
        x = np.asarray(x, dtype=float)
        return vmax * (x**s) / (x**s + k**s + 1e-12)

    response = hill(adstock, half_sat, slope)
    total_spend = float(spend.sum() * 5)  # $k
    total_effect = float(response.sum())
    last_active = int(np.where(spend > 0)[0][-1]) if np.any(spend > 0) else 0
    carry_share = 1 - (spend[last_active] / adstock[last_active]) if adstock[last_active] > 0 else 0.0
    marginal_next = float(hill(adstock[last_active] + 1, half_sat, slope) - hill(adstock[last_active], half_sat, slope))
    half_life = (np.log(0.5) / np.log(retention)) if retention > 0.02 else 0.0

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Total spend", f"${total_spend:,.0f}k")
    m2.metric("Total effect (index)", f"{total_effect:,.0f}")
    m3.metric("Memory half-life", f"{half_life:.1f} weeks" if half_life > 0 else "0 weeks")
    m4.metric("Next $5k adds", f"{marginal_next:.1f} effect", f"in week {last_active+1}")

    # Chart 1: spend, adstock, response over time
    fig = go.Figure()
    fig.add_trace(go.Bar(x=list(range(1, weeks + 1)), y=spend, name="Weekly spend ($5k units)",
                         marker_color="#2e86de", opacity=0.75))
    fig.add_trace(go.Scatter(x=list(range(1, weeks + 1)), y=adstock, name="Audience memory (adstock)",
                             mode="lines+markers", line=dict(color="#e8563f", width=3)))
    fig.add_trace(go.Scatter(x=list(range(1, weeks + 1)), y=response, name="Sales effect (index)",
                             mode="lines", line=dict(color="#129b8a", width=2, dash="dash"),
                             fill="tozeroy", fillcolor="rgba(18,155,138,0.10)"))
    fig.update_layout(height=380, margin=dict(l=20, r=20, t=20, b=20),
                      xaxis_title="Week", yaxis_title="Units / effect index",
                      legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0),
                      plot_bgcolor="white", barmode="overlay")
    fig.update_xaxes(gridcolor="#eee", dtick=1)
    fig.update_yaxes(gridcolor="#eee")
    st.plotly_chart(fig, use_container_width=True)

    # Insight
    if total_spend == 0:
        msg = "Add some weekly spend to see how memory and saturation behave."
        tone = "warn"
    elif retention >= 0.7:
        msg = (
            f"With a {half_life:.1f}-week memory half-life, effects stack up: spend from earlier weeks still contributes "
            f"{carry_share*100:.0f}% of the active memory in week {last_active+1}. In this setting, steady or pulsed schedules "
            f"often beat a single burst because they keep the audience in the productive part of the curve."
        )
        tone = "good"
    elif retention <= 0.3:
        msg = (
            f"Memory fades quickly here (half-life {half_life:.1f} weeks), so carryover is limited. "
            f"Concentrated bursts can work because there is little benefit to spacing spend out — but saturation still punishes overspending in a single week."
        )
        tone = "good"
    else:
        msg = (
            f"In week {last_active+1}, about {carry_share*100:.0f}% of the active memory comes from earlier weeks' spend. "
            f"The next $5k in that week adds {marginal_next:.1f} points of effect. Compare this with the first $5k on a fresh week to see saturation."
        )
        tone = "good"
    st.markdown(f'<div class="insight {tone}">{msg}</div>', unsafe_allow_html=True)

    # Chart 2: saturation curve
    st.subheader("Diminishing returns (saturation curve)")
    col_a, col_b = st.columns([1, 2])
    with col_a:
        probe = st.slider("Spend level to inspect ($5k units)", 0.0, 10.0, float(min(4.0, 10.0)), 0.5)
        y_probe = float(hill(probe, half_sat, slope))
        y_next = float(hill(probe + 1, half_sat, slope))
        avg = y_probe / probe if probe > 0 else 0.0
        marg = y_next - y_probe
        st.metric("Total effect at this level", f"{y_probe:.1f}")
        st.metric("Average return per $5k", f"{avg:.1f}")
        st.metric("Marginal return of next $5k", f"{marg:.1f}")
        st.caption("Budgets should be allocated by **marginal** return, not average return.")

    with col_b:
        xs = np.linspace(0, 10, 200)
        ys = hill(xs, half_sat, slope)
        fig2 = go.Figure()
        fig2.add_trace(go.Scatter(x=xs * 5, y=ys, mode="lines", name="Response curve",
                                  line=dict(color="#129b8a", width=3)))
        # average ray
        if probe > 0:
            fig2.add_trace(go.Scatter(x=[0, probe * 5], y=[0, y_probe], mode="lines",
                                      name="Average return (ray)", line=dict(color="#5b6470", width=2, dash="dot")))
        # tangent-ish (marginal)
        dx = 1.0
        fig2.add_trace(go.Scatter(x=[max(0, probe - dx) * 5, min(10, probe + dx) * 5],
                                  y=[y_probe - marg * dx, y_probe + marg * dx],
                                  mode="lines", name="Marginal return (slope)",
                                  line=dict(color="#b87f08", width=3)))
        fig2.add_trace(go.Scatter(x=[probe * 5], y=[y_probe], mode="markers",
                                  name="Current point", marker=dict(color="#1f2328", size=10, line=dict(color="white", width=2))))
        fig2.update_layout(height=340, margin=dict(l=20, r=20, t=10, b=20),
                           xaxis_title="Weekly spend ($k)", yaxis_title="Effect index",
                           legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0),
                           plot_bgcolor="white")
        fig2.update_xaxes(gridcolor="#eee")
        fig2.update_yaxes(gridcolor="#eee", range=[0, 105])
        st.plotly_chart(fig2, use_container_width=True)

    # Compare the three presets at current settings
    st.subheader("Same total budget, different schedules")
    compare = {}
    for name, s in plans.items():
        if name == "Custom (edit below)":
            continue
        ad = np.zeros(weeks)
        for t in range(weeks):
            ad[t] = s[t] + (retention * ad[t - 1] if t > 0 else 0)
        compare[name] = float(hill(ad, half_sat, slope).sum())
    compare_df = pd.DataFrame({"Plan": list(compare.keys()), "Total effect": list(compare.values())})
    compare_df = compare_df.sort_values("Total effect", ascending=True)
    fig3 = go.Figure(go.Bar(x=compare_df["Total effect"], y=compare_df["Plan"], orientation="h",
                            marker_color=["#129b8a" if v == compare_df["Total effect"].max() else "#cfc7b8" for v in compare_df["Total effect"]]))
    fig3.update_layout(height=220, margin=dict(l=20, r=20, t=10, b=20), xaxis_title="Total effect (index)", yaxis_title="",
                       plot_bgcolor="white")
    fig3.update_xaxes(gridcolor="#eee")
    st.plotly_chart(fig3, use_container_width=True)
    st.caption("All three plans spend the same total. The winner depends on your memory and saturation settings — there is no universal answer.")

    with st.expander("Under the hood: the formula"):
        st.markdown(
            r"""
**Geometric adstock (memory / carryover)**

$$A_t = x_t + \lambda \cdot A_{t-1}, \quad \lambda \in [0,1)$$

Half-life = $\ln(0.5) / \ln(\lambda)$ weeks.

**Hill saturation (diminishing returns)**

$$f(x) = V_{max} \cdot \frac{x^S}{x^S + K^S}$$

- $K$ is the spend level that delivers half the maximum effect.
- $S$ controls the curve shape (higher = more S-shaped).
- **Marginal return** is $df/dx$ — the value of the next dollar. This is what should guide budget allocation across channels.
"""
        )

# =========================================================
# LAB 3 — REACH & FREQUENCY
# =========================================================
elif lab.startswith("3"):
    st.header("3. Who actually sees your ad?")
    st.write(
        "You buy impressions for an audience. Even if you buy 100 impressions for 100 people, "
        "not everyone sees the ad once — heavy users see it many times while others are never reached. "
        "This is the reach/frequency trade-off."
    )

    c1, c2, c3 = st.columns(3)
    with c1:
        impressions = st.slider("Impressions to serve", 20, 400, 100, 10)
    with c2:
        heavy = st.slider("Heavy-user concentration", 0, 100, 30, 5,
                          help="0 = everyone equally likely. 100 = a few heavy users catch most impressions.")
    with c3:
        cap_on = st.toggle("Apply frequency cap", value=False)
        cap_n = st.slider("Cap (max impressions per person)", 2, 10, 4, 1, disabled=not cap_on)

    audience = 100
    # Map heavy (0..100) to negative binomial dispersion r (large r -> Poisson/even, small r -> concentrated)
    r_disp = float(np.exp(np.log(50) + (heavy / 100) * (np.log(0.12) - np.log(50))))
    mean = impressions / audience

    # Exposure probabilities
    max_k = 30
    ks = np.arange(0, max_k + 1)
    if r_disp >= 40:
        probs = stats.poisson.pmf(ks, mu=mean)
    else:
        # Negative binomial parameterisation: mean=mu, var=mu + mu^2/r
        p_nb = r_disp / (r_disp + mean)
        probs = stats.nbinom.pmf(ks, n=r_disp, p=p_nb)
    probs = probs / probs.sum()

    # Simulate actual allocation across 100 people for the waffle chart
    rng = np.random.default_rng(123)
    # Build weights from the same dispersion logic
    if r_disp >= 40:
        weights = np.ones(audience)
    else:
        weights = rng.gamma(shape=r_disp, scale=1.0, size=audience)
    weights = weights / weights.sum()

    seen = np.zeros(audience, dtype=int)
    wasted = 0
    for _ in range(impressions):
        idx = int(rng.choice(audience, p=weights))
        if cap_on:
            tries = 0
            while seen[idx] >= cap_n and tries < 8:
                idx = int(rng.integers(0, audience))
                tries += 1
            if seen[idx] >= cap_n:
                wasted += 1
                continue
            if tries > 0 and rng.random() < 0.25:
                wasted += 1
                continue
        seen[idx] += 1

    reach = int(np.sum(seen > 0))
    delivered = int(seen.sum())
    avg_freq = delivered / reach if reach > 0 else 0.0
    over = int(np.sum(seen > cap_n)) if not cap_on else 0
    # For reporting "over cap" even when cap is off, use cap_n as reference threshold
    over_ref = int(np.sum(seen > cap_n))

    m1, m2, m3, m4, m5 = st.columns(5)
    m1.metric("Reach", f"{reach}%", f"{reach} of 100 people")
    m2.metric("Avg frequency", f"{avg_freq:.2f}", "Per reached person")
    m3.metric("Not reached", f"{audience - reach}", "People")
    m4.metric(f"Saw ad > {cap_n}×", f"{over_ref}", "Over-exposed")
    m5.metric("Wasted (cap)", f"{wasted}", "Unplaceable impressions")

    # Waffle chart (10x10)
    st.subheader("Audience map (100 people)")
    xs_grid = np.tile(np.arange(10), 10)
    ys_grid = np.repeat(np.arange(9, -1, -1), 10)
    colors = []
    labels = []
    for v in seen:
        if v == 0:
            colors.append("#d9d2c5")
            labels.append("Not reached")
        elif v > cap_n:
            colors.append("#e8563f")
            labels.append(f">{cap_n}× (over-exposed)")
        else:
            colors.append("#2e86de")
            labels.append(f"1–{cap_n}×")

    fig = go.Figure()
    for label, color in [("Not reached", "#d9d2c5"), (f"1–{cap_n}×", "#2e86de"), (f">{cap_n}× (over-exposed)", "#e8563f")]:
        mask = [l == label for l in labels]
        fig.add_trace(go.Scatter(
            x=xs_grid[mask], y=ys_grid[mask], mode="markers+text",
            marker=dict(size=28, color=color, line=dict(color="white", width=1.5), symbol="circle"),
            text=[str(seen[i]) if seen[i] > 0 else "" for i in range(audience) if labels[i] == label],
            textfont=dict(color="white", size=9),
            name=label,
            hovertemplate="Person %{pointNumber}<br>Exposures: %{text}<extra></extra>",
        ))
    fig.update_layout(height=420, margin=dict(l=10, r=10, t=10, b=10),
                      plot_bgcolor="white", xaxis=dict(visible=False), yaxis=dict(visible=False),
                      legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0))
    st.plotly_chart(fig, use_container_width=True)

    # Distribution chart
    col_a, col_b = st.columns(2)
    with col_a:
        st.subheader("Exposure distribution")
        max_show = 12
        buckets = list(range(0, max_show)) + [max_show]
        counts = []
        for b in range(0, max_show):
            counts.append(int(np.sum(seen == b)))
        counts.append(int(np.sum(seen >= max_show)))
        labels_x = [str(i) for i in range(0, max_show)] + [f"{max_show}+"]
        bar_colors = ["#d9d2c5" if i == 0 else ("#e8563f" if (i > cap_n) else "#2e86de") for i in range(0, max_show + 1)]
        fig2 = go.Figure(go.Bar(x=labels_x, y=counts, marker_color=bar_colors))
        fig2.update_layout(height=320, margin=dict(l=20, r=20, t=10, b=20),
                           xaxis_title="Times a person saw the ad", yaxis_title="Number of people",
                           plot_bgcolor="white")
        fig2.update_xaxes(gridcolor="#eee")
        fig2.update_yaxes(gridcolor="#eee")
        st.plotly_chart(fig2, use_container_width=True)

    with col_b:
        st.subheader("Reach curve (serve more impressions)")
        imp_range = np.arange(0, 401, 10)
        # Theoretical reach from negative binomial: reach = 1 - P(X=0)
        if r_disp >= 40:
            p0 = np.exp(-imp_range / audience)
        else:
            p0 = (r_disp / (r_disp + imp_range / audience)) ** r_disp
        reach_curve = (1 - p0) * 100
        ideal = (1 - np.exp(-imp_range / audience)) * 100
        fig3 = go.Figure()
        fig3.add_trace(go.Scatter(x=imp_range, y=ideal, mode="lines", name="Perfectly even (Poisson)",
                                  line=dict(color="#9ca3af", width=2, dash="dot")))
        fig3.add_trace(go.Scatter(x=imp_range, y=reach_curve, mode="lines", name="With your concentration setting",
                                  line=dict(color="#2e86de", width=3)))
        fig3.add_trace(go.Scatter(x=[impressions], y=[reach],
                                  mode="markers", name="Your result (simulated)", marker=dict(color="#1f2328", size=10)))
        fig3.update_layout(height=320, margin=dict(l=20, r=20, t=10, b=20),
                           xaxis_title="Impressions served", yaxis_title="Reach (%)",
                           legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0),
                           plot_bgcolor="white")
        fig3.update_xaxes(gridcolor="#eee", range=[0, 400])
        fig3.update_yaxes(gridcolor="#eee", range=[0, 100])
        st.plotly_chart(fig3, use_container_width=True)

    # Insight
    if over_ref >= 5 and not cap_on:
        tone = "warn"
        msg = (
            f"**{over_ref} people have seen the ad more than {cap_n} times** while {100 - reach} people never saw it. "
            f"That is wasted frequency (and a wear-out risk). Try turning on the frequency cap to spread impressions to new people."
        )
    elif cap_on and wasted > 0:
        tone = "good"
        msg = (
            f"**The cap spread impressions more widely.** Reach is {reach}%, but {wasted} impressions could not be placed "
            f"because the audience was saturated under the cap — the real-world equivalent of lost auction efficiency. "
            f"Caps improve reach but usually raise effective CPM."
        )
    else:
        tone = "good"
        msg = (
            f"**Reach is {reach}% with an average frequency of {avg_freq:.2f}.** "
            f"The gap between the dashed (perfectly even) line and the blue line is caused by heavy-user concentration: "
            f"the same people keep catching impressions. Lower concentration or a frequency cap pushes the blue line up."
        )
    st.markdown(f'<div class="insight {tone}">{msg}</div>', unsafe_allow_html=True)

    with st.expander("Under the hood: the formula"):
        st.markdown(
            r"""
**Reach and frequency**

$$\text{GRPs} = \text{Reach}\% \times \text{Average Frequency}$$

A common model for how many times a person is exposed is the **negative binomial** distribution (it allows more variance than Poisson, which matches real media delivery):

$$P(X = k) = \binom{k + r - 1}{k}(1-p)^k p^r, \quad p = \frac{r}{r+\mu}$$

- $\mu$ = impressions per person (mean frequency across the whole audience)
- $r$ = dispersion (smaller $r$ = more concentrated on heavy users)
- Reach = $1 - P(X=0)$

Frequency capping redistributes impressions from over-exposed people to unreached people, increasing reach but often at a higher effective CPM.
"""
        )

# =========================================================
# LAB 4 — INCREMENTALITY / HOLDOUT
# =========================================================
elif lab.startswith("4"):
    st.header("4. Would they have bought anyway?")
    st.write(
        "Retargeting and branded search often look great in platform reports because they reach people "
        "who were already likely to buy. A **holdout test** keeps a random slice of the audience from seeing the ad. "
        "The difference between the exposed and holdout groups is the causal (incremental) effect."
    )

    c1, c2, c3 = st.columns(3)
    with c1:
        audience = st.slider("Audience size", 1000, 200000, 20000, 1000)
        holdout_pct = st.slider("Holdout share", 5, 50, 10, 5, format="%d%%") / 100
    with c2:
        baseline = st.slider("Baseline conversion rate (would buy anyway)", 0.1, 15.0, 3.0, 0.1, format="%.1f%%") / 100
        lift_pp = st.slider("True incremental lift (percentage points)", 0.0, 5.0, 0.5, 0.1, format="%.1f pp") / 100
    with c3:
        aov = st.slider("Average order value ($)", 10, 500, 60, 5)
        spend = st.slider("Campaign spend ($)", 500, 100000, 10000, 500)

    mode = st.radio("View", ["Expected values", "Simulate one experiment"], horizontal=True)
    seed = st.number_input("Random seed", min_value=0, value=7, step=1, key="inc_seed")

    n_holdout = int(round(audience * holdout_pct))
    n_exposed = audience - n_holdout
    p_exposed = min(baseline + lift_pp, 0.999)

    rng = np.random.default_rng(int(seed))
    if mode == "Simulate one experiment":
        conv_holdout = int(rng.binomial(n_holdout, baseline))
        conv_exposed = int(rng.binomial(n_exposed, p_exposed))
    else:
        conv_holdout = int(round(n_holdout * baseline))
        conv_exposed = int(round(n_exposed * p_exposed))

    rate_holdout = conv_holdout / n_holdout
    rate_exposed = conv_exposed / n_exposed
    incremental_rate = rate_exposed - rate_holdout
    incremental_conversions = incremental_rate * n_exposed
    incremental_revenue = incremental_conversions * aov
    reported_conversions = conv_exposed  # platform counts everyone exposed who converted
    reported_revenue = reported_conversions * aov

    i_roas = incremental_revenue / spend if spend > 0 else 0.0
    reported_roas = reported_revenue / spend if spend > 0 else 0.0
    i_cpa = spend / incremental_conversions if incremental_conversions > 0 else np.inf

    # Confidence interval for incremental lift
    se = np.sqrt(rate_exposed * (1 - rate_exposed) / n_exposed + rate_holdout * (1 - rate_holdout) / n_holdout)
    zcrit = 1.96
    ci_low = incremental_rate - zcrit * se
    ci_high = incremental_rate + zcrit * se
    ci_low_rev = ci_low * n_exposed * aov
    ci_high_rev = ci_high * n_exposed * aov

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Platform-reported conversions", f"{reported_conversions:,}", f"ROAS {reported_roas:.2f}×")
    m2.metric("Holdout conversions (scaled)", f"{int(round(rate_holdout * n_exposed)):,}", f"{pct(rate_holdout, 2)} rate")
    m3.metric("Incremental conversions", f"{incremental_conversions:,.0f}", f"{pct(incremental_rate, 2)} lift")
    m4.metric("Incremental ROAS (iROAS)", f"{i_roas:.2f}×", f"CPA {('$' + format(i_cpa, ',.0f')) if np.isfinite(i_cpa) else 'n/a'}")

    # Chart: reported vs incremental
    fig = go.Figure()
    fig.add_trace(go.Bar(
        name="Would have bought anyway (baseline)",
        x=["Conversions", "Revenue"],
        y=[rate_holdout * n_exposed, rate_holdout * n_exposed * aov],
        marker_color="#cfc7b8",
    ))
    fig.add_trace(go.Bar(
        name="Incremental (caused by the ad)",
        x=["Conversions", "Revenue"],
        y=[max(incremental_conversions, 0), max(incremental_revenue, 0)],
        marker_color="#129b8a",
    ))
    fig.add_trace(go.Scatter(
        name="Campaign spend",
        x=["Revenue"], y=[spend],
        mode="markers+text", text=["Spend"], textposition="top center",
        marker=dict(color="#e8563f", size=14, symbol="diamond"),
    ))
    fig.update_layout(barmode="stack", height=360, margin=dict(l=20, r=20, t=20, b=20),
                      legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0),
                      plot_bgcolor="white", yaxis_title="Count / $")
    fig.update_xaxes(gridcolor="#eee")
    fig.update_yaxes(gridcolor="#eee")
    st.plotly_chart(fig, use_container_width=True)

    # Revenue waterfall numbers
    st.subheader("Revenue view")
    r1, r2, r3 = st.columns(3)
    r1.metric("Reported revenue", money(reported_revenue))
    r2.metric("Incremental revenue", money(incremental_revenue), f"95% CI: {money(ci_low_rev)} to {money(ci_high_rev)}")
    r3.metric("Incremental profit (rev − spend)", money(incremental_revenue - spend),
              "Profitable" if incremental_revenue >= spend else "Not profitable")

    # Insight
    if incremental_revenue < spend:
        tone = "warn"
        msg = (
            f"**The campaign does not pay back on an incremental basis.** The platform reports {reported_roas:.2f}× ROAS, "
            f"but {pct(rate_holdout / rate_exposed if rate_exposed > 0 else 0, 0)} of those conversions would have happened anyway. "
            f"The true incremental ROAS is **{i_roas:.2f}×** on {money(incremental_revenue)} of incremental revenue vs {money(spend)} spend."
        )
    else:
        tone = "good"
        msg = (
            f"**The campaign is incrementally profitable.** Incremental revenue is {money(incremental_revenue)} on {money(spend)} spend "
            f"(iROAS {i_roas:.2f}×). Still, note the platform-reported ROAS ({reported_roas:.2f}×) overstates impact because "
            f"{pct(rate_holdout / rate_exposed if rate_exposed > 0 else 0, 0)} of reported conversions would have happened anyway."
        )
    st.markdown(f'<div class="insight {tone}">{msg}</div>', unsafe_allow_html=True)

    # Sensitivity: how reported vs incremental ROAS changes with baseline
    st.subheader("Why reported ROAS can mislead")
    baselines = np.linspace(0.001, max(0.15, baseline * 2), 80)
    inc_rev_curve = (lift_pp) * n_exposed * aov  # incremental doesn't depend on baseline
    rep_rev_curve = (baselines + lift_pp) * n_exposed * aov
    fig2 = go.Figure()
    fig2.add_trace(go.Scatter(x=baselines * 100, y=rep_rev_curve / spend, mode="lines",
                              name="Platform-reported ROAS", line=dict(color="#b87f08", width=3)))
    fig2.add_trace(go.Scatter(x=baselines * 100, y=np.full_like(baselines, i_roas), mode="lines",
                              name="Incremental ROAS (truth)", line=dict(color="#129b8a", width=3)))
    fig2.add_hline(y=1.0, line=dict(color="#e8563f", width=1.5, dash="dash"), annotation_text="Break-even (1.0×)")
    fig2.add_vline(x=baseline * 100, line=dict(color="#1f2328", width=1.5, dash="dot"),
                   annotation_text="Your baseline", annotation_position="top left")
    fig2.update_layout(height=340, margin=dict(l=20, r=20, t=10, b=20),
                       xaxis_title="Baseline conversion rate (%) — people who would buy anyway",
                       yaxis_title="ROAS (×)",
                       legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0),
                       plot_bgcolor="white")
    fig2.update_xaxes(gridcolor="#eee")
    fig2.update_yaxes(gridcolor="#eee")
    st.plotly_chart(fig2, use_container_width=True)
    st.caption("As baseline intent rises, reported ROAS climbs — but incremental ROAS stays the same. That's selection bias.")

    with st.expander("Under the hood: the formula"):
        st.markdown(
            r"""
**Holdout / lift test**

- Conversion rate (exposed): $\hat p_E = conversions_E / n_E$
- Conversion rate (holdout): $\hat p_H = conversions_H / n_H$
- Incremental lift: $\widehat{lift} = \hat p_E - \hat p_H$
- Incremental conversions: $\widehat{lift} \times n_E$
- iROAS: $(\widehat{lift} \times n_E \times AOV) / Spend$

A 95% confidence interval for the lift uses the standard error:

$$SE = \sqrt{\frac{\hat p_E (1-\hat p_E)}{n_E} + \frac{\hat p_H (1-\hat p_H)}{n_H}}$$

Randomisation (the holdout) is what makes this causal. Without it, you're measuring correlation between "saw an ad" and "was going to buy anyway" (selection bias).
"""
        )

# -----------------------------
# Footer
# -----------------------------
st.divider()
st.caption(
    "SignalLab (Option 1: Streamlit) — runs locally in your browser session. "
    "No data leaves this app. Built for learning marketing, media, and marketing-science statistics."
)
