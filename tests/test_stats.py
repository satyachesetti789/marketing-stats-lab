"""SciPy cross-checks and invariants for the pure SignalLab calculation layer."""

from __future__ import annotations

import math

import numpy as np
import pytest
from scipy import stats

from signallab.stats import (
    AB_PRESETS,
    AD_PLANS,
    PLAN_TOTAL_UNITS,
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
    score_difference_interval,
    simulate_ab_counts,
    simulate_delivery,
    summarize_ab_runs,
    theoretical_reach_pct,
    two_sided_normal_p,
    wilson_interval,
)


# ---------------------------------------------------------------------------
# A/B inference & design
# ---------------------------------------------------------------------------
def test_normal_tail_survives_far_into_extreme_tail() -> None:
    expected = 2.0 * stats.norm.sf(8.0)
    assert two_sided_normal_p(8.0) == pytest.approx(expected, rel=1e-14)
    assert 0.0 < two_sided_normal_p(8.0) < 2e-15


@pytest.mark.parametrize("k,n,conf", [(0, 50, 0.95), (1, 40, 0.90), (17, 120, 0.95), (80, 80, 0.99)])
def test_wilson_interval_matches_scipy_binomtest(k: int, n: int, conf: float) -> None:
    z_crit = float(stats.norm.ppf(0.5 + conf / 2.0))
    low, high = wilson_interval(k / n, n, z_crit)
    ref = stats.binomtest(k, n).proportion_ci(confidence_level=conf, method="wilson")
    assert low == pytest.approx(ref.low, abs=1e-12)
    assert high == pytest.approx(ref.high, abs=1e-12)
    assert 0.0 <= low <= k / n <= high <= 1.0


def test_newcombe_interval_is_non_degenerate_at_boundary_counts() -> None:
    z_crit = float(stats.norm.ppf(0.975))
    for p_a, p_b in [(0.0, 0.0), (1.0, 1.0), (0.0, 1.0)]:
        low, high = score_difference_interval(p_a, p_b, 25, 25, z_crit)
        assert -1.0 <= low <= (p_b - p_a) <= high <= 1.0
        if p_a == p_b:
            assert high - low > 0.05  # unlike Wald, boundary intervals do not collapse

    narrow = score_difference_interval(0.0, 0.0, 2_500, 2_500, z_crit)
    wide = score_difference_interval(0.0, 0.0, 25, 25, z_crit)
    narrow_w = narrow[1] - narrow[0]
    wide_w = wide[1] - wide[0]
    # At the p = 0 boundary Wilson width scales roughly as z^2 / n (with 1 + z^2/n correction).
    assert wide_w / 120.0 < narrow_w < wide_w / 80.0


def test_ab_inference_matches_pooled_normal_calculation() -> None:
    n, c_a, c_b = 3_500, 122, 156
    res = ab_inference(n, c_a, c_b, alpha=0.05)
    p_pool = (c_a + c_b) / (2 * n)
    se = math.sqrt(p_pool * (1 - p_pool) * 2 / n)
    z = (c_b / n - c_a / n) / se
    assert res.z == pytest.approx(z, abs=1e-12)
    assert res.p_value == pytest.approx(2 * stats.norm.sf(abs(z)), rel=1e-12)
    assert res.p_value == pytest.approx(0.03744, abs=5e-6)
    assert res.significant is True
    assert res.lift_rel == pytest.approx((c_b - c_a) / c_a)
    assert res.ci_low < res.lift_abs < res.ci_high


def test_ab_inference_zero_control_and_degenerate_samples_have_no_nan() -> None:
    zero_control = ab_inference(100, 0, 3)
    assert zero_control.lift_rel is None
    assert all(math.isfinite(v) for v in (zero_control.z, zero_control.p_value, zero_control.ci_low, zero_control.ci_high))

    all_zero = ab_inference(100, 0, 0)
    all_one = ab_inference(100, 100, 100)
    for res in (all_zero, all_one):
        assert res.z == 0.0
        assert res.p_value == 1.0
        assert not res.significant
        assert res.ci_high > res.ci_low


def test_ab_inference_confidence_level_tracks_alpha() -> None:
    loose = ab_inference(1_000, 40, 56, alpha=0.10)
    strict = ab_inference(1_000, 40, 56, alpha=0.01)
    assert (strict.ci_high - strict.ci_low) > (loose.ci_high - loose.ci_low)
    assert 0.01 < strict.p_value < 0.10
    assert loose.significant and not strict.significant


