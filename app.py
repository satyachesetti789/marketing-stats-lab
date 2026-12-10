"""SignalLab Streamlit entry point.

Run locally with: streamlit run app.py
Pure calculations live in signallab.stats; visual primitives live in signallab.ui.
"""

from __future__ import annotations

import math
from typing import Sequence

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st
from scipy import stats

from signallab.stats import (
    AB_PRESETS,
    AD_PLANS,
    SPEND_UNIT_K,
    WEEKS,
    ab_design,
    ab_inference,
    adstock_half_life,
    dispersion_from_skew,
    geometric_adstock,
    hill_derivative,
    hill_inflection,
    hill_response,
    holdout_analysis,
    make_audience_weights,
    simulate_ab_counts,
    simulate_delivery,
    summarize_ab_runs,
    theoretical_reach_pct,
)
from signallab.ui import (
    LABS,
    PALETTE,
    Kpi,
    LabMeta,
    assumptions,
    brand_bar,
    controls_header,
    fmt_count,
    fmt_money,
    fmt_p_as_noise_pct,
    fmt_p_value,
    fmt_pct,
    fmt_pp,
    footer,
    formula_box,
    icon_kwargs,
    inject_styles,
    insight,
    kpi_grid,
    lab_hero,
    lab_navigation,
    lab_pager,
    panel_header,
    plan_ranking,
    render_chart,
    reset_lab,
    revision,
    stretch_editor,
    style_figure,
)


st.set_page_config(
    page_title="SignalLab · Marketing Statistics",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="collapsed",
)


@st.cache_data(show_spinner=False)
def cached_ab_simulation(
    n: int,
    p_a: float,
    p_b: float,
    alpha: float,
    runs: int,
    seed: int,
) -> tuple[np.ndarray, np.ndarray]:
    conv_a, conv_b = simulate_ab_counts(n, p_a, p_b, runs=runs, seed=seed)
    return summarize_ab_runs(n, conv_a, conv_b, alpha)


@st.cache_data(show_spinner=False)
def cached_reach_curve(
    points: tuple[int, ...],
    weights: tuple[float, ...],
    cap_n: int | None,
    seed: int,
) -> tuple[int, ...]:
    return tuple(
        simulate_delivery(point, weights, cap_n=cap_n, seed=seed).reach
        for point in points
    )


def bump_seed(seed_key: str) -> None:
    st.session_state[seed_key] = int(st.session_state.get(seed_key, 42)) + 1


def render_sidebar(meta: LabMeta, rev: int) -> None:
    st.sidebar.markdown("### SignalLab guide")
    st.sidebar.caption(f"Open: Lab {meta.number} · {meta.discipline}")
    st.sidebar.markdown(
        "1. **Predict** before changing the controls.\n"
        "2. **Explore** one assumption at a time.\n"
        "3. **Check** the uncertainty and open *Under the hood*."
    )
    st.sidebar.button(
        "Reset current lab",
        key=f"sl_sidebar_reset_{meta.id}_{rev}",
        on_click=reset_lab,
        args=(meta.id,),
        **icon_kwargs("restart_alt"),
    )
    st.sidebar.divider()
    st.sidebar.markdown("**Reading the interface**")
    st.sidebar.caption(
        "• **Sample readouts** describe one observed or simulated dataset.\n"
        "• **Planning / truth readouts** use the scenario's underlying parameters.\n"
        "• **Intervals** quantify sampling uncertainty, not implementation or tracking error."
    )
    with st.sidebar.expander("Share a direct lab link"):
        st.sidebar.code(f"?lab={meta.id}", language=None)
        st.sidebar.caption("Append this query string to the hosted app URL.")
    st.sidebar.divider()
    st.sidebar.caption("All datasets are synthetic and generated inside this Streamlit session.")


