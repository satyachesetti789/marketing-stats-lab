"""End-to-end Streamlit AppTest flows across all four SignalLab labs."""

from __future__ import annotations

import json
import logging
from pathlib import Path
import re
from typing import Iterator

import pytest
from streamlit.testing.v1 import AppTest


APP_PATH = Path(__file__).resolve().parents[1] / "app.py"


class _UnexpectedAppLog(logging.Handler):
    """Fail tests on app warnings while ignoring Streamlit's bare-mode harness notice."""

    def __init__(self) -> None:
        super().__init__(level=logging.WARNING)
        self.messages: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        msg = record.getMessage()
        if "missing ScriptRunContext" in msg:
            return
        self.messages.append(f"{record.name}: {msg}")


@pytest.fixture
def log_guard() -> Iterator[_UnexpectedAppLog]:
    handler = _UnexpectedAppLog()
    root = logging.getLogger()
    old_level = root.level
    root.setLevel(logging.WARNING)
    root.addHandler(handler)
    try:
        yield handler
    finally:
        root.removeHandler(handler)
        root.setLevel(old_level)
        assert not handler.messages, f"Unexpected app log warnings: {handler.messages}"


def make_app(lab: str | None = None) -> AppTest:
    at = AppTest.from_file(str(APP_PATH), default_timeout=45)
    if lab is not None:
        at.query_params["lab"] = lab
    return at


def run_app(lab: str | None = None) -> AppTest:
    at = make_app(lab).run()
    assert not at.exception, [str(exc.value) for exc in at.exception]
    return at


def all_text(at: AppTest) -> str:
    chunks = [m.value for m in at.markdown if not m.value.startswith("<style>")]
    chunks += [c.value for c in at.caption]
    chunks += [t.value for t in at.title]
    chunks += [h.value for h in at.header]
    chunks += [s.value for s in at.subheader]
    return "\n".join(chunks)


def hero_title(at: AppTest) -> str:
    for m in at.markdown:
        if '<section class="sl-hero"' in m.value:
            match = re.search(r"<h1[^>]*>(.*?)</h1>", m.value, flags=re.DOTALL)
            if match:
                return match.group(1)
    raise AssertionError("Hero <h1> not found")


def chart_specs(at: AppTest) -> list[dict]:
    return [json.loads(el.proto.spec) for el in at.get("plotly_chart")]


def kpi_pairs(at: AppTest) -> list[tuple[str, str, str]]:
    """Extract (label, value, note) from rendered KPI definition lists."""
    text = "\n".join(m.value for m in at.markdown if 'class="sl-kpis"' in m.value)
    cards = re.findall(
        r'<div class="sl-kpi"[^>]*>\s*<dt>(.*?)</dt>\s*'
        r'<dd class="sl-kpi-value">(.*?)</dd>\s*'
        r'(?:<dd class="sl-kpi-note">(.*?)</dd>)?',
        text,
        flags=re.DOTALL,
    )
    return [(a.strip(), b.strip(), (c or "").strip()) for a, b, c in cards]


def kpi_by_label(at: AppTest, label: str) -> tuple[str, str, str]:
    for item in kpi_pairs(at):
        if item[0] == label:
            return item
    raise AssertionError(f"KPI {label!r} not found in {[x[0] for x in kpi_pairs(at)]}")


def insight_title(at: AppTest) -> str:
    for m in at.markdown:
        marker = '<p class="sl-insight-title">'
        if marker in m.value:
            return m.value.split(marker, 1)[1].split("</p>", 1)[0]
    raise AssertionError("No insight callout rendered")


def slider(at: AppTest, label: str):
    for widget in at.slider:
        if widget.label == label:
            return widget
    raise AssertionError(f"Slider {label!r} not found in {[s.label for s in at.slider]}")


def radio(at: AppTest, label: str):
    for widget in at.radio:
        if widget.label == label:
            return widget
    raise AssertionError(f"Radio {label!r} not found in {[r.label for r in at.radio]}")


def button(at: AppTest, label: str):
    for widget in at.button:
        if widget.label == label:
            return widget
    raise AssertionError(f"Button {label!r} not found in {[b.label for b in at.button]}")