@pytest.mark.parametrize(
    "args",
    [(0, 0, 0), (10, -1, 2), (10, 2, 11), (10, 0, 0, 0.0), (10, 0, 0, 1.0)],
)
def test_ab_inference_rejects_invalid_inputs(args: tuple) -> None:
    with pytest.raises(ValueError):
        ab_inference(*args)


def test_ab_design_uses_planning_rates_and_meets_target_power() -> None:
    design = ab_design(3_500, 0.04, 0.046)
    assert design.power == pytest.approx(0.2356, abs=5e-4)
    assert design.n_required == 17_943
    assert ab_design(design.n_required, 0.04, 0.046).power >= 0.80
    assert design.mde_abs == pytest.approx(0.0131, abs=5e-4)
    assert design.mde_rel == pytest.approx(design.mde_abs / 0.04)

    symmetric = ab_design(3_500, 0.046, 0.04)
    assert symmetric.power == pytest.approx(design.power, abs=1e-12)
    assert symmetric.n_required == design.n_required


@pytest.mark.parametrize("p_a,rel,alpha", [(0.01, 0.10, 0.05), (0.03, 0.08, 0.05), (0.04, 0.15, 0.01), (0.12, 0.25, 0.10)])
def test_ab_design_required_n_achieves_target_power(p_a: float, rel: float, alpha: float) -> None:
    p_b = p_a * (1 + rel)
    initial = ab_design(500, p_a, p_b, alpha=alpha)
    assert initial.n_required is not None
    assert ab_design(initial.n_required, p_a, p_b, alpha=alpha).power >= 0.80
    if initial.n_required > 5:
        assert ab_design(initial.n_required - 1, p_a, p_b, alpha=alpha).power < 0.80 + 2e-3


def test_ab_design_aa_has_alpha_power_and_no_required_sample_size() -> None:
    aa = ab_design(3_500, 0.04, 0.04, alpha=0.05)
    assert aa.power == pytest.approx(0.05)
    assert aa.n_required is None
    assert math.isfinite(aa.mde_abs) and aa.mde_abs > 0


def test_ab_design_monotonicity_in_n_and_alpha() -> None:
    small = ab_design(1_000, 0.04, 0.05)
    large = ab_design(10_000, 0.04, 0.05)
    strict = ab_design(1_000, 0.04, 0.05, alpha=0.01)
    assert large.power > small.power
    assert large.mde_abs < small.mde_abs
    assert strict.power < small.power
    assert strict.n_required > small.n_required


def test_simulate_ab_counts_is_seeded_and_chunking_preserves_distribution() -> None:
    full = simulate_ab_counts(50, 0.04, 0.05, runs=4_000, seed=19)
    repeat = simulate_ab_counts(50, 0.04, 0.05, runs=4_000, seed=19)
    chunked = simulate_ab_counts(50, 0.04, 0.05, runs=4_000, seed=19, max_draws_per_chunk=7 * 50)
    chunked_repeat = simulate_ab_counts(50, 0.04, 0.05, runs=4_000, seed=19, max_draws_per_chunk=7 * 50)
    np.testing.assert_array_equal(full[0], repeat[0])
    np.testing.assert_array_equal(chunked[0], chunked_repeat[0])
    np.testing.assert_array_equal(chunked[1], chunked_repeat[1])
    for conv_a, conv_b in (full, chunked):
        assert np.all((0 <= conv_a) & (conv_a <= 50))
        assert np.all((0 <= conv_b) & (conv_b <= 50))
        assert float(conv_a.mean()) == pytest.approx(50 * 0.04, abs=0.12)
        assert float(conv_b.mean()) == pytest.approx(50 * 0.05, abs=0.12)


def test_repeated_ab_runs_recover_false_positive_rate_and_power() -> None:
    aa = summarize_ab_runs(2_000, *simulate_ab_counts(2_000, 0.04, 0.04, runs=4_000, seed=11), alpha=0.05)
    fpr = float(np.mean(aa[1] < 0.05))
    assert 0.03 < fpr < 0.07
    assert np.all(np.isfinite(aa[1]))

    diff_pp, pvals = summarize_ab_runs(3_500, *simulate_ab_counts(3_500, 0.04, 0.046, runs=4_000, seed=12), alpha=0.05)
    empirical_power = float(np.mean((pvals < 0.05) & (diff_pp > 0)))
    planned_power = ab_design(3_500, 0.04, 0.046).power
    assert empirical_power == pytest.approx(planned_power, abs=0.03)