# ---------------------------------------------------------------------------
# Lab 01 · A/B testing
# ---------------------------------------------------------------------------
def render_ab_lab(rev: int) -> None:
    with st.container(border=True):
        controls_header(rev, "ab", "Start from a scenario, then tune the underlying truth and analysis rule.")
        preset_ids = [p.id for p in AB_PRESETS]
        preset_lookup = {p.id: p for p in AB_PRESETS}
        preset_id = st.radio(
            "Starting scenario",
            options=preset_ids,
            format_func=lambda key: preset_lookup[key].label,
            horizontal=True,
            key=f"ab_preset_{rev}",
        )
        preset = preset_lookup[preset_id]
        st.caption(preset.description)
        pk = f"ab_{rev}_{preset.id}"

        c1, c2, c3, c4 = st.columns(4)
        with c1:
            base_rate = st.slider(
                "Control conversion rate (A)",
                0.5,
                20.0,
                float(preset.rate_a_pct),
                0.1,
                format="%.1f%%",
                key=f"{pk}_rate",
            ) / 100.0
        with c2:
            lift_pct = st.slider(
                "True lift of B (relative)",
                -30,
                60,
                int(preset.lift_pct),
                1,
                format="%+d%%",
                key=f"{pk}_lift",
            ) / 100.0
        with c3:
            n = st.slider(
                "Visitors per version",
                100,
                50_000,
                int(preset.n),
                100,
                format="%d",
                key=f"{pk}_n",
            )
        with c4:
            alpha = st.select_slider(
                "Significance threshold (α)",
                options=[0.10, 0.05, 0.01],
                value=0.05,
                format_func=lambda a: f"{a * 100:.0f}%",
                key=f"{pk}_alpha",
            )

        st.divider()
        m1, m2 = st.columns([1.65, 1.0], vertical_alignment="center")
        with m1:
            mode = st.radio(
                "Data shown",
                options=["Simulate one experiment", "Expected counts (no random draw)"],
                horizontal=True,
                key=f"{pk}_mode",
            )
        is_simulated = mode == "Simulate one experiment"
        seed_key = f"{pk}_seed"
        with m2:
            seed_col, draw_col = st.columns([1.15, 1.0], vertical_alignment="bottom")
            with seed_col:
                seed = st.number_input(
                    "Random seed",
                    min_value=0,
                    value=42,
                    step=1,
                    key=seed_key,
                    disabled=not is_simulated,
                )
            with draw_col:
                st.button(
                    "New draw",
                    **icon_kwargs("refresh"),
                    key=f"{pk}_draw",
                    on_click=bump_seed,
                    args=(seed_key,),
                    disabled=not is_simulated,
                    help="Draw another experiment with the same underlying rates.",
                )

    true_b = float(np.clip(base_rate * (1.0 + lift_pct), 0.001, 0.99))
    if is_simulated:
        rng = np.random.default_rng(int(seed))
        conv_a = int(rng.binomial(n, base_rate))
        conv_b = int(rng.binomial(n, true_b))
    else:
        conv_a = int(round(n * base_rate))
        conv_b = int(round(n * true_b))

    result = ab_inference(n, conv_a, conv_b, alpha)
    design = ab_design(n, base_rate, true_b, alpha)
    confidence_pct = f"{(1 - alpha) * 100:.0f}%"

    gap_tone = "teal" if result.lift_abs > 0 else ("coral" if result.lift_abs < 0 else "slate")
    rel_note = (
        f"Relative lift {fmt_pct(result.lift_rel, 1, signed=True)}"
        if result.lift_rel is not None
        else "0 control conversions · use pp gap"
    )
    kpi_grid(
        [
            Kpi("Version A · control", fmt_pct(result.p_a, 2), f"{conv_a:,} / {n:,} · true {fmt_pct(base_rate, 1)}", "blue"),
            Kpi("Version B · challenger", fmt_pct(result.p_b, 2), f"{conv_b:,} / {n:,} · true {fmt_pct(true_b, 2)}", "coral"),
            Kpi("Observed difference", fmt_pp(result.lift_abs * 100, 2), rel_note, gap_tone),
            Kpi(
                "Two-sided p-value",
                fmt_p_value(result.p_value),
                f"{'Below' if result.significant else 'Above'} α={alpha * 100:.0f}% · null-tail {fmt_p_as_noise_pct(result.p_value)}",
                "teal" if result.significant else "amber",
            ),
        ]
    )

    chart_col, plan_col = st.columns([1.65, 1.0], gap="medium")
    with chart_col:
        with st.container(border=True):
            panel_header(
                "Observed gap against the null distribution",
                f"Shaded tails reject at α={alpha * 100:.0f}%. Horizontal interval = {confidence_pct} Newcombe score CI for B − A.",
                kicker="Inference on this sample",
                tag=f"z = {result.z:+.2f}",
            )
            p_true_pool = (base_rate + true_b) / 2
            fallback_se = math.sqrt(2 * p_true_pool * (1 - p_true_pool) / n)
            se_null = max(result.se_pool, fallback_se if result.se_pool == 0 else 0.0, 1e-6)
            se_obs = max(result.se_unpooled, se_null if result.se_unpooled == 0 else 0.0, 1e-6)
            z_crit = float(stats.norm.ppf(1 - alpha / 2))
            crit = z_crit * se_null
            x_min = min(-4.2 * se_null, -crit * 1.15, result.lift_abs - 3.5 * se_obs, result.ci_low)
            x_max = max(4.2 * se_null, crit * 1.15, result.lift_abs + 3.5 * se_obs, result.ci_high)
            xs = np.linspace(x_min, x_max, 600)
            null_y = stats.norm.pdf(xs, loc=0.0, scale=se_null)
            obs_y = stats.norm.pdf(xs, loc=result.lift_abs, scale=se_obs)
            top_y = max(float(null_y.max()), float(obs_y.max()))
            ci_y = top_y * 1.10

            fig = go.Figure()
            left_mask = xs <= -crit
            right_mask = xs >= crit
            fig.add_trace(
                go.Scatter(
                    x=xs[left_mask] * 100,
                    y=null_y[left_mask],
                    mode="lines",
                    fill="tozeroy",
                    line=dict(color=PALETTE["coral"], width=1),
                    fillcolor="rgba(217, 85, 63, 0.22)",
                    name="Rejection tail (α)",
                    hoverinfo="skip",
                )
            )
            fig.add_trace(
                go.Scatter(
                    x=xs[right_mask] * 100,
                    y=null_y[right_mask],
                    mode="lines",
                    fill="tozeroy",
                    line=dict(color=PALETTE["coral"], width=1),
                    fillcolor="rgba(217, 85, 63, 0.22)",
                    showlegend=False,
                    hoverinfo="skip",
                )
            )
            fig.add_trace(
                go.Scatter(
                    x=xs * 100,
                    y=null_y,
                    mode="lines",
                    line=dict(color=PALETTE["muted"], width=2.4),
                    name="Null: identical versions",
                    hovertemplate="Gap %{x:.2f} pp<extra>Null distribution</extra>",
                )
            )
            fig.add_trace(
                go.Scatter(
                    x=xs * 100,
                    y=obs_y,
                    mode="lines",
                    line=dict(color=PALETTE["blue"], width=2, dash="dash"),
                    name="Wald sampling curve around estimate",
                    hovertemplate="Gap %{x:.2f} pp<extra>Observed uncertainty</extra>",
                )
            )
            fig.add_trace(
                go.Scatter(
                    x=[result.ci_low * 100, result.lift_abs * 100, result.ci_high * 100],
                    y=[ci_y, ci_y, ci_y],
                    mode="lines+markers",
                    marker=dict(size=[11, 10, 11], color=[PALETTE["teal"], PALETTE["ink"], PALETTE["teal"]], symbol=["line-ns", "diamond", "line-ns"]),
                    line=dict(color=PALETTE["teal"], width=3),
                    name=f"{confidence_pct} score CI",
                    customdata=[
                        [f"{result.ci_low * 100:+.2f} pp"],
                        [f"{result.lift_abs * 100:+.2f} pp (estimate)"],
                        [f"{result.ci_high * 100:+.2f} pp"],
                    ],
                    hovertemplate="%{customdata[0]}<extra></extra>",
                )
            )
            fig.add_vline(x=0, line=dict(color="#A8AFB8", width=1, dash="dot"))
            fig.add_vline(x=result.lift_abs * 100, line=dict(color=PALETTE["ink"], width=1.5, dash="dot"))
            style_figure(
                fig,
                height=385,
                x_title="Conversion-rate difference, B − A (percentage points)",
                y_title="Probability density",
                margin=dict(l=48, r=18, t=34, b=48),
            )
            fig.update_yaxes(range=[0, top_y * 1.27], tickformat="~s")
            render_chart(
                fig,
                key=f"ab_null_chart_{rev}",
                alt=f"Null distribution centered at zero with observed difference {result.lift_abs * 100:+.2f} percentage points and {confidence_pct} confidence interval from {result.ci_low * 100:+.2f} to {result.ci_high * 100:+.2f} points.",
            )

    with plan_col:
        with st.container(border=True):
            panel_header(
                "Planned sensitivity",
                "Computed from the underlying rates—not this draw's noisy gap.",
                kicker="Design before deciding",
                tag="80% target power",
            )
            kpi_grid(
                [
                    Kpi("Power at current n", fmt_pct(design.power, 0), f"Detect {fmt_pp((true_b - base_rate) * 100, 2)} true gap", "teal"),
                    Kpi("Minimum detectable lift", fmt_pct(design.mde_rel, 1), f"≈ {fmt_pp(design.mde_abs * 100, 2)} at current n", "blue"),
                    Kpi(
                        "Sample for 80% power",
                        fmt_count(design.n_required),
                        "visitors per version" if design.n_required is not None else "no effect to detect (A/A)",
                        "purple",
                    ),
                ],
                columns=1,
            )
            st.caption(
                f"{confidence_pct} CI for B − A: "
                f"[{fmt_pp(result.ci_low * 100, 2)}, {fmt_pp(result.ci_high * 100, 2)}]."
            )

    true_effect = true_b - base_rate
    is_aa = abs(true_effect) < 1e-9
    if is_aa:
        if result.significant:
            insight(
                "A false winner appeared in this A/A draw",
                f"Both versions truly convert at <strong>{fmt_pct(base_rate, 1)}</strong>, yet this sample crossed α={alpha * 100:.0f}% (p={fmt_p_value(result.p_value)}). Over many A/A runs, roughly {alpha * 100:.0f}% will do this by design.",
                tone="warn",
                symbol="!",
            )
        else:
            insight(
                "No significant difference—the right call for an A/A test",
                f"The observed gap is <strong>{fmt_pp(result.lift_abs * 100, 2)}</strong> (p={fmt_p_value(result.p_value)}). Not significant does not prove exact equality; the {confidence_pct} interval [{fmt_pp(result.ci_low * 100, 2)}, {fmt_pp(result.ci_high * 100, 2)}] shows what effects remain compatible with the data.",
                tone="good",
                symbol="✓",
            )
    elif result.significant and (result.lift_abs > 0) == (true_effect > 0):
        direction = "higher" if true_effect > 0 else "lower"
        insight(
            f"This draw detects a real difference: B truly converts {direction}",
            f"Observed gap: <strong>{fmt_pp(result.lift_abs * 100, 2)}</strong> versus true {fmt_pp(true_effect * 100, 2)}; p={fmt_p_value(result.p_value)}. Under the null, a gap at least this large in either direction occurs {fmt_p_as_noise_pct(result.p_value)} of the time. Statistical significance still needs a practical-impact check.",
            tone="good",
            symbol="✓",
        )
    elif result.significant:
        insight(
            "A significant result in the opposite direction",
            f"Small true effects can occasionally produce an extreme noisy estimate in the wrong direction. True gap: <strong>{fmt_pp(true_effect * 100, 2)}</strong>; observed: <strong>{fmt_pp(result.lift_abs * 100, 2)}</strong>. Check sample size, guardrail metrics, and replication before acting.",
            tone="warn",
            symbol="!",
        )
    else:
        required_text = f"about <strong>{fmt_count(design.n_required)}</strong> visitors per version" if design.n_required else "more visitors"
        insight(
            "Inconclusive in this draw—not evidence that the lift is zero",
            f"The scenario's true gap is <strong>{fmt_pp(true_effect * 100, 2)}</strong>, while this sample shows {fmt_pp(result.lift_abs * 100, 2)} (p={fmt_p_value(result.p_value)}). Planned power at n={n:,} is <strong>{fmt_pct(design.power, 0)}</strong>; detecting this true effect with 80% power needs {required_text}.",
            tone="amber",
            symbol="↗",
        )

    with st.expander("Run repeated experiments · see false positives and power emerge", expanded=False):
        st.caption(
            "Runs are generated in memory-bounded batches. In an A/A world, significant results estimate the false-positive rate; "
            "with a non-zero effect, correct-direction detections estimate empirical power."
        )
        with st.form(f"ab_mc_form_{rev}"):
            runs = st.slider("Number of repeated experiments", 100, 2_000, 500, 100, key=f"ab_runs_{rev}")
            run_submitted = st.form_submit_button("Run repeated experiments", type="primary")
        if run_submitted:
            st.session_state["sl_mc_ab"] = (n, base_rate, true_b, alpha, runs, int(seed) + 7)

        saved = st.session_state.get("sl_mc_ab")
        if saved is not None:
            sim_n, sim_pa, sim_pb, sim_alpha, sim_runs, sim_seed = saved
            current = (n, base_rate, true_b, alpha, runs, int(seed) + 7)
            if saved != current:
                st.caption(
                    f"Showing the last submitted run: n={sim_n:,}, A={fmt_pct(sim_pa, 1)}, B={fmt_pct(sim_pb, 2)}, "
                    f"α={sim_alpha * 100:.0f}%, {sim_runs:,} runs. Submit again to match changed controls."
                )
            diffs_pp, pvals = cached_ab_simulation(sim_n, sim_pa, sim_pb, sim_alpha, sim_runs, sim_seed)
            significant = pvals < sim_alpha
            b_wins = int(np.sum(significant & (diffs_pp > 0)))
            a_wins = int(np.sum(significant & (diffs_pp < 0)))
            inconclusive = sim_runs - b_wins - a_wins
            sim_effect_pp = (sim_pb - sim_pa) * 100
            sim_is_aa = abs(sim_effect_pp) < 1e-9
            b_positive_true = sim_effect_pp > 0
            correct = b_wins if b_positive_true else a_wins
            opposite = a_wins if b_positive_true else b_wins
            expected_design = ab_design(sim_n, sim_pa, sim_pb, sim_alpha)

            if sim_is_aa:
                mc_kpis = [
                    Kpi("Any false winner", f"{b_wins + a_wins} / {sim_runs}", f"{fmt_pct((b_wins + a_wins) / sim_runs, 1)} empirical vs {sim_alpha * 100:.0f}% target", "coral"),
                    Kpi("B significant", f"{b_wins}", "positive noise crossing α", "amber"),
                    Kpi("A significant", f"{a_wins}", "negative noise crossing α", "amber"),
                    Kpi("No winner declared", f"{inconclusive}", fmt_pct(inconclusive / sim_runs, 1), "teal"),
                ]
            else:
                mc_kpis = [
                    Kpi("True direction detected", f"{correct} / {sim_runs}", f"{fmt_pct(correct / sim_runs, 1)} empirical vs {fmt_pct(expected_design.power, 0)} planned", "teal"),
                    Kpi("Opposite direction sig.", f"{opposite}", fmt_pct(opposite / sim_runs, 1), "coral"),
                    Kpi("Inconclusive", f"{inconclusive}", fmt_pct(inconclusive / sim_runs, 1), "amber"),
                    Kpi("True difference", fmt_pp(sim_effect_pp, 2), f"n={sim_n:,} per version · α={sim_alpha * 100:.0f}%", "blue"),
                ]
            kpi_grid(mc_kpis)

            labels = np.where(
                significant & (diffs_pp > 0),
                "B significant",
                np.where(significant & (diffs_pp < 0), "A significant", "Inconclusive"),
            )
            mc_df = pd.DataFrame({"gap_pp": diffs_pp, "result": labels})
            hist = go.Figure()
            for name, color in [
                ("Inconclusive", "#C9C3B8"),
                ("B significant", PALETTE["teal"] if (sim_is_aa or b_positive_true) else PALETTE["coral"]),
                ("A significant", PALETTE["coral"] if (sim_is_aa or b_positive_true) else PALETTE["teal"]),
            ]:
                sub = mc_df[mc_df["result"] == name]
                hist.add_trace(
                    go.Histogram(
                        x=sub["gap_pp"],
                        name=name,
                        marker_color=color,
                        opacity=0.88,
                        nbinsx=45,
                        hovertemplate="Gap bin %{x:.2f} pp<br>Runs %{y}<extra>" + name + "</extra>",
                    )
                )
            hist.add_vline(x=0, line=dict(color=PALETTE["muted"], width=1, dash="dot"))
            hist.add_vline(
                x=sim_effect_pp,
                line=dict(color=PALETTE["blue"], width=2),
                annotation_text="True gap",
                annotation_position="top right",
                annotation_font=dict(color=PALETTE["blue"], size=11),
            )
            hist.update_layout(barmode="stack")
            style_figure(hist, height=320, x_title="Observed difference, B − A (percentage points)", y_title="Experiments")
            render_chart(
                hist,
                key=f"ab_mc_hist_{rev}_{sim_runs}",
                alt=f"Stacked histogram of {sim_runs} repeated experiments: {b_wins} significant for B, {a_wins} for A, and {inconclusive} inconclusive.",
            )

    with st.expander("Under the hood · formulas & assumptions"):
        left, right = st.columns([1.05, 1.0], gap="large")
        with left:
            st.markdown("**Two-proportion z-test (equal arm sizes)**")
            formula_box(
                "p̄ = (c_A + c_B) / (2n)\n"
                "SE_null = √[ p̄(1 − p̄) · 2/n ]\n"
                "z = (p̂_B − p̂_A) / SE_null\n"
                "two-sided p = 2 · P(Z ≥ |z|)"
            )
            st.markdown("**Prospective power uses planning rates**")
            formula_box(
                "SE_null ≈ √[2·p̄_true(1−p̄_true)/n]\n"
                "SE_alt  = √[(p_A(1−p_A) + p_B(1−p_B))/n]\n"
                "n_80% ≈ [(z_{1−α/2}·SE_null·√n + z_.80·SE_alt·√n) / Δ]^2"
            )
        with right:
            st.markdown(
                f"The **p-value** is P(|gap| ≥ observed gap | identical rates), not the probability that B is truly better. "
                f"The displayed **{confidence_pct} interval** uses Newcombe's hybrid Wilson-score method, which stays informative "
                "when an arm has zero conversions."
            )
            assumptions(
                [
                    "Visitors are independent and assigned evenly to A and B.",
                    "Power, MDE, and required n use the chosen underlying rates—not the lucky or unlucky draw on screen.",
                    "Two-sided testing allows either version to win; directional claims after peeking need a sequential-testing rule.",
                    "Repeated-run counts are Monte Carlo estimates and wobble around α or planned power by O(1/√runs).",
                ]
            )