def assert_clean_run(at: AppTest) -> None:
    assert not at.exception, [str(exc.value) for exc in at.exception]
    body = all_text(at).lower()
    assert "nan" not in body
    assert "**" not in "\n".join(
        m.value for m in at.markdown if 'class="sl-insight' in m.value
    ), "Markdown bold markers leaked into raw-HTML insight callouts"
    for m in at.markdown:
        if not m.proto.allow_html:
            assert not re.search(
                r"</?(?:strong|em|b|i|div|span|p|br|ul|li|section|style)\b", m.value
            ), f"Raw HTML would print literally in escaped st.markdown: {m.value[:90]}"


@pytest.mark.parametrize(
    "lab,expected_title,expected_first_kpi",
    [
        (None, "Is the difference real, or just noise?", "Version A · control"),
        ("ab", "Is the difference real, or just noise?", "Version A · control"),
        ("mmm", "Ad memory &amp; diminishing returns", "Active plan budget"),
        ("reach", "Who actually sees your ad?", "Unique reach"),
        ("incrementality", "Would they have bought anyway?", "Platform reported"),
    ],
)
def test_default_labs_render_cleanly(
    lab: str | None,
    expected_title: str,
    expected_first_kpi: str,
    log_guard: _UnexpectedAppLog,
) -> None:
    at = run_app(lab)
    assert_clean_run(at)
    assert hero_title(at) == expected_title
    assert kpi_pairs(at)[0][0] == expected_first_kpi
    assert len(chart_specs(at)) >= 1