def test_summarize_ab_runs_handles_zero_pooled_rate_and_bad_shapes() -> None:
    diff_pp, pvals = summarize_ab_runs(10, np.array([0, 0]), np.array([0, 10]), alpha=0.05)
    assert pvals[0] == 1.0 and diff_pp[0] == 0.0
    assert pvals[1] < 0.05 and diff_pp[1] == pytest.approx(100.0)
    with pytest.raises(ValueError):
        summarize_ab_runs(10, np.array([0, 1]), np.array([0]), alpha=0.05)
    with pytest.raises(ValueError):
        simulate_ab_counts(10, -0.1, 0.2, runs=5, seed=0)


def test_ab_presets_have_coherent_rates_and_aa_null() -> None:
    ids = [p.id for p in AB_PRESETS]
    assert len(ids) == len(set(ids))
    for preset in AB_PRESETS:
        assert preset.n >= 100
        p_b = preset.rate_a_pct / 100 * (1 + preset.lift_pct / 100)
        assert 0 < p_b < 1
    aa = next(p for p in AB_PRESETS if p.id == "aa")
    assert aa.lift_pct == 0


# ---------------------------------------------------------------------------
# Adstock & Hill response
# ---------------------------------------------------------------------------
def test_geometric_adstock_impulse_steady_state_and_half_life() -> None:
    np.testing.assert_allclose(geometric_adstock([1.0, 0.0, 0.0, 0.0], 0.5), [1.0, 0.5, 0.25, 0.125])
    np.testing.assert_allclose(geometric_adstock([3.0, 1.0, 2.0], 0.0), [3.0, 1.0, 2.0])
    steady = geometric_adstock([2.0] * 80, 0.5)
    assert steady[-1] == pytest.approx(4.0, abs=1e-12)
    assert adstock_half_life(0.5) == pytest.approx(1.0)
    assert adstock_half_life(0.25) == pytest.approx(0.5)
    assert adstock_half_life(0.0) == 0.0


@pytest.mark.parametrize("bad_spend", [[-1.0], [float("nan")], [float("inf")]])
def test_geometric_adstock_rejects_bad_spend(bad_spend: list[float]) -> None:
    with pytest.raises(ValueError):
        geometric_adstock(bad_spend, 0.5)
    with pytest.raises(ValueError):
        geometric_adstock([1.0], 1.0)


def test_equal_budget_ad_plans_are_truly_equal() -> None:
    assert len(AD_PLANS) == 3
    for plan in AD_PLANS:
        assert len(plan.spend) == WEEKS == 16
        assert sum(plan.spend) == PLAN_TOTAL_UNITS == 32.0
        assert sum(plan.spend) * SPEND_UNIT_K == 160.0
        assert all(0 <= x <= 12 for x in plan.spend)


def test_hill_response_derivative_matches_finite_differences() -> None:
    for s in (0.8, 1.0, 1.6, 2.5):
        for x in (0.5, 1.5, 3.0, 6.0):
            eps = 1e-6
            fd = (hill_response(x + eps, 3.0, s) - hill_response(x - eps, 3.0, s)) / (2 * eps)
            assert hill_derivative(x, 3.0, s) == pytest.approx(fd, rel=1e-6, abs=1e-7)

    assert hill_response(3.0, 3.0, 1.7) == pytest.approx(50.0)
    assert hill_response(-2.0, 3.0, 1.7) == 0.0
    assert hill_response(0.0, 3.0, 1.7) == 0.0
    xs = np.linspace(0, 50, 200)
    ys = hill_response(xs, 3.0, 1.7)
    assert np.all(np.diff(ys) >= 0)
    assert np.all(ys < 100.0)


def test_hill_derivative_at_zero_depends_on_shape() -> None:
    assert hill_derivative(0.0, 3.0, 1.6) == 0.0
    assert hill_derivative(0.0, 3.0, 1.0) == pytest.approx(100.0 / 3.0)
    assert math.isinf(hill_derivative(0.0, 3.0, 0.8))