# ---------------------------------------------------------------------------
# Lab 02 · Adstock & Hill response
# ---------------------------------------------------------------------------
def render_mmm_lab(rev: int) -> None:
    plan_lookup = {p.id: p for p in AD_PLANS}
    plan_ids = [*plan_lookup, "custom"]

    def plan_label(plan_id: str) -> str:
        return plan_lookup[plan_id].label if plan_id in plan_lookup else "Custom schedule"

    with st.container(border=True):
        controls_header(rev, "mmm", "All three built-in schedules spend exactly $160k (32 units of $5k).")
        plan_id = st.radio(
            "Active weekly schedule",
            options=plan_ids,
            format_func=plan_label,
            horizontal=True,
            key=f"mmm_plan_{rev}",
        )
        if plan_id in plan_lookup:
            base_spend = np.array(plan_lookup[plan_id].spend, dtype=float)
            st.caption(f"{plan_lookup[plan_id].description} · total ${base_spend.sum() * SPEND_UNIT_K:,.0f}k.")
        else:
            base_spend = np.array(plan_lookup["always"].spend, dtype=float)
            st.caption("Edit weekly spend in $5k units (0–12 per week). Custom totals are shown separately from the equal-budget comparison.")

        c1, c2, c3 = st.columns(3)
        with c1:
            retention = st.slider(
                "Weekly memory retention (λ)",
                0,
                90,
                50,
                5,
                format="%d%%",
                key=f"mmm_ret_{rev}",
            ) / 100.0
        with c2:
            half_sat = st.slider(
                "Half-saturation point K",
                1.0,
                10.0,
                3.0,
                0.5,
                format="%.1f units",
                key=f"mmm_k_{rev}",
            )
        with c3:
            shape = st.slider(
                "Hill curve shape (S)",
                0.8,
                3.0,
                1.6,
                0.1,
                format="%.1f",
                key=f"mmm_s_{rev}",
                help="S ≤ 1 is concave from zero. S > 1 is S-shaped: convex before the inflection point, concave afterward.",
            )

        if plan_id == "custom":
            spend_df = pd.DataFrame(
                {
                    "Week": [f"W{i + 1}" for i in range(WEEKS)],
                    "Spend ($5k units)": base_spend,
                }
            )
            edited = stretch_editor(
                data=spend_df,
                hide_index=True,
                height=300,
                key=f"mmm_editor_{rev}",
                disabled=["Week"],
                column_config={
                    "Week": st.column_config.TextColumn("Week", width="small"),
                    "Spend ($5k units)": st.column_config.NumberColumn(
                        "Spend ($5k units)", min_value=0.0, max_value=12.0, step=1.0, format="%.0f"
                    ),
                },
            )
            spend = edited["Spend ($5k units)"].fillna(0.0).clip(0.0, 12.0).to_numpy(dtype=float)
        else:
            spend = base_spend

    adstock = geometric_adstock(spend, retention)
    response = hill_response(adstock, half_sat, shape)
    total_effect = float(response.sum())
    total_spend_k = float(spend.sum() * SPEND_UNIT_K)
    half_life = adstock_half_life(retention)
    active_weeks = np.where(spend > 0)[0]
    last_active = int(active_weeks[-1]) if len(active_weeks) else 0
    carry_share = (
        1.0 - spend[last_active] / adstock[last_active]
        if adstock[last_active] > 0
        else 0.0
    )
    next_at_last = float(
        hill_response(adstock[last_active] + 1.0, half_sat, shape)
        - hill_response(adstock[last_active], half_sat, shape)
    )

    comparisons: list[tuple[str, str, float]] = []
    for plan in AD_PLANS:
        plan_adstock = geometric_adstock(plan.spend, retention)
        plan_total = float(hill_response(plan_adstock, half_sat, shape).sum())
        comparisons.append((plan.label, plan.description, plan_total))
    best_name, _, best_total = max(comparisons, key=lambda row: row[2])

    kpi_grid(
        [
            Kpi("Active plan budget", fmt_money(total_spend_k * 1_000), f"{spend.sum():.0f} units × $5k · {plan_label(plan_id)}", "blue"),
            Kpi("16-week response", f"{total_effect:,.0f}", "sum of weekly response index (0–100)", "teal"),
            Kpi(
                "Memory half-life",
                f"{half_life:.1f} wk" if half_life > 0 else "0 wk",
                f"λ={retention:.2f} retained into next week",
                "coral",
            ),
            Kpi(
                f"Next $5k in week {last_active + 1}",
                f"+{next_at_last:.1f}" if total_spend_k > 0 else "—",
                f"{carry_share * 100:.0f}% of that week's adstock is carryover" if total_spend_k > 0 else "add spend to inspect",
                "amber",
            ),
        ]
    )

    with st.container(border=True):
        panel_header(
            "Weekly spend, audience memory, and response",
            "Left axis: spend and adstock in $5k units. Right axis: weekly response index so carryover is never flattened by scale.",
            kicker="16-week trajectory",
            tag=f"λ={retention:.2f} · K={half_sat:g} · S={shape:g}",
        )
        weeks_x = np.arange(1, WEEKS + 1)
        left_max = max(4.0, float(spend.max()), float(adstock.max())) * 1.18
        fig = go.Figure()
        fig.add_trace(
            go.Bar(
                x=weeks_x,
                y=spend,
                name="Weekly spend (units)",
                marker_color="#7DAEF2",
                opacity=0.78,
                customdata=spend * SPEND_UNIT_K,
                hovertemplate="Week %{x}<br>Spend $%{customdata:.0f}k (%{y:g} units)<extra></extra>",
            )
        )
        fig.add_trace(
            go.Scatter(
                x=weeks_x,
                y=adstock,
                mode="lines+markers",
                name="Adstock / memory (units)",
                line=dict(color=PALETTE["coral"], width=3),
                marker=dict(size=6),
                customdata=adstock * SPEND_UNIT_K,
                hovertemplate="Week %{x}<br>Adstock %{y:.2f} units ($%{customdata:.1f}k equiv.)<extra></extra>",
            )
        )
        fig.add_trace(
            go.Scatter(
                x=weeks_x,
                y=response,
                mode="lines",
                name="Response index (right axis)",
                line=dict(color=PALETTE["teal"], width=2.6, dash="dash"),
                fill="tozeroy",
                fillcolor="rgba(15, 118, 110, 0.08)",
                yaxis="y2",
                hovertemplate="Week %{x}<br>Response %{y:.1f} / 100<extra></extra>",
            )
        )
        style_figure(
            fig,
            height=370,
            x_title="Week",
            y_title="Spend / adstock ($5k units)",
            hovermode="x unified",
            margin=dict(l=50, r=54, t=34, b=46),
        )
        fig.update_xaxes(dtick=1)
        fig.update_yaxes(range=[0, left_max])
        fig.update_layout(
            yaxis2=dict(
                title=dict(text="Response index", font=dict(color=PALETTE["teal"], size=11)),
                overlaying="y",
                side="right",
                range=[0, 105],
                showgrid=False,
                tickfont=dict(color=PALETTE["teal"], size=11),
                zeroline=False,
            )
        )
        render_chart(
            fig,
            key=f"mmm_weekly_{rev}",
            alt=f"Weekly spend, geometric adstock, and Hill response over 16 weeks for {plan_label(plan_id)}, with total budget ${total_spend_k:.0f}k and total response {total_effect:.1f}.",
        )

    left, right = st.columns([1.0, 1.35], gap="medium")
    with left:
        with st.container(border=True):
            panel_header(
                "Equal-budget schedule comparison",
                "Every row spends 32 units ($160k). Winner is highlighted; active custom edits do not change these rows.",
                kicker="Controlled comparison",
                tag="$160k each",
            )
            plan_ranking(comparisons, best_total)
            st.divider()
            st.caption(
                "Response is summed inside weeks 1–16. Carryover still active after week 16 is not credited, "
                "which matters when comparing late-week schedules."
            )

    with right:
        with st.container(border=True):
            panel_header(
                "Response explorer · average vs. marginal",
                "Fresh audience, no carryover. Solid line = response; gold line = exact derivative; bracket = next $5k increment.",
                kicker="Inspect one week",
                tag=f"K={half_sat:g} · S={shape:g}",
            )
            probe = st.slider(
                "Spend level to inspect",
                0.0,
                10.0,
                4.0,
                0.5,
                format="%.1f units",
                key=f"mmm_probe_{rev}",
            )
            y_probe = float(hill_response(probe, half_sat, shape))
            y_next = float(hill_response(probe + 1.0, half_sat, shape))
            discrete_next = y_next - y_probe
            exact_slope = float(hill_derivative(probe, half_sat, shape))
            avg_return = y_probe / probe if probe > 0 else None
            inflection = hill_inflection(half_sat, shape)

            xs = np.linspace(0, 10, 240)
            ys = hill_response(xs, half_sat, shape)
            curve = go.Figure()
            curve.add_trace(
                go.Scatter(
                    x=xs * SPEND_UNIT_K,
                    y=ys,
                    mode="lines",
                    name="Hill response",
                    line=dict(color=PALETTE["teal"], width=3),
                    hovertemplate="Spend $%{x:.1f}k<br>Response %{y:.2f}<extra></extra>",
                )
            )
            if probe > 0:
                curve.add_trace(
                    go.Scatter(
                        x=[0, probe * SPEND_UNIT_K],
                        y=[0, y_probe],
                        mode="lines",
                        name="Average ray",
                        line=dict(color=PALETTE["slate"], width=1.8, dash="dot"),
                        hoverinfo="skip",
                    )
                )
            tangent_y = [y_probe, y_probe]
            if math.isfinite(exact_slope):
                tx0 = max(0.0, probe - 0.85)
                tx1 = min(10.0, probe + 0.85)
                tangent_y = [y_probe + exact_slope * (tx0 - probe), y_probe + exact_slope * (tx1 - probe)]
                curve.add_trace(
                    go.Scatter(
                        x=[tx0 * SPEND_UNIT_K, tx1 * SPEND_UNIT_K],
                        y=tangent_y,
                        mode="lines",
                        name="Exact slope df/dx",
                        line=dict(color=PALETTE["amber"], width=2.6),
                        hoverinfo="skip",
                    )
                )
            if probe < 10.0:
                curve.add_trace(
                    go.Scatter(
                        x=[probe * SPEND_UNIT_K, (probe + 1) * SPEND_UNIT_K],
                        y=[y_probe, y_next],
                        mode="lines+markers",
                        name="Next $5k increment",
                        line=dict(color=PALETTE["purple"], width=2, dash="dash"),
                        marker=dict(size=6),
                        hovertemplate="Next $5k adds %{customdata:.2f} points<extra></extra>",
                        customdata=[discrete_next, discrete_next],
                    )
                )
            curve.add_trace(
                go.Scatter(
                    x=[probe * SPEND_UNIT_K],
                    y=[y_probe],
                    mode="markers",
                    name="Current point",
                    marker=dict(size=11, color=PALETTE["ink"], line=dict(color="#FFFFFF", width=2)),
                    hovertemplate=f"Spend ${probe * SPEND_UNIT_K:.1f}k<br>Response {y_probe:.2f}<extra></extra>",
                )
            )
            if inflection is not None and 0 < inflection <= 10:
                curve.add_vline(
                    x=inflection * SPEND_UNIT_K,
                    line=dict(color=PALETTE["coral"], width=1.5, dash="dot"),
                    annotation_text=f"Inflection ${inflection * SPEND_UNIT_K:.1f}k",
                    annotation_position="bottom right",
                    annotation_font=dict(color=PALETTE["coral"], size=10),
                    annotation_bgcolor="rgba(255, 255, 255, 0.85)",
                )
            style_figure(curve, height=300, x_title="Fresh weekly spend ($k)", y_title="Response index", margin=dict(l=44, r=16, t=34, b=44))
            y_low = min(0.0, min(tangent_y) - 2.0)
            y_high = max(104.0, max(tangent_y) + 3.0)
            curve.update_yaxes(range=[y_low, y_high])
            render_chart(
                curve,
                key=f"mmm_curve_{rev}",
                alt=f"Hill response curve from $0k to $50k. At ${probe * SPEND_UNIT_K:.1f}k response is {y_probe:.1f} and the next $5k adds {discrete_next:.1f} points.",
            )
            slope_text = f"{exact_slope:.1f} pts/unit" if math.isfinite(exact_slope) else "→ ∞ at zero (S < 1)"
            avg_text = f"{avg_return:.1f} pts/unit" if avg_return is not None else "— at zero spend"
            st.caption(
                f"At ${probe * SPEND_UNIT_K:.1f}k: total {y_probe:.1f} · average {avg_text} · "
                f"exact slope {slope_text} · next $5k adds {discrete_next:.1f} points."
            )

    curve_context = (
        f"Below the inflection point (<strong>{inflection:.2f} units / ${inflection * SPEND_UNIT_K:.1f}k</strong>), marginal response rises before diminishing returns begin."
        if inflection is not None
        else "With S ≤ 1 this curve is concave from the first unit, so each extra unit adds no more than the previous one."
    )
    if total_spend_k == 0:
        insight("No spend in the active schedule", "Choose a preset or add weekly spend in Custom schedule to see adstock and response.", tone="warn", symbol="!")
    else:
        memory_context = (
            f"With a {half_life:.1f}-week half-life, substantial budget carries across weeks."
            if half_life >= 1.0
            else f"With a {half_life:.1f}-week half-life, little spend survives into following weeks."
        )
        insight(
            f"{best_name} leads the equal-$160k comparison ({best_total:,.1f} response points)",
            f"{memory_context} {curve_context} Compare the winning schedule with exact marginal response—not total response alone—when moving dollars between channels.",
            tone="good",
            symbol="✓",
        )

    with st.expander("Under the hood · formulas & assumptions"):
        left, right = st.columns([1.05, 1.0], gap="large")
        with left:
            st.markdown("**Geometric adstock & half-life**")
            formula_box("A_t = x_t + λ · A_{t−1},   0 ≤ λ < 1\nhalf-life = ln(0.5) / ln(λ)   (λ > 0)")
            st.markdown("**Hill response, exact slope, and inflection**")
            formula_box(
                "f(x) = V_max · x^S / (x^S + K^S)\n"
                "df/dx = V_max·S·K^S·x^(S−1) / (x^S + K^S)^2\n"
                "x_inflect = K · [(S−1)/(S+1)]^(1/S)   (S > 1)"
            )
        with right:
            st.markdown(
                "An S-shaped Hill curve (**S > 1**) has an early convex region: the second $5k can add more than "
                "the first. Beyond the inflection point, marginal response falls. To turn marginal response into "
                "**marginal ROAS**, multiply the revenue value of one response point by df/dx and divide by the $5k unit cost."
            )
            assumptions(
                [
                    "All three built-in schedules spend 32 units = $160k.",
                    "Adstock is unnormalized; constant spend approaches x / (1 − λ) units of memory.",
                    "V_max = 100 is a response index here, not forecast dollar revenue.",
                    "Only response realized during weeks 1–16 is summed; zero initial adstock is assumed.",
                    "Marginal budget allocation across channels equalizes marginal return subject to budget and channel constraints.",
                ]
            )


