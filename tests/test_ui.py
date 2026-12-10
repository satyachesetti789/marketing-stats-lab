"""Formatting and HTML-escaping contracts for signallab.ui (no browser needed)."""

from __future__ import annotations

import ast
import math
from pathlib import Path
import re

import pytest

import signallab.ui as ui


def test_fmt_money_sign_compaction_and_non_finite_values() -> None:
    assert ui.fmt_money(-4_600) == "-$4.6k"
    assert ui.fmt_money(-4_600, compact=False) == "-$4,600"
    assert ui.fmt_money(10_000) == "$10.0k"
    assert ui.fmt_money(1_250_000) == "$1.25M"
    assert ui.fmt_money(0) == "$0"
    assert ui.fmt_money(-42) == "-$42"
    assert ui.fmt_money(None) == "—"
    assert ui.fmt_money(float("nan")) == "—"
    assert ui.fmt_money(float("inf")) == "—"


def test_fmt_counts_percentages_and_pp_never_emit_nan() -> None:
    assert ui.fmt_count(17_943) == "17,943"
    assert ui.fmt_count(-72.4) == "-72"
    assert ui.fmt_count(None) == "—"
    assert ui.fmt_count(math.nan) == "—"
    assert ui.fmt_pct(0.279, 1, signed=True) == "+27.9%"
    assert ui.fmt_pct(None) == "—"
    assert ui.fmt_pp(0.97, 2) == "+0.97 pp"
    assert ui.fmt_pp(-0.4, 2) == "-0.40 pp"
    assert ui.fmt_pp(0.0, 2) == "+0.00 pp"
    assert ui.fmt_pp(None) == "—"


def test_fmt_p_values_use_explicit_small_thresholds() -> None:
    assert ui.fmt_p_value(0.03729) == "0.0373"
    assert ui.fmt_p_value(0.00004) == "<0.0001"
    assert ui.fmt_p_value(0.0) == "<0.0001"
    assert ui.fmt_p_value(math.nan) == "—"
    assert ui.fmt_p_as_noise_pct(0.03729) == "3.7%"
    assert ui.fmt_p_as_noise_pct(0.004) == "0.40%"
    assert ui.fmt_p_as_noise_pct(1e-6) == "<0.01%"


def test_html_helpers_escape_untrusted_text(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: list[str] = []
    monkeypatch.setattr(ui.st, "markdown", lambda body, **_: captured.append(body))

    ui.panel_header('<img src=x onerror="alert(1)">', "<b>sub</b>", "<i>k</i>", "<u>t</u>")
    ui.kpi_grid([ui.Kpi("<script>", "<b>1</b>", "<i>note</i>", "teal")])
    ui.insight("<script>title</script>", "safe <strong>body</strong>", tone="good")
    ui.assumptions(["<script>bad</script>"])
    ui.formula_box("a < b && c > d")

    joined = "\n".join(captured)
    assert "<script>" not in joined
    assert '<img src=x onerror="alert(1)">' not in joined
    assert "&lt;script&gt;" in joined
    assert "&lt;img src=x" in joined
    assert "<strong>body</strong>" in joined
    assert 'role="heading" aria-level="3"' in captured[0]


def test_plan_ranking_handles_zero_best_value(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: list[str] = []
    monkeypatch.setattr(ui.st, "markdown", lambda body, **_: captured.append(body))
    ui.plan_ranking([("A", "none", 0.0), ("B", "none", 0.0)], best_value=0.0)
    assert "width:0.0%" in captured[0]
    assert "nan" not in captured[0].lower()


def test_lab_metadata_ids_and_nav_labels_are_unique() -> None:
    assert list(ui.LABS) == ["ab", "mmm", "reach", "incrementality"]
    labels = [meta.nav_label for meta in ui.LABS.values()]
    assert len(labels) == len(set(labels))
    for key, meta in ui.LABS.items():
        assert meta.id == key
        assert len(meta.prediction_options) >= 3
        assert len(meta.concepts) >= 3


def test_no_raw_html_in_markdown_calls_without_unsafe_allow_html() -> None:
    root = Path(__file__).resolve().parents[1]
    sources = [root / "app.py", *sorted((root / "signallab").glob("*.py"))]
    tag_re = re.compile(r"</?(?:strong|em|b|i|div|span|p|br|ul|li|section|aside|footer|style|dl|dt|dd|h[1-6])\b")
    for path in sources:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            if not isinstance(node.func, ast.Attribute) or node.func.attr != "markdown":
                continue
            allows_html = any(
                kw.arg == "unsafe_allow_html" and isinstance(kw.value, ast.Constant) and kw.value.value is True
                for kw in node.keywords
            )
            if allows_html or not node.args:
                continue
            for sub in ast.walk(node.args[0]):
                if isinstance(sub, ast.Constant) and isinstance(sub.value, str):
                    assert not tag_re.search(sub.value), (
                        f"{path.name}:{node.lineno} passes HTML tags to st.markdown without unsafe_allow_html=True"
                    )


def test_bordered_containers_have_semantic_hooks_and_hash_free_css() -> None:
    assert "st-emotion-cache-" not in ui.GLOBAL_CSS
    assert '[data-testid="stVerticalBlockBorderWrapper"]' in ui.GLOBAL_CSS
    assert '[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(.sl-panel-head)' in ui.GLOBAL_CSS
    assert '[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(.sl-mission-kicker)' in ui.GLOBAL_CSS

    root = Path(__file__).resolve().parents[1]
    checked = 0
    for path in [root / "app.py", *sorted((root / "signallab").glob("*.py"))]:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if not isinstance(node, ast.With):
                continue
            for item in node.items:
                call = item.context_expr
                if not (isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute) and call.func.attr == "container"):
                    continue
                bordered = any(
                    kw.arg == "border" and isinstance(kw.value, ast.Constant) and kw.value.value is True
                    for kw in call.keywords
                )
                if not bordered:
                    continue
                checked += 1
                has_header_call = any(
                    isinstance(sub, ast.Call)
                    and (
                        (isinstance(sub.func, ast.Name) and sub.func.id in {"panel_header", "controls_header"})
                        or (isinstance(sub.func, ast.Attribute) and sub.func.attr in {"panel_header", "controls_header"})
                    )
                    for sub in ast.walk(ast.Module(body=node.body, type_ignores=[]))
                )
                has_marker_html = any(
                    isinstance(sub, ast.Constant)
                    and isinstance(sub.value, str)
                    and ("sl-panel-head" in sub.value or "sl-mission-kicker" in sub.value)
                    for sub in ast.walk(ast.Module(body=node.body, type_ignores=[]))
                )
                assert has_header_call or has_marker_html, (
                    f"{path.name}:{node.lineno} bordered container needs panel_header/controls_header "
                    "or .sl-panel-head / .sl-mission-kicker so the 1.68+ panel CSS applies"
                )
    assert checked >= 16