def test_hill_inflection_separates_convex_onset_from_diminishing_returns() -> None:
    assert hill_inflection(3.0, 1.0) is None
    assert hill_inflection(3.0, 0.8) is None
    k, s = 3.0, 1.8
    inflection = hill_inflection(k, s)
    assert inflection == pytest.approx(k * ((s - 1) / (s + 1)) ** (1 / s))
    assert inflection == pytest.approx(1.49577, abs=1e-4)

    # Below inflection each extra $5k unit adds more than the previous one; above it, less.
    first = hill_response(1.0, k, s) - hill_response(0.0, k, s)
    second = hill_response(2.0, k, s) - hill_response(1.0, k, s)
    assert second > first
    for above in (2.0, 4.0, 8.0):
        assert hill_derivative(inflection - 0.2, k, s) < hill_derivative(inflection, k, s)
        assert hill_derivative(above + 1.0, k, s) < hill_derivative(above, k, s)


# ---------------------------------------------------------------------------
# Reach & frequency
# ---------------------------------------------------------------------------
def test_dispersion_and_audience_weights_are_seeded_normalized_and_skewed() -> None:
    assert dispersion_from_skew(0) == pytest.approx(50.0)
    assert dispersion_from_skew(100) == pytest.approx(0.12)
    assert dispersion_from_skew(-10) == dispersion_from_skew(0)
    assert dispersion_from_skew(150) == dispersion_from_skew(100)
    heavies = [dispersion_from_skew(h) for h in range(0, 101, 5)]
    assert all(a > b for a, b in zip(heavies, heavies[1:]))

    uniform = make_audience_weights(100, 0)
    np.testing.assert_allclose(uniform, 0.01)
    moderate = make_audience_weights(100, 30, seed=7)
    extreme = make_audience_weights(100, 100, seed=7)
    for w in (moderate, extreme):
        assert w.sum() == pytest.approx(1.0)
        assert np.all(w > 0)
    np.testing.assert_array_equal(moderate, make_audience_weights(100, 30, seed=7))
    assert extreme.max() > moderate.max() > uniform.max()


def test_theoretical_reach_matches_poisson_and_scipy_nbinom() -> None:
    poisson = theoretical_reach_pct([0.0, 100.0, 400.0], audience=100, heavy=0)
    np.testing.assert_allclose(poisson, (1.0 - np.exp(-np.array([0.0, 1.0, 4.0]))) * 100.0)
    assert poisson[1] == pytest.approx(63.212, abs=1e-3)

    for heavy in (30, 70, 100):
        r = dispersion_from_skew(heavy)
        imps = np.array([0.0, 50.0, 100.0, 400.0, 1_000.0])
        mu = imps / 100.0
        p0_scipy = stats.nbinom.pmf(0.0, r, r / (r + mu))
        expected = (1.0 - p0_scipy) * 100.0
        np.testing.assert_allclose(theoretical_reach_pct(imps, 100, heavy), expected, rtol=1e-12)
        # SciPy's exact NB mean equals mu; truncating at k=48 would drop real tail mass at mu=10.
        prob = r / (r + mu[-1])
        assert stats.nbinom.mean(r, prob) == pytest.approx(mu[-1], rel=1e-12)
        if heavy == 100:
            assert stats.nbinom.sf(48, r, prob) > 1e-3
            ks = np.arange(49)
            truncated_mean = float(np.sum(ks * stats.nbinom.pmf(ks, r, prob)))
            assert truncated_mean < mu[-1] - 0.5

    curve = theoretical_reach_pct(np.arange(0, 401, 10), 100, heavy=80)
    assert np.all(np.diff(curve) >= 0)
    assert curve[-1] < theoretical_reach_pct(400, 100, heavy=0)[()]


def test_simulate_delivery_accounting_cap_and_determinism() -> None:
    weights = make_audience_weights(100, heavy=90, seed=5)
    uncapped = simulate_delivery(400, weights, cap_n=None, seed=9, reference_cap=4)
    assert uncapped.attempted == uncapped.placed == 400
    assert uncapped.wasted == 0
    assert uncapped.reach == int(np.sum(uncapped.seen > 0))
    assert uncapped.avg_frequency == pytest.approx(400 / uncapped.reach)
    assert uncapped.over_cap == int(np.sum(uncapped.seen > 4))

    capped = simulate_delivery(400, weights, cap_n=4, seed=9, reference_cap=4)
    assert capped.placed + capped.wasted == capped.attempted == 400
    assert int(capped.seen.max()) <= 4
    assert capped.over_cap == 0
    assert capped.wasted > 0
    assert capped.avg_frequency == pytest.approx(capped.placed / capped.reach)
    np.testing.assert_array_equal(capped.seen, simulate_delivery(400, weights, cap_n=4, seed=9, reference_cap=4).seen)

    empty = simulate_delivery(0, weights)
    assert (empty.attempted, empty.placed, empty.wasted, empty.reach, empty.avg_frequency) == (0, 0, 0, 0, 0.0)


