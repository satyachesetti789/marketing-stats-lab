"""Pure statistical and simulation helpers used by the Streamlit interface.

Keep UI/widget code out of this module so every calculation can be tested directly
against SciPy and checked for simulation invariants.
"""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Sequence

import numpy as np
from numpy.typing import ArrayLike, NDArray
from scipy import stats


@dataclass(frozen=True)
class AbInference:
    n: int
    conv_a: int
    conv_b: int
    p_a: float
    p_b: float
    p_pool: float
    se_pool: float
    se_unpooled: float
    z: float
    p_value: float
    lift_abs: float
    lift_rel: float | None
    ci_low: float
    ci_high: float
    significant: bool


@dataclass(frozen=True)
class AbDesign:
    n: int
    p_a: float
    p_b: float
    alpha: float
    power: float
    mde_abs: float
    mde_rel: float | None
    n_required: int | None


@dataclass(frozen=True)
class AbPreset:
    id: str
    label: str
    description: str
    rate_a_pct: float
    lift_pct: int
    n: int


AB_PRESETS: tuple[AbPreset, ...] = (
    AbPreset("typical", "Typical test", "4.0% control, +15% relative lift, 3,500 visitors per version.", 4.0, 15, 3_500),
    AbPreset("underpowered", "Subtle lift", "3.0% control, +8% relative lift, 800 visitors per version.", 3.0, 8, 800),
    AbPreset("powered", "Same lift · more data", "Same rates as Typical test, with 18,000 visitors per version.", 4.0, 15, 18_000),
    AbPreset("aa", "A/A · no difference", "Both versions truly convert at 4.0%; any winner is a false positive.", 4.0, 0, 3_500),
)


@dataclass(frozen=True)
class AdPlan:
    id: str
    label: str
    description: str
    spend: tuple[float, ...]


WEEKS = 16
SPEND_UNIT_K = 5.0
PLAN_TOTAL_UNITS = 32.0

AD_PLANS: tuple[AdPlan, ...] = (
    AdPlan("always", "Always-on", "$10k every week", (2.0,) * WEEKS),
    AdPlan("burst", "Launch burst", "$40k for 4 weeks, then pause", (8.0, 8.0, 8.0, 8.0) + (0.0,) * (WEEKS - 4)),
    AdPlan("pulse", "Pulsing", "$20k for 2 weeks, then 2 weeks off", (4.0, 4.0, 0.0, 0.0) * 4),
)


@dataclass(frozen=True)
class DeliveryResult:
    seen: NDArray[np.int64]
    attempted: int
    placed: int
    wasted: int
    reach: int
    avg_frequency: float
    over_cap: int


@dataclass(frozen=True)
class HoldoutResult:
    n_exposed: int
    n_holdout: int
    rate_exposed: float
    rate_holdout: float
    reported_conversions: float
    baseline_conversions: float
    incremental_rate: float
    incremental_conversions: float
    reported_revenue: float
    incremental_revenue: float
    incremental_contribution: float
    incremental_profit: float
    reported_roas: float
    i_roas: float
    contribution_roas: float
    i_cpa: float | None
    non_incremental_share: float | None
    ci_low_rate: float
    ci_high_rate: float
    ci_low_revenue: float
    ci_high_revenue: float
    ci_low_contribution: float
    ci_high_contribution: float


def two_sided_normal_p(z: float) -> float:
    """Two-sided normal p-value using the survival function for stable tails."""
    return float(2 * stats.norm.sf(abs(z)))


def wilson_interval(p: float, n: int | float, z_crit: float) -> tuple[float, float]:
    """Wilson score interval for one binomial proportion."""
    if n <= 0:
        raise ValueError("n must be positive")
    denom = 1.0 + (z_crit * z_crit) / n
    center = (p + (z_crit * z_crit) / (2.0 * n)) / denom
    half = (
        z_crit
        * math.sqrt((p * (1.0 - p)) / n + (z_crit * z_crit) / (4.0 * n * n))
        / denom
    )
    # Guard against ~1e-17 floating-point overshoot at p = 0 or p = 1.
    return min(p, max(0.0, center - half)), max(p, min(1.0, center + half))


def score_difference_interval(
    p_a: float,
    p_b: float,
    n_a: int | float,
    n_b: int | float,
    z_crit: float,
) -> tuple[float, float]:
    """Newcombe hybrid-score confidence interval for p_b - p_a.

    Unlike a Wald interval, this does not collapse to zero width when both observed
    rates are 0% or 100%.
    """
    low_a, high_a = wilson_interval(p_a, n_a, z_crit)
    low_b, high_b = wilson_interval(p_b, n_b, z_crit)
    diff = p_b - p_a
    low = diff - math.sqrt((p_b - low_b) ** 2 + (high_a - p_a) ** 2)
    high = diff + math.sqrt((high_b - p_b) ** 2 + (p_a - low_a) ** 2)
    return max(-1.0, low), min(1.0, high)