# ---------------------------------------------------------------------------
# Lab 03 · Reach & frequency
# ---------------------------------------------------------------------------
def skew_description(heavy: int) -> str:
    if heavy == 0:
        return "Equal likelihood: every person has the same chance on each draw."
    if heavy < 40:
        return "Moderate concentration: heavy users attract noticeably more impressions."
    if heavy < 70:
        return "Strong concentration: a smaller group absorbs most delivery."
    return "Extreme concentration: a handful of heavy users dominates impression draws."


def render_reach_lab(rev: int) -> None:
    with st.container(border=True):
        controls_header(rev, "reach", "The same 100-person audience is reused when comparing capped and uncapped delivery.")
        c1, c2, c3 = st.columns([1.0, 1.15, 1.05])
        with c1:
            impressions = st.slider("Impression attempts", 20, 400, 100, 10, key=f"reach_imp_{rev}")
            st.caption("100 attempts per 100 people = 100 attempted GRPs before any cap loss.")
        with c2:
            heavy = st.slider("Heavy-user concentration", 0, 100, 30, 5, key=f"reach_heavy_{rev}")
            r_disp = dispersion_from_skew(heavy)
            st.caption(f"{skew_description(heavy)} Dispersion r = {r_disp:.2f}.")
        with c3:
            cap_on = st.toggle(
                "Apply frequency cap",
                value=False,
                key=f"reach_cap_on_{rev}",
                help="Redraw once among eligible people when the first draw hits someone at the cap; 15% of redirected attempts go unfilled.",
            )
            cap_limit = st.slider(
                "Cap / over-exposure threshold",
                2,
                10,
                4,
                1,
                key=f"reach_cap_n_{rev}",
                help="Active placement limit when the cap is on; visual wear-out threshold when it is off.",
            )

    weights = make_audience_weights(100, heavy, seed=123)
    active_cap = cap_limit if cap_on else None
    delivery = simulate_delivery(impressions, weights, cap_n=active_cap, seed=124, reference_cap=cap_limit)
    uncapped = simulate_delivery(impressions, weights, cap_n=None, seed=124, reference_cap=cap_limit)
    seen = delivery.seen
    unreached = 100 - delivery.reach
    max_seen = int(seen.max()) if len(seen) else 0
    reach_delta = delivery.reach - uncapped.reach

    cap_note = (
        f"{'+' if reach_delta >= 0 else ''}{reach_delta} people vs. uncapped ({uncapped.reach}%)"
        if cap_on
        else f"cap off · threshold >{cap_limit}×"
    )
    kpi_grid(
        [
            Kpi("Unique reach", f"{delivery.reach}%", f"{delivery.reach} of 100 people · {cap_note}", "blue"),
            Kpi("Average frequency", f"{delivery.avg_frequency:.2f}×", "placed impressions per reached person", "ink"),
            Kpi("Never reached", f"{unreached}", "people with 0 placed impressions", "slate"),
            Kpi(f"Above {cap_limit}× threshold", f"{delivery.over_cap}", "enforced at 0 when cap is active" if cap_on else "people at wear-out risk", "coral" if delivery.over_cap else "teal"),
            Kpi(
                "Unplaced attempts",
                f"{delivery.wasted}",
                f"{delivery.placed} placed of {delivery.attempted} attempted",
                "amber" if delivery.wasted else "teal",
            ),
        ]
    )

    map_col, dist_col = st.columns([1.12, 1.0], gap="medium")
    with map_col:
        with st.container(border=True):
            panel_header(
                "Audience map · 100 people",
                "Reached dots show exposure counts; pale dots were never reached. Hover for person ID.",
                kicker="Who receives delivery",
                tag=f"max {max_seen}×",
            )
            xs_grid = np.tile(np.arange(10), 10)
            ys_grid = np.repeat(np.arange(9, -1, -1), 10)
            waffle = go.Figure()
            categories = [
                ("Not reached", "#DFD9CD", lambda v: v == 0),
                (f"Seen 1–{cap_limit}×", "#8BB8F2", lambda v: 1 <= v <= cap_limit),
                (f"Over {cap_limit}×", "#E58A77", lambda v: v > cap_limit),
            ]
            for label, color, predicate in categories:
                indices = [i for i, value in enumerate(seen) if predicate(int(value))]
                waffle.add_trace(
                    go.Scatter(
                        x=xs_grid[indices],
                        y=ys_grid[indices],
                        mode="markers+text",
                        name=label,
                        marker=dict(size=24, color=color, line=dict(color="#FFFFFF", width=1.5), symbol="circle"),
                        text=[str(int(seen[i])) if seen[i] > 0 else "" for i in indices],
                        textfont=dict(color=PALETTE["ink"], size=8),
                        customdata=[[i + 1, int(seen[i]), label] for i in indices],
                        hovertemplate="Person %{customdata[0]}<br>Placed exposures: %{customdata[1]}<br>%{customdata[2]}<extra></extra>",
                    )
                )
            style_figure(waffle, height=395, show_legend=True, margin=dict(l=12, r=12, t=32, b=14))
            waffle.update_xaxes(visible=False, range=[-0.75, 9.75], fixedrange=True)
            waffle.update_yaxes(visible=False, range=[-0.75, 9.75], scaleanchor="x", scaleratio=1, fixedrange=True)
            render_chart(
                waffle,
                key=f"reach_waffle_{rev}",
                alt=f"10 by 10 audience map: {delivery.reach} people reached, {unreached} unreached, and {delivery.over_cap} above {cap_limit} exposures.",
            )

    with dist_col:
        with st.container(border=True):
            panel_header(
                "Exposure distribution",
                "A tall bar at zero is missed audience; the right tail is repeated frequency.",
                kicker="How often people see it",
                tag=f"{delivery.placed} placed",
            )
            max_show = 12
            bucket_labels = [str(k) for k in range(max_show)] + [f"{max_show}+"]
            counts = [int(np.sum(seen == k)) for k in range(max_show)] + [int(np.sum(seen >= max_show))]
            bar_colors = [
                "#CFC8BA" if k == 0 else (PALETTE["coral"] if k > cap_limit else PALETTE["blue"])
                for k in range(max_show + 1)
            ]
            hist = go.Figure(
                go.Bar(
                    x=bucket_labels,
                    y=counts,
                    marker_color=bar_colors,
                    text=[str(c) if c > 0 else "" for c in counts],
                    textposition="outside",
                    textfont=dict(size=10, color=PALETTE["muted"]),
                    customdata=bucket_labels,
                    hovertemplate="%{customdata} placed exposures<br>%{y} people<extra></extra>",
                )
            )
            style_figure(hist, height=395, x_title="Placed impressions per person", y_title="People", show_legend=False, margin=dict(l=44, r=16, t=24, b=46))
            hist.update_xaxes(type="category", categoryorder="array", categoryarray=bucket_labels)
            hist.update_yaxes(range=[0, max(counts) * 1.18 + 1], dtick=10 if max(counts) >= 30 else None)
            render_chart(
                hist,
                key=f"reach_hist_{rev}",
                alt=f"Histogram of placed exposures per person; {unreached} people have zero exposures and the largest group has {max(counts)} people.",
            )

    with st.container(border=True):
        panel_header(
            "Reach curve · concentration vs. capping",
            "Simulation curves use the exact same audience weights at every point; x-axis counts attempts, including unplaced cap attempts.",
            kicker="Diminishing incremental reach",
            tag=f"seeded audience · r={r_disp:.2f}",
        )
        points = tuple(int(v) for v in np.arange(0, 401, 10))
        imp_arr = np.array(points, dtype=float)
        weights_key = tuple(float(v) for v in weights)
        uncapped_curve = cached_reach_curve(points, weights_key, None, 124)
        equal_random = (1.0 - np.exp(-imp_arr / 100.0)) * 100.0
        nb_curve = theoretical_reach_pct(imp_arr, audience=100, heavy=heavy)

        curve = go.Figure()
        curve.add_trace(
            go.Scatter(
                x=imp_arr,
                y=equal_random,
                mode="lines",
                name="Equal-likelihood random (Poisson)",
                line=dict(color="#9AA3AE", width=1.8, dash="dot"),
                hovertemplate="%{x:.0f} attempts → %{y:.1f}% reach<extra>Equal-likelihood Poisson</extra>",
            )
        )
        if heavy > 0:
            curve.add_trace(
                go.Scatter(
                    x=imp_arr,
                    y=nb_curve,
                    mode="lines",
                    name="Uncapped NB expectation",
                    line=dict(color=PALETTE["coral"], width=1.8, dash="dash"),
                    hovertemplate="%{x:.0f} attempts → %{y:.1f}% reach<extra>Negative binomial</extra>",
                )
            )
        if cap_on:
            capped_curve = cached_reach_curve(points, weights_key, cap_limit, 124)
            curve.add_trace(
                go.Scatter(
                    x=imp_arr,
                    y=uncapped_curve,
                    mode="lines",
                    name="Same audience · uncapped",
                    line=dict(color=PALETTE["slate"], width=2.2, dash="dash"),
                    hovertemplate="%{x:.0f} attempts → %{y:.0f}% reach<extra>Uncapped simulation</extra>",
                )
            )
            curve.add_trace(
                go.Scatter(
                    x=imp_arr,
                    y=capped_curve,
                    mode="lines",
                    name=f"Same audience · cap ≤{cap_limit}×",
                    line=dict(color=PALETTE["teal"], width=3),
                    fill="tonexty",
                    fillcolor="rgba(15, 118, 110, 0.08)",
                    hovertemplate="%{x:.0f} attempts → %{y:.0f}% reach<extra>Capped simulation</extra>",
                )
            )
            current_y: float = float(delivery.reach)
            current_label = f"Capped result: {delivery.reach}%"
        else:
            curve.add_trace(
                go.Scatter(
                    x=imp_arr,
                    y=uncapped_curve,
                    mode="lines",
                    name="Simulated audience · uncapped",
                    line=dict(color=PALETTE["blue"], width=3),
                    hovertemplate="%{x:.0f} attempts → %{y:.0f}% reach<extra>Uncapped simulation</extra>",
                )
            )
            current_y = float(delivery.reach)
            current_label = f"Current result: {delivery.reach}%"
        curve.add_trace(
            go.Scatter(
                x=[impressions],
                y=[current_y],
                mode="markers",
                name=current_label,
                marker=dict(size=11, color=PALETTE["ink"], line=dict(color="#FFFFFF", width=2)),
                hovertemplate=f"{impressions} attempts<br>{delivery.reach}% reach<br>{delivery.wasted} unplaced<extra></extra>",
            )
        )
        style_figure(curve, height=330, x_title="Impression attempts", y_title="Reach (% of 100 people)", margin=dict(l=46, r=18, t=34, b=46))
        curve.update_xaxes(range=[0, 400], dtick=50)
        curve.update_yaxes(range=[0, 103], dtick=20)
        render_chart(
            curve,
            key=f"reach_curve_{rev}",
            alt=f"Reach curve from 0 to 400 impression attempts. Current reach is {delivery.reach}% at {impressions} attempts; capped reach is compared with uncapped delivery when the cap is enabled.",
        )

    if cap_on:
        placed_share = delivery.placed / delivery.attempted if delivery.attempted else 0.0
        insight(
            f"Cap ≤{cap_limit}× changes reach from {uncapped.reach}% to {delivery.reach}% ({reach_delta:+d} people)",
            f"<strong>{delivery.placed}</strong> of {delivery.attempted} attempts were placed ({fmt_pct(placed_share, 0)}); <strong>{delivery.wasted}</strong> went unfilled under the redirect-friction heuristic. Nobody exceeds {cap_limit} placed exposures. In real buying, judge whether broader reach justifies higher effective cost per placed impression.",
            tone="good" if reach_delta > 0 else "info",
            symbol="✓" if reach_delta > 0 else "i",
        )
    elif delivery.over_cap >= 5:
        insight(
            f"Frequency is piling up: {delivery.over_cap} people exceed {cap_limit}× while {unreached} see nothing",
            f"The heaviest person received <strong>{max_seen} impressions</strong>. Delivered GRPs = {delivery.reach}% × {delivery.avg_frequency:.2f} = <strong>{delivery.placed:.0f}</strong>. Turn on the cap to compare this exact audience with and without redirection.",
            tone="warn",
            symbol="!",
        )
    else:
        insight(
            "Random delivery is not even delivery",
            f"At {impressions} attempts, <strong>{unreached} people</strong> remain unreached while the heaviest user has <strong>{max_seen}</strong>. Equal-likelihood Poisson delivery reaches about 63% at 100 attempts; deterministic round-robin would reach 100%, which ad auctions cannot guarantee.",
            tone="info",
            symbol="i",
        )

    with st.expander("Under the hood · formulas & assumptions"):
        left, right = st.columns([1.05, 1.0], gap="large")
        with left:
            st.markdown("**Reach, frequency, and GRPs**")
            formula_box("Delivered GRPs = Reach% × Avg frequency\nAvg frequency = placed / reached people")
            st.markdown("**Negative-binomial zero-exposure probability**")
            formula_box(
                "μ = delivered impressions / audience\n"
                "p = r / (r + μ)\n"
                "P(X = 0) = p^r     →     Reach = 1 − P(X = 0)\n"
                "Poisson limit (r → ∞): P(X = 0) = exp(−μ)"
            )
        with right:
            st.markdown(
                "Smaller **r** means more over-dispersion: heavy users receive far more than average. "
                "The waffle simulation draws persistent Gamma attention weights for 100 people; the smooth NB curve is its "
                "large-population analytical counterpart."
            )
            assumptions(
                [
                    "Audience weights stay fixed across impression levels so curves are cumulative and comparable.",
                    "Cap rule: if the first weighted draw hits a capped person, redraw once from eligible people using their relative weights.",
                    "15% of redirected attempts go unfilled as an explicit toy model of auction friction—not a universal industry constant.",
                    "With cap off, GRP identity uses placed impressions (= attempts); with cap on, it uses placed impressions, excluding unplaced attempts.",
                    "Poisson describes equal-likelihood random draws (~63.2% reach at mean 1), not deterministic round-robin delivery (100% at 100 ads).",
                ]
            )