def test_invalid_deep_link_falls_back_to_lab_01(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("not-a-lab")
    assert at.session_state["sl_active_lab"] == "ab"
    assert "Is the difference real" in hero_title(at)


def test_deep_link_update_mid_session_and_pager_navigation(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("incrementality")
    assert at.session_state["sl_active_lab"] == "incrementality"

    at.query_params["lab"] = "mmm"
    at.run()
    assert_clean_run(at)
    assert at.session_state["sl_active_lab"] == "mmm"
    assert "Ad memory" in hero_title(at)

    button(at, "Next: 03 · Reach & frequency →").click().run()
    assert_clean_run(at)
    assert at.session_state["sl_active_lab"] == "reach"
    qp = at.query_params["lab"]
    assert (qp[-1] if isinstance(qp, list) else qp) == "reach"
    assert "Who actually sees your ad?" in hero_title(at)


def test_prediction_selectbox_records_choice_without_error(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("reach")
    pred = next(s for s in at.selectbox if s.label == "Your prediction before exploring")
    pred.select("About 63 people").run()
    assert_clean_run(at)
    assert any("Prediction noted" in c.value for c in at.caption)


# ---------------------------------------------------------------------------
# Lab 01
# ---------------------------------------------------------------------------
def test_ab_planning_metrics_do_not_depend_on_random_draw_seed(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("ab")
    initial = kpi_by_label(at, "Power at current n")
    assert initial[1] == "24%"
    assert kpi_by_label(at, "Sample for 80% power")[1] == "17,943"

    seen_p_values = set()
    for seed in (1, 2, 42):
        at.number_input(key="ab_0_typical_seed").set_value(seed).run()
        assert_clean_run(at)
        seen_p_values.add(kpi_by_label(at, "Two-sided p-value")[1])
        assert kpi_by_label(at, "Power at current n")[1] == initial[1]
        assert kpi_by_label(at, "Sample for 80% power")[1] == "17,943"
    assert len(seen_p_values) >= 2


def test_ab_small_sample_zero_control_conversions_show_pp_not_nan(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("ab")
    slider(at, "Control conversion rate (A)").set_value(0.5)
    slider(at, "Visitors per version").set_value(100)
    at.number_input(key="ab_0_typical_seed").set_value(1).run()
    assert_clean_run(at)
    control = kpi_by_label(at, "Version A · control")
    assert control[2].startswith("0 / 100")
    assert kpi_by_label(at, "Observed difference")[2] == "0 control conversions · use pp gap"

    # Both arms at zero conversions must keep a non-degenerate interval and p = 1.0000.
    at.number_input(key="ab_0_typical_seed").set_value(2).run()
    assert_clean_run(at)
    assert kpi_by_label(at, "Version B · challenger")[2].startswith("0 / 100")
    assert kpi_by_label(at, "Two-sided p-value")[1] == "1.0000"
    assert "95% CI for B − A: [-3.70 pp, +3.70 pp]." in all_text(at)


def test_ab_preset_switch_after_slider_edit_resets_to_preset_truth(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("ab")
    slider(at, "Control conversion rate (A)").set_value(9.9).run()
    assert kpi_by_label(at, "Version A · control")[2].endswith("true 9.9%")

    radio(at, "Starting scenario").set_value("aa").run()
    assert_clean_run(at)
    assert slider(at, "Control conversion rate (A)").value == pytest.approx(4.0)
    assert slider(at, "True lift of B (relative)").value == 0
    assert slider(at, "Visitors per version").value == 3_500
    assert kpi_by_label(at, "Sample for 80% power")[2] == "no effect to detect (A/A)"
    assert kpi_by_label(at, "Power at current n")[1] == "5%"
    assert "A/A" in insight_title(at)


def test_ab_dynamic_confidence_label_follows_alpha(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("ab")
    at.select_slider(key="ab_0_typical_alpha").set_value(0.01).run()
    assert_clean_run(at)
    assert "99% Newcombe" in all_text(at)
    assert "99% CI for B − A" in all_text(at)


def test_ab_repeated_experiments_form_submit_and_stale_notice(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("ab")
    slider(at, "Number of repeated experiments").set_value(300)
    submit = next(b for b in at.button if b.label == "Run repeated experiments")
    submit.click().run()
    assert_clean_run(at)
    assert kpi_by_label(at, "True direction detected")[0]
    assert "/ 300" in kpi_by_label(at, "True direction detected")[1]

    slider(at, "Visitors per version").set_value(3_600).run()
    assert_clean_run(at)
    assert any("Showing the last submitted run" in c.value for c in at.caption)


def test_ab_reset_restores_default_controls(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("ab")
    slider(at, "Visitors per version").set_value(1_200).run()
    assert slider(at, "Visitors per version").value == 1_200
    button(at, "Reset").click().run()
    assert_clean_run(at)
    assert slider(at, "Visitors per version").value == 3_500
    assert at.session_state["sl_rev_ab"] == 1


# ---------------------------------------------------------------------------
# Lab 02
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("plan_id", ["always", "burst", "pulse"])
def test_mmm_builtin_plans_each_spend_160k(plan_id: str, log_guard: _UnexpectedAppLog) -> None:
    at = run_app("mmm")
    if plan_id != "always":
        radio(at, "Active weekly schedule").set_value(plan_id).run()
    assert_clean_run(at)
    assert kpi_by_label(at, "Active plan budget")[1] == "$160.0k"
    text = all_text(at)
    assert "Always-on" in text and "Launch burst" in text and "Pulsing" in text
    assert "$160k each" in text


def test_mmm_custom_schedule_editor_and_concave_curve_copy(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("mmm")
    slider(at, "Hill curve shape (S)").set_value(0.8).run()
    assert_clean_run(at)
    assert "concave from the first unit" in all_text(at).lower()

    radio(at, "Active weekly schedule").set_value("custom").run()
    assert_clean_run(at)
    modern_editors = getattr(at, "data_editor", None)
    editors = list(modern_editors) if modern_editors else list(at.get("data_editor")) + list(at.get("arrow_data_frame"))
    assert len(editors) == 1
    assert kpi_by_label(at, "Active plan budget")[1] == "$160.0k"
    assert "active custom edits do not change these rows" in all_text(at)


# ---------------------------------------------------------------------------
# Lab 03
# ---------------------------------------------------------------------------
def test_reach_default_and_capped_extreme_concentration(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("reach")
    assert_clean_run(at)
    assert kpi_by_label(at, "Unique reach")[1] == "63%"
    assert kpi_by_label(at, "Unplaced attempts")[1] == "0"
    assert "63.2%" in all_text(at)
    hist_layout = next(
        spec["layout"] for spec in chart_specs(at)
        if spec["layout"].get("xaxis", {}).get("title", {}).get("text") == "Placed impressions per person"
    )
    assert hist_layout["xaxis"]["type"] == "category"
    assert list(hist_layout["xaxis"]["categoryarray"])[-1] == "12+"

    at.toggle(key="reach_cap_on_0").set_value(True)
    slider(at, "Heavy-user concentration").set_value(100)
    slider(at, "Impression attempts").set_value(400)
    at.run()
    assert_clean_run(at)
    assert kpi_by_label(at, "Above 4× threshold")[1] == "0"
    unplaced = int(kpi_by_label(at, "Unplaced attempts")[1])
    assert unplaced > 0
    assert "400 attempted" in kpi_by_label(at, "Unplaced attempts")[2]
    reach_names = [t.get("name") for t in chart_specs(at)[-1]["data"]]
    assert "Same audience · uncapped" in reach_names
    assert "Same audience · cap ≤4×" in reach_names


# ---------------------------------------------------------------------------
# Lab 04
# ---------------------------------------------------------------------------
def test_incrementality_default_uses_realistic_margin_break_even(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("incrementality")
    assert_clean_run(at)
    assert slider(at, "Gross margin").value == 60
    assert kpi_by_label(at, "Platform reported")[1] == "630"
    assert kpi_by_label(at, "Would buy anyway (scaled)")[1] == "540"
    assert kpi_by_label(at, "Incremental conversions")[1] == "90"
    assert kpi_by_label(at, "Incremental ROAS")[1] == "0.54×"
    assert "break-even 1.67×" in kpi_by_label(at, "Incremental ROAS")[2]
    econ_traces = chart_specs(at)[1]["data"]
    assert econ_traces[0]["showlegend"] is False  # never expose Plotly's default "trace 0"
    assert "Campaign spend · $10.0k" in [t.get("name") for t in econ_traces]
    for el in at.get("plotly_chart"):
        fields = {f.name for f in el.proto.DESCRIPTOR.fields}
        if "alt" in fields:  # exposed on UnknownElement.proto in newer Streamlit test harnesses
            assert el.proto.alt
        assert el.proto.spec
    assert insight_title(at) == (
        "Reported ROAS (3.78×) clears 1.67× break-even, but incremental contribution does not"
    )


def test_incrementality_tiny_roas_does_not_claim_strong_attribution(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("incrementality")
    slider(at, "Average order value").set_value(10)
    slider(at, "Campaign spend").set_value(100_000)
    at.run()
    assert_clean_run(at)
    title = insight_title(at)
    assert title.startswith("Neither reported ROAS (0.06×)")
    assert "looks strong" not in title


def test_incrementality_simulated_small_zero_lift_and_negative_draw(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("incrementality")
    radio(at, "Data shown").set_value("Simulate one experiment")
    slider(at, "Eligible audience").set_value(1_000)
    slider(at, "Holdout share").set_value(5)
    slider(at, "Baseline conversion rate").set_value(0.1)
    slider(at, "True causal lift").set_value(0.0)
    at.run()
    assert_clean_run(at)
    title = insight_title(at)
    assert ("Holdout converted higher" in title) or ("Neither reported ROAS" in title) or ("recoups ad spend on paper" in title)
    assert len(at.get("plotly_chart")) == 3


def test_incrementality_reset_restores_defaults(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("incrementality")
    slider(at, "Gross margin").set_value(25).run()
    assert "break-even 4.00×" in kpi_by_label(at, "Incremental ROAS")[2]
    button(at, "Reset").click().run()
    assert_clean_run(at)
    assert slider(at, "Gross margin").value == 60


def test_incrementality_full_margin_equates_revenue_and_contribution(log_guard: _UnexpectedAppLog) -> None:
    at = run_app("incrementality")
    slider(at, "Gross margin").set_value(100)
    at.run()
    assert_clean_run(at)
    note = kpi_by_label(at, "Incremental ROAS")[2]
    assert "Revenue return 0.54×" in note
    assert "break-even 1.00×" in note
    captions = "\n".join(c.value for c in at.caption)
    assert "incremental revenue equals incremental contribution" in captions
    econ = chart_specs(at)[1]["data"][0]
    assert econ["x"][2] == "Contribution (= revenue)"
    assert econ["y"][1] == econ["y"][2]
    assert "contribution = incremental revenue" in all_text(at).lower()