def ab_inference(n: int, conv_a: int, conv_b: int, alpha: float = 0.05) -> AbInference:
    """Two-sided pooled two-proportion z-test with a Newcombe score CI."""
    if n <= 0:
        raise ValueError("n must be positive")
    if not (0 <= conv_a <= n and 0 <= conv_b <= n):
        raise ValueError("conversion counts must lie between 0 and n")
    if not 0 < alpha < 1:
        raise ValueError("alpha must lie between 0 and 1")

    p_a = conv_a / n
    p_b = conv_b / n
    p_pool = (conv_a + conv_b) / (2 * n)
    se_pool = math.sqrt(p_pool * (1 - p_pool) * (2 / n))
    se_unpooled = math.sqrt(p_a * (1 - p_a) / n + p_b * (1 - p_b) / n)
    z = (p_b - p_a) / se_pool if se_pool > 0 else 0.0
    p_value = two_sided_normal_p(z) if se_pool > 0 else 1.0
    z_crit = float(stats.norm.ppf(1 - alpha / 2))
    ci_low, ci_high = score_difference_interval(p_a, p_b, n, n, z_crit)

    return AbInference(
        n=n,
        conv_a=conv_a,
        conv_b=conv_b,
        p_a=p_a,
        p_b=p_b,
        p_pool=p_pool,
        se_pool=se_pool,
        se_unpooled=se_unpooled,
        z=z,
        p_value=p_value,
        lift_abs=p_b - p_a,
        lift_rel=(p_b - p_a) / p_a if p_a > 0 else None,
        ci_low=ci_low,
        ci_high=ci_high,
        significant=p_value < alpha,
    )


def ab_design(
    n: int,
    p_a: float,
    p_b: float,
    alpha: float = 0.05,
    target_power: float = 0.80,
) -> AbDesign:
    """Prospective power, MDE, and sample size from planning/true rates.

    This intentionally takes underlying rates rather than noisy observed counts.
    """
    if n <= 0:
        raise ValueError("n must be positive")
    if not (0 < p_a < 1 and 0 < p_b < 1):
        raise ValueError("planning rates must lie strictly between 0 and 1")
    if not (0 < alpha < 1 and 0 < target_power < 1):
        raise ValueError("alpha and target_power must lie between 0 and 1")

    z_alpha = float(stats.norm.ppf(1 - alpha / 2))
    z_power = float(stats.norm.ppf(target_power))
    effect = abs(p_b - p_a)
    p_bar = (p_a + p_b) / 2
    se_null_unit = math.sqrt(2 * p_bar * (1 - p_bar))
    se_alt_unit = math.sqrt(p_a * (1 - p_a) + p_b * (1 - p_b))
    se_null = max(se_null_unit / math.sqrt(n), 1e-12)
    se_alt = max(se_alt_unit / math.sqrt(n), 1e-12)

    if effect < 1e-12:
        power = alpha
        n_required = None
    else:
        power = float(
            stats.norm.sf((z_alpha * se_null - effect) / se_alt)
            + stats.norm.cdf((-z_alpha * se_null - effect) / se_alt)
        )
        n_required = math.ceil(
            ((z_alpha * se_null_unit + z_power * se_alt_unit) / effect) ** 2
        )

    mde_abs = (z_alpha + z_power) * math.sqrt(2 * p_a * (1 - p_a) / n)
    return AbDesign(
        n=n,
        p_a=p_a,
        p_b=p_b,
        alpha=alpha,
        power=min(1.0, max(0.0, power)),
        mde_abs=mde_abs,
        mde_rel=mde_abs / p_a,
        n_required=n_required,
    )