# ---------------------------------------------------------------------------
# Lab 04 · Incrementality / holdout
# ---------------------------------------------------------------------------
def render_incrementality_lab(rev: int) -> None:
    with st.container(border=True):
        controls_header(rev, "incrementality", "Randomization separates baseline demand from conversions caused by exposure.")
        c1, c2, c3 = st.columns(3)
        with c1:
            audience = st.slider("Eligible audience", 1_000, 200_000, 20_000, 1_000, format="%d", key=f"inc_aud_{rev}")
            holdout_pct = st.slider("Holdout share", 5, 50, 10, 5, format="%d%%", key=f"inc_hold_{rev}") / 100.0
        with c2:
            baseline = st.slider(
                "Baseline conversion rate",
                0.1,
                15.0,
                3.0,
                0.1,
                format="%.1f%%",
                key=f"inc_base_{rev}",
                help="Purchase rate without the campaign, common to both randomized groups.",
            ) / 100.0
            lift_pp = st.slider(
                "True causal lift",
                0.0,
                5.0,
                0.5,
                0.1,
                format="%.1f pp",
                key=f"inc_lift_{rev}",
            ) / 100.0
        with c3:
            aov = st.slider("Average order value", 10, 500, 60, 5, format="$%d", key=f"inc_aov_{rev}")
            spend = st.slider("Campaign spend", 500, 100_000, 10_000, 500, format="$%d", key=f"inc_spend_{rev}")

        st.divider()
        m1, m2, m3 = st.columns([1.35, 1.0, 1.1], vertical_alignment="center")
        with m1:
            mode = st.radio(
                "Data shown",
                options=["Expected rates", "Simulate one experiment"],
                horizontal=True,
                key=f"inc_mode_{rev}",
            )
        with m2:
            margin_pct = st.slider(
                "Gross margin",
                20,
                100,
                60,
                5,
                format="%d%%",
                key=f"inc_margin_{rev}",
                help="Contribution kept after variable costs. 60% margin requires 1.67× ROAS to break even; 100% evaluates revenue payback.",
            )
        is_simulated = mode == "Simulate one experiment"
        seed_key = f"inc_seed_{rev}"
        with m3:
            seed_col, draw_col = st.columns([1.1, 1.0], vertical_alignment="bottom")
            with seed_col:
                seed = st.number_input("Random seed", min_value=0, value=7, step=1, key=seed_key, disabled=not is_simulated)
            with draw_col:
                st.button(
                    "New draw",
                    **icon_kwargs("refresh"),
                    key=f"inc_draw_{rev}",
                    on_click=bump_seed,
                    args=(seed_key,),
                    disabled=not is_simulated,
                )

    n_holdout = max(1, int(round(audience * holdout_pct)))
    n_exposed = max(1, audience - n_holdout)
    p_exposed = min(0.999, baseline + lift_pp)
    if is_simulated:
        rng = np.random.default_rng(int(seed))
        conv_holdout = int(rng.binomial(n_holdout, baseline))
        conv_exposed = int(rng.binomial(n_exposed, p_exposed))
        rate_holdout = conv_holdout / n_holdout
        rate_exposed = conv_exposed / n_exposed
    else:
        rate_holdout = baseline
        rate_exposed = p_exposed

    margin = margin_pct / 100.0
    result = holdout_analysis(
        n_exposed,
        n_holdout,
        rate_exposed,
        rate_holdout,
        float(aov),
        float(spend),
        gross_margin=margin,
    )
    true_i_roas = lift_pp * n_exposed * aov / spend
    break_even_roas = 1.0 / margin
    non_incremental_text = (
        f"{fmt_pct(result.non_incremental_share, 0)} non-incremental · holdout {fmt_pct(rate_holdout, 2)}"
        if result.non_incremental_share is not None
        else f"0 exposed conversions · holdout {fmt_pct(rate_holdout, 2)}"
    )
    pays_back_point = result.incremental_contribution >= spend
    pays_back_ci = result.ci_low_contribution >= spend
    economics_name = "revenue" if margin_pct == 100 else "contribution"

    kpi_grid(
        [
            Kpi("Platform reported", fmt_count(result.reported_conversions), f"ROAS {result.reported_roas:.2f}× · {n_exposed:,} exposed", "amber"),
            Kpi("Would buy anyway (scaled)", fmt_count(result.baseline_conversions), non_incremental_text, "slate"),
            Kpi(
                "Incremental conversions",
                fmt_count(result.incremental_conversions),
                f"{fmt_pp(result.incremental_rate * 100, 2)} · CI [{result.ci_low_rate * 100:+.2f}, {result.ci_high_rate * 100:+.2f}] pp",
                "teal" if result.incremental_conversions >= 0 else "coral",
            ),
            Kpi(
                "Incremental ROAS",
                f"{result.i_roas:.2f}×",
                f"{economics_name.capitalize()} return {result.contribution_roas:.2f}× · break-even {break_even_roas:.2f}×",
                "teal" if pays_back_point else "coral",
            ),
        ]
    )
    full_margin_note = (
        " At 100% gross margin (zero variable cost in this toy model), incremental revenue equals incremental contribution and break-even iROAS is 1.00×."
        if margin_pct == 100
        else f" Contribution keeps {margin_pct}% of incremental revenue; break-even iROAS is {break_even_roas:.2f}×."
    )
    st.caption(
        f"Split: {n_exposed:,} exposed · {n_holdout:,} holdout ({holdout_pct * 100:.0f}%). "
        f"95% Newcombe interval for incremental {economics_name}: {fmt_money(result.ci_low_contribution)} to {fmt_money(result.ci_high_contribution)}."
        f"{full_margin_note}"
    )

    conv_col, econ_col = st.columns(2, gap="medium")
    with conv_col:
        with st.container(border=True):
            panel_header(
                "Attribution vs. causal conversions",
                "Counterfactual scales the holdout rate to the exposed audience. Negative estimates remain visible.",
                kicker="Conversion decomposition",
                tag=f"nE={n_exposed:,}",
            )
            inc_low = result.ci_low_rate * n_exposed
            inc_high = result.ci_high_rate * n_exposed
            conv_fig = go.Figure()
            conv_fig.add_trace(
                go.Bar(
                    x=["Platform reported", "Counterfactual (no ad)", "Incremental estimate"],
                    y=[result.reported_conversions, result.baseline_conversions, result.incremental_conversions],
                    marker_color=[PALETTE["sun"], "#B9B2A6", PALETTE["teal"] if result.incremental_conversions >= 0 else PALETTE["coral"]],
                    error_y=dict(
                        type="data",
                        symmetric=False,
                        array=[0.0, 0.0, max(0.0, inc_high - result.incremental_conversions)],
                        arrayminus=[0.0, 0.0, max(0.0, result.incremental_conversions - inc_low)],
                        color=PALETTE["ink"],
                        thickness=1.5,
                        width=6,
                    ),
                    customdata=[
                        ["All conversions in exposed group", "—"],
                        ["Holdout rate × exposed audience", "—"],
                        ["(Exposed rate − holdout rate) × exposed", f"95% CI {inc_low:,.0f} to {inc_high:,.0f}"],
                    ],
                    hovertemplate="%{x}<br>%{y:,.1f} conversions<br>%{customdata[0]}<br>%{customdata[1]}<extra></extra>",
                )
            )
            style_figure(conv_fig, height=340, y_title="Conversions (exposed-group scale)", show_legend=False, margin=dict(l=48, r=16, t=20, b=58))
            conv_low = min(0.0, inc_low * 1.2 - 1.0)
            conv_high = max(result.reported_conversions, inc_high) * 1.18 + 1.0
            conv_fig.update_yaxes(range=[conv_low, conv_high], zeroline=True)
            render_chart(
                conv_fig,
                key=f"inc_conversions_{rev}",
                alt=f"Platform reports {result.reported_conversions:.0f} conversions; scaled counterfactual is {result.baseline_conversions:.0f}; incremental estimate is {result.incremental_conversions:.0f} with 95% interval {inc_low:.0f} to {inc_high:.0f}.",
            )

    with econ_col:
        with st.container(border=True):
            payback_subtitle = (
                "At 100% margin there are no variable costs in this toy model: contribution = incremental revenue. Error bars are 95% CIs."
                if margin_pct == 100
                else f"Contribution = incremental revenue × {margin_pct}% margin. Error bars show 95% intervals; dashed line is spend."
            )
            panel_header(
                "Revenue, contribution, and spend",
                payback_subtitle,
                kicker="Payback view",
                tag=f"margin {margin_pct}%",
            )
            rev_err_up = max(0.0, result.ci_high_revenue - result.incremental_revenue)
            rev_err_down = max(0.0, result.incremental_revenue - result.ci_low_revenue)
            con_err_up = max(0.0, result.ci_high_contribution - result.incremental_contribution)
            con_err_down = max(0.0, result.incremental_contribution - result.ci_low_contribution)
            econ_fig = go.Figure()
            econ_fig.add_trace(
                go.Bar(
                    x=["Reported revenue", "Incremental revenue", "Contribution (= revenue)" if margin_pct == 100 else "Incremental contribution"],
                    y=[result.reported_revenue, result.incremental_revenue, result.incremental_contribution],
                    showlegend=False,
                    marker_color=[
                        PALETTE["sun"],
                        PALETTE["teal"] if result.incremental_revenue >= 0 else PALETTE["coral"],
                        PALETTE["blue"] if result.incremental_contribution >= 0 else PALETTE["coral"],
                    ],
                    error_y=dict(
                        type="data",
                        symmetric=False,
                        array=[0.0, rev_err_up, con_err_up],
                        arrayminus=[0.0, rev_err_down, con_err_down],
                        color=PALETTE["ink"],
                        thickness=1.5,
                        width=6,
                    ),
                    customdata=[
                        ["All exposed conversions × AOV"],
                        ["Incremental conversions × AOV"],
                        [
                            "Incremental revenue × 100% margin = incremental revenue (no variable cost)"
                            if margin_pct == 100
                            else f"Incremental revenue × {margin_pct}% margin"
                        ],
                    ],
                    hovertemplate="%{x}<br>$%{y:,.0f}<br>%{customdata[0]}<extra></extra>",
                )
            )
            econ_fig.add_hline(y=spend, line=dict(color=PALETTE["coral"], width=2, dash="dash"))
            econ_fig.add_trace(
                go.Scatter(
                    x=[None],
                    y=[None],
                    mode="lines",
                    name=f"Campaign spend · {fmt_money(spend)}",
                    line=dict(color=PALETTE["coral"], width=2, dash="dash"),
                    hoverinfo="skip",
                )
            )
            style_figure(econ_fig, height=340, y_title="USD (shared currency scale)", show_legend=True, margin=dict(l=54, r=16, t=34, b=58))
            econ_low = min(0.0, result.ci_low_revenue * 1.2, result.ci_low_contribution * 1.2) - 100.0
            econ_high = max(float(spend), result.reported_revenue, result.ci_high_revenue) * 1.18
            econ_fig.update_yaxes(range=[econ_low, econ_high], tickformat="$~s", zeroline=True)
            render_chart(
                econ_fig,
                key=f"inc_economics_{rev}",
                alt=f"Reported revenue {fmt_money(result.reported_revenue)}, incremental revenue {fmt_money(result.incremental_revenue)}, incremental {economics_name} {fmt_money(result.incremental_contribution)} with 95% interval {fmt_money(result.ci_low_contribution)} to {fmt_money(result.ci_high_contribution)}, compared with spend {fmt_money(spend)}.",
            )

    share_text = fmt_pct(result.non_incremental_share, 0) if result.non_incremental_share is not None else "—"
    if result.incremental_conversions < 0:
        insight(
            "Holdout converted higher in this draw—sampling noise can push lift below zero",
            f"Exposed rate {fmt_pct(rate_exposed, 2)} vs. holdout {fmt_pct(rate_holdout, 2)} gives <strong>{fmt_count(result.incremental_conversions)}</strong> incremental conversions and <strong>{result.i_roas:.2f}× iROAS</strong>. The true lift is {fmt_pp(lift_pp * 100, 2)} (true iROAS {true_i_roas:.2f}×). Small holdouts and low baseline rates produce wide intervals.",
            tone="warn",
            symbol="!",
        )
    elif not pays_back_point:
        if result.reported_roas >= break_even_roas:
            miss_title = (
                f"Reported ROAS ({result.reported_roas:.2f}×) clears {break_even_roas:.2f}× break-even, "
                f"but incremental {economics_name} does not"
            )
        elif result.reported_roas >= 1.0:
            miss_title = (
                f"Reported ROAS ({result.reported_roas:.2f}×) recoups ad spend on paper but misses "
                f"{break_even_roas:.2f}× margin break-even; incremental return is lower still"
            )
        else:
            miss_title = (
                f"Neither reported ROAS ({result.reported_roas:.2f}×) nor incremental {economics_name} covers spend"
            )
        insight(
            miss_title,
            f"An estimated <strong>{share_text}</strong> of reported conversions reflect baseline demand. Incremental {economics_name} is <strong>{fmt_money(result.incremental_contribution)}</strong> against {fmt_money(spend)} spend (<strong>{fmt_money(result.incremental_profit)}</strong> after spend); return is {result.contribution_roas:.2f}× versus {break_even_roas:.2f}× break-even.",
            tone="warn",
            symbol="!",
        )
    elif pays_back_ci:
        insight(
            f"Incremental {economics_name} clears spend across the entire 95% interval",
            f"Point estimate: <strong>{fmt_money(result.incremental_contribution)}</strong> generated vs. {fmt_money(spend)} spent (<strong>+{fmt_money(result.incremental_profit).lstrip('+')}</strong> net). Even the interval low ({fmt_money(result.ci_low_contribution)}) covers spend. Platform ROAS ({result.reported_roas:.2f}×) still includes {share_text} baseline conversions.",
            tone="good",
            symbol="✓",
        )
    else:
        insight(
            f"Point estimate pays back, but the 95% interval still crosses break-even",
            f"Incremental {economics_name} is <strong>{fmt_money(result.incremental_contribution)}</strong> vs. {fmt_money(spend)} spend ({fmt_money(result.incremental_profit)} net), yet the 95% interval runs from <strong>{fmt_money(result.ci_low_contribution)}</strong> to <strong>{fmt_money(result.ci_high_contribution)}</strong>. Treat this as promising rather than conclusive; a larger holdout narrows uncertainty.",
            tone="amber",
            symbol="↗",
        )

    with st.container(border=True):
        panel_header(
            "Why platform ROAS rises with baseline intent while causal iROAS stays flat",
            "Both curves use expected values at fixed true lift. In simulation mode, the diamond shows your current noisy iROAS estimate separately.",
            kicker="Selection-bias sensitivity",
            tag=f"true iROAS {true_i_roas:.2f}×",
        )
        baselines = np.linspace(0.001, max(0.15, baseline * 2.0), 100)
        reported_curve = (baselines + lift_pp) * n_exposed * aov / spend
        truth_curve = np.full_like(baselines, true_i_roas)
        sens = go.Figure()
        sens.add_trace(
            go.Scatter(
                x=baselines * 100,
                y=reported_curve,
                mode="lines",
                name="Expected platform-reported ROAS",
                line=dict(color=PALETTE["amber"], width=3),
                hovertemplate="Baseline %{x:.2f}%<br>Reported ROAS %{y:.2f}×<extra></extra>",
            )
        )
        sens.add_trace(
            go.Scatter(
                x=baselines * 100,
                y=truth_curve,
                mode="lines",
                name="True causal iROAS (fixed lift)",
                line=dict(color=PALETTE["teal"], width=3),
                hovertemplate="Baseline %{x:.2f}%<br>True iROAS %{y:.2f}×<extra></extra>",
            )
        )
        if is_simulated:
            sens.add_trace(
                go.Scatter(
                    x=[baseline * 100],
                    y=[result.i_roas],
                    mode="markers",
                    name="Current simulated iROAS",
                    marker=dict(size=11, symbol="diamond", color=PALETTE["purple"], line=dict(color="#FFFFFF", width=1.5)),
                    hovertemplate=f"Observed iROAS {result.i_roas:.2f}× (noisy)<extra></extra>",
                )
            )
        sens.add_hline(y=break_even_roas, line=dict(color=PALETTE["coral"], width=1.8, dash="dash"))
        sens.add_trace(
            go.Scatter(
                x=[None],
                y=[None],
                mode="lines",
                name=f"Break-even {break_even_roas:.2f}× ({margin_pct}% margin)",
                line=dict(color=PALETTE["coral"], width=1.8, dash="dash"),
                hoverinfo="skip",
            )
        )
        sens.add_vline(
            x=baseline * 100,
            line=dict(color=PALETTE["ink"], width=1.3, dash="dot"),
            annotation_text="Your baseline",
            annotation_position="top left",
            annotation_yshift=-4,
            annotation_bgcolor="rgba(246, 244, 239, 0.9)",
            annotation_font=dict(color=PALETTE["ink"], size=10),
        )
        style_figure(sens, height=340, x_title="Baseline conversion rate (%) · would buy without ad", y_title="ROAS (revenue / spend)", margin=dict(l=48, r=20, t=58, b=48))
        sens.update_yaxes(rangemode="tozero", ticksuffix="×")
        render_chart(
            sens,
            key=f"inc_sensitivity_{rev}",
            alt=f"Expected reported ROAS rises linearly with baseline conversion rate while true causal iROAS remains {true_i_roas:.2f} times; break-even ROAS at {margin_pct}% gross margin is {break_even_roas:.2f} times.",
        )

    with st.expander("Under the hood · formulas & assumptions"):
        left, right = st.columns([1.05, 1.0], gap="large")
        with left:
            st.markdown("**Difference-in-rates holdout estimator**")
            formula_box(
                "lift = p̂_E − p̂_H\n"
                "incremental conversions = lift × N_E\n"
                "iROAS = (incremental conversions × AOV) / Spend\n"
                "contribution = incremental conversions × AOV × margin\n"
                "net contribution = contribution − Spend"
            )
            st.markdown("**Break-even in ROAS units**")
            formula_box("Break-even ROAS = 1 / gross margin\n(e.g. 60% margin → 1 / 0.60 = 1.67× ROAS)")
        with right:
            st.markdown(
                "Random assignment makes the holdout conversion rate an estimate of what the exposed group would have done "
                "**in aggregate** without ads. It does not identify which individual exposed buyers were persuaded."
            )
            assumptions(
                [
                    "Intent-to-treat groups are randomized and comparable; no spillover between exposed and holdout users.",
                    "Incremental impact scales p̂_E − p̂_H to the exposed population N_E; unequal arm sizes are handled correctly.",
                    "Intervals are 95% Newcombe score intervals transformed by N_E × AOV (and margin), preserving negative bounds.",
                    "AOV and gross margin are treated as constant; fixed costs, long-term LTV, and incrementality beyond the window are excluded.",
                    "Expected sensitivity curves separate known data-generating truth from one simulated estimate.",
                ]
            )


def main() -> None:
    inject_styles()
    brand_bar()
    active = lab_navigation()
    rev = revision(active.id)
    render_sidebar(active, rev)
    lab_hero(active, rev)

    renderers = {
        "ab": render_ab_lab,
        "mmm": render_mmm_lab,
        "reach": render_reach_lab,
        "incrementality": render_incrementality_lab,
    }
    renderers[active.id](rev)
    lab_pager(active)
    footer()


if __name__ == "__main__":
    main()