def test_simulate_delivery_equal_weights_approximate_poisson_reach() -> None:
    weights = np.full(100, 0.01)
    res = simulate_delivery(100, weights, seed=123)
    assert abs(res.reach - 63.2) <= 8


# ---------------------------------------------------------------------------
# Holdout incrementality & economics
# ---------------------------------------------------------------------------
def test_holdout_default_case_separates_attribution_from_causal_payback() -> None:
    res = holdout_analysis(18_000, 2_000, 0.035, 0.030, aov=60.0, spend=10_000.0, gross_margin=0.60)
    assert res.reported_conversions == pytest.approx(630.0)
    assert res.baseline_conversions == pytest.approx(540.0)
    assert res.incremental_conversions == pytest.approx(90.0)
    assert res.non_incremental_share == pytest.approx(0.030 / 0.035)
    assert res.reported_roas == pytest.approx(3.78)
    assert res.i_roas == pytest.approx(0.54)
    assert res.contribution_roas == pytest.approx(0.324)
    assert res.incremental_profit == pytest.approx(3_240.0 - 10_000.0)
    assert res.i_cpa == pytest.approx(10_000.0 / 90.0)
    assert res.ci_low_rate < 0 < res.ci_high_rate
    assert res.ci_low_contribution == pytest.approx(res.ci_low_rate * 18_000 * 60 * 0.60)
    assert res.ci_high_contribution == pytest.approx(res.ci_high_rate * 18_000 * 60 * 0.60)


def test_holdout_scales_to_exposed_group_with_unequal_arms() -> None:
    res = holdout_analysis(9_000, 1_000, 0.035, 0.030, aov=60.0, spend=10_000.0)
    assert res.incremental_rate == pytest.approx(0.005)
    assert res.incremental_conversions == pytest.approx(45.0)
    assert res.i_roas == pytest.approx(45 * 60 / 10_000)


def test_holdout_preserves_negative_lift_and_undefined_cpa() -> None:
    negative = holdout_analysis(18_000, 2_000, 0.028, 0.032, aov=60.0, spend=10_000.0, gross_margin=0.5)
    assert negative.incremental_conversions == pytest.approx(-72.0)
    assert negative.incremental_revenue < 0
    assert negative.i_roas < 0
    assert negative.i_cpa is None
    assert negative.ci_low_contribution < negative.incremental_contribution < negative.ci_high_contribution

    zero_lift = holdout_analysis(10_000, 10_000, 0.03, 0.03, aov=50.0, spend=5_000.0)
    assert zero_lift.i_cpa is None
    assert zero_lift.incremental_conversions == 0.0
    assert zero_lift.ci_low_rate < 0 < zero_lift.ci_high_rate

    no_exposed_conv = holdout_analysis(1_000, 100, 0.0, 0.0, aov=50.0, spend=500.0)
    assert no_exposed_conv.non_incremental_share is None
    assert math.isfinite(no_exposed_conv.ci_high_rate) and no_exposed_conv.ci_high_rate > 0


def test_holdout_large_clear_effect_clears_spend_across_interval() -> None:
    res = holdout_analysis(90_000, 10_000, 0.05, 0.02, aov=80.0, spend=50_000.0, gross_margin=0.6)
    assert res.ci_low_rate > 0
    assert res.incremental_contribution > 50_000.0
    assert res.ci_low_contribution > 50_000.0


@pytest.mark.parametrize(
    "kwargs",
    [
        {"n_exposed": 0},
        {"n_holdout": 0},
        {"rate_exposed": 1.1},
        {"spend": 0.0},
        {"gross_margin": 0.0},
        {"confidence": 1.0},
    ],
)
def test_holdout_rejects_invalid_inputs(kwargs: dict) -> None:
    params = dict(n_exposed=1_000, n_holdout=100, rate_exposed=0.04, rate_holdout=0.03, aov=50.0, spend=1_000.0)
    params.update(kwargs)
    with pytest.raises(ValueError):
        holdout_analysis(**params)
    with pytest.raises(ValueError):
        theoretical_reach_pct([100], audience=0)