def simulate_ab_counts(
    n: int,
    p_a: float,
    p_b: float,
    runs: int,
    seed: int,
    max_draws_per_chunk: int = 2_000_000,
) -> tuple[NDArray[np.int64], NDArray[np.int64]]:
    """Draw repeated binomial experiments in bounded-memory chunks."""
    if n <= 0 or runs <= 0:
        raise ValueError("n and runs must be positive")
    if not (0.0 <= p_a <= 1.0 and 0.0 <= p_b <= 1.0):
        raise ValueError("conversion rates must lie in [0, 1]")
    if max_draws_per_chunk < 1:
        raise ValueError("max_draws_per_chunk must be positive")
    rng = np.random.default_rng(seed)
    out_a = np.empty(runs, dtype=np.int64)
    out_b = np.empty(runs, dtype=np.int64)
    chunk_size = max(1, min(runs, max_draws_per_chunk // max(n, 1)))
    for start in range(0, runs, chunk_size):
        stop = min(runs, start + chunk_size)
        size = stop - start
        out_a[start:stop] = rng.binomial(n, p_a, size=size)
        out_b[start:stop] = rng.binomial(n, p_b, size=size)
    return out_a, out_b


def summarize_ab_runs(
    n: int,
    conv_a: NDArray[np.int64],
    conv_b: NDArray[np.int64],
    alpha: float,
) -> tuple[NDArray[np.float64], NDArray[np.float64]]:
    """Vectorized observed differences (pp) and two-sided p-values."""
    if n <= 0 or not 0 < alpha < 1:
        raise ValueError("n must be positive and alpha in (0, 1)")
    if conv_a.shape != conv_b.shape:
        raise ValueError("conv_a and conv_b must have identical shapes")
    if np.any(conv_a < 0) or np.any(conv_a > n) or np.any(conv_b < 0) or np.any(conv_b > n):
        raise ValueError("conversion counts must lie between 0 and n")
    p_pool = (conv_a + conv_b) / (2.0 * n)
    se = np.sqrt(p_pool * (1.0 - p_pool) * (2.0 / n))
    diff = (conv_b - conv_a) / n
    z = np.divide(diff, se, out=np.zeros_like(diff, dtype=float), where=se > 0)
    p_values = np.where(se > 0, 2.0 * stats.norm.sf(np.abs(z)), 1.0)
    return diff * 100.0, p_values


def geometric_adstock(spend: Sequence[float] | ArrayLike, retention: float) -> NDArray[np.float64]:
    if not 0 <= retention < 1:
        raise ValueError("retention must lie in [0, 1)")
    values = np.asarray(spend, dtype=float)
    if not np.all(np.isfinite(values)) or np.any(values < 0):
        raise ValueError("spend must be finite and non-negative")
    out = np.zeros_like(values, dtype=float)
    carry = 0.0
    for t, value in enumerate(values):
        carry = float(value) + retention * carry
        out[t] = carry
    return out


def adstock_half_life(retention: float) -> float:
    if not 0 <= retention < 1:
        raise ValueError("retention must lie in [0, 1)")
    return math.log(0.5) / math.log(retention) if retention > 0 else 0.0


def hill_response(x: ArrayLike, k: float, s: float, v_max: float = 100.0):
    if k <= 0 or s <= 0 or v_max < 0:
        raise ValueError("k and s must be positive and v_max non-negative")
    scalar = np.ndim(x) == 0
    safe_x = np.maximum(np.asarray(x, dtype=float), 0.0)
    ratio_power = np.power(safe_x / k, s)
    result = v_max * ratio_power / (1.0 + ratio_power)
    return float(result) if scalar else result


def hill_derivative(x: ArrayLike, k: float, s: float, v_max: float = 100.0):
    """Exact d/dx Hill response, in response points per spend unit."""
    if k <= 0 or s <= 0 or v_max < 0:
        raise ValueError("k and s must be positive and v_max non-negative")
    scalar = np.ndim(x) == 0
    values = np.asarray(x, dtype=float)
    safe_x = np.maximum(values, 1e-12)
    ratio_power = np.power(safe_x / k, s)
    positive = (v_max * s / k) * np.power(safe_x / k, s - 1.0) / np.power(1.0 + ratio_power, 2)
    if s > 1:
        at_zero: float | NDArray[np.float64] = 0.0
    elif s == 1:
        at_zero = v_max / k
    else:
        at_zero = np.inf
    result = np.where(values <= 0, at_zero, positive)
    return float(result) if scalar else result


def hill_inflection(k: float, s: float) -> float | None:
    if k <= 0 or s <= 0:
        raise ValueError("k and s must be positive")
    if s <= 1:
        return None
    return k * ((s - 1.0) / (s + 1.0)) ** (1.0 / s)


def dispersion_from_skew(heavy: float) -> float:
    clamped = min(100.0, max(0.0, heavy))
    return float(math.exp(math.log(50.0) + (clamped / 100.0) * (math.log(0.12) - math.log(50.0))))


def make_audience_weights(audience: int, heavy: float, seed: int = 123) -> NDArray[np.float64]:
    if audience <= 1:
        raise ValueError("audience must contain at least two people")
    r_disp = dispersion_from_skew(heavy)
    if r_disp >= 40:
        return np.full(audience, 1.0 / audience, dtype=float)
    rng = np.random.default_rng(seed)
    weights = rng.gamma(shape=r_disp, scale=1.0, size=audience)
    return weights / weights.sum()


def simulate_delivery(
    impressions: int,
    weights: Sequence[float] | ArrayLike,
    cap_n: int | None = None,
    seed: int = 123,
    redirect_loss_rate: float = 0.15,
    reference_cap: int | None = None,
) -> DeliveryResult:
    """Simulate weighted impression delivery with an explicit cap heuristic.

    Without a cap, draws are categorical with ``weights``. With ``cap_n``, a first
    draw that hits an already-capped person is redrawn once from the weighted pool
    of eligible people; ``redirect_loss_rate`` of such redirected attempts goes
    unfilled to illustrate auction friction. Placed + wasted always equals attempted.
    """
    w = np.asarray(weights, dtype=float)
    audience = len(w)
    if impressions < 0 or audience == 0 or np.any(w < 0) or w.sum() <= 0:
        raise ValueError("invalid impressions or audience weights")
    if cap_n is not None and cap_n < 1:
        raise ValueError("cap_n must be at least 1")
    if not 0 <= redirect_loss_rate <= 1:
        raise ValueError("redirect_loss_rate must lie in [0, 1]")

    w = w / w.sum()
    rng = np.random.default_rng(seed)
    seen = np.zeros(audience, dtype=np.int64)
    wasted = 0
    indices = np.arange(audience)

    for _ in range(impressions):
        idx = int(rng.choice(indices, p=w))
        if cap_n is not None and seen[idx] >= cap_n:
            eligible = seen < cap_n
            if not np.any(eligible) or rng.random() < redirect_loss_rate:
                wasted += 1
                continue
            eligible_weights = np.where(eligible, w, 0.0)
            eligible_weights /= eligible_weights.sum()
            idx = int(rng.choice(indices, p=eligible_weights))
        seen[idx] += 1

    reach = int(np.sum(seen > 0))
    placed = int(seen.sum())
    threshold = reference_cap if reference_cap is not None else (cap_n if cap_n is not None else 4)
    return DeliveryResult(
        seen=seen,
        attempted=impressions,
        placed=placed,
        wasted=wasted,
        reach=reach,
        avg_frequency=placed / reach if reach else 0.0,
        over_cap=int(np.sum(seen > threshold)),
    )


def theoretical_reach_pct(
    impressions: ArrayLike,
    audience: int = 100,
    heavy: float = 30,
) -> NDArray[np.float64]:
    if audience <= 0:
        raise ValueError("audience must be positive")
    imp = np.asarray(impressions, dtype=float)
    mu = np.maximum(imp, 0.0) / audience
    r_disp = dispersion_from_skew(heavy)
    p0 = np.exp(-mu) if r_disp >= 40 else np.power(r_disp / (r_disp + mu), r_disp)
    return (1.0 - p0) * 100.0


def holdout_analysis(
    n_exposed: int,
    n_holdout: int,
    rate_exposed: float,
    rate_holdout: float,
    aov: float,
    spend: float,
    gross_margin: float = 1.0,
    confidence: float = 0.95,
) -> HoldoutResult:
    """Difference-in-rates holdout estimator scaled to the exposed group."""
    if n_exposed <= 0 or n_holdout <= 0:
        raise ValueError("both groups must be non-empty")
    if not (0 <= rate_exposed <= 1 and 0 <= rate_holdout <= 1):
        raise ValueError("conversion rates must lie in [0, 1]")
    if aov < 0 or spend <= 0 or not 0 < gross_margin <= 1:
        raise ValueError("invalid economics: require aov >= 0, spend > 0, and 0 < margin <= 1")
    if not 0 < confidence < 1:
        raise ValueError("confidence must lie between 0 and 1")

    incremental_rate = rate_exposed - rate_holdout
    reported = rate_exposed * n_exposed
    baseline = rate_holdout * n_exposed
    incremental = incremental_rate * n_exposed
    reported_revenue = reported * aov
    incremental_revenue = incremental * aov
    contribution = incremental_revenue * gross_margin
    z_crit = float(stats.norm.ppf(0.5 + confidence / 2.0))
    ci_low, ci_high = score_difference_interval(
        rate_holdout, rate_exposed, n_holdout, n_exposed, z_crit
    )

    return HoldoutResult(
        n_exposed=n_exposed,
        n_holdout=n_holdout,
        rate_exposed=rate_exposed,
        rate_holdout=rate_holdout,
        reported_conversions=reported,
        baseline_conversions=baseline,
        incremental_rate=incremental_rate,
        incremental_conversions=incremental,
        reported_revenue=reported_revenue,
        incremental_revenue=incremental_revenue,
        incremental_contribution=contribution,
        incremental_profit=contribution - spend,
        reported_roas=reported_revenue / spend,
        i_roas=incremental_revenue / spend,
        contribution_roas=contribution / spend,
        i_cpa=spend / incremental if incremental > 0 else None,
        non_incremental_share=rate_holdout / rate_exposed if rate_exposed > 0 else None,
        ci_low_rate=ci_low,
        ci_high_rate=ci_high,
        ci_low_revenue=ci_low * n_exposed * aov,
        ci_high_revenue=ci_high * n_exposed * aov,
        ci_low_contribution=ci_low * n_exposed * aov * gross_margin,
        ci_high_contribution=ci_high * n_exposed * aov * gross_margin,
    )
