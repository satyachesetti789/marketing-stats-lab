"""Verify the Python starter templates shown in 'Build your own' parse and execute."""

from __future__ import annotations

from pathlib import Path
import re
import sys
import types
from typing import Any

import numpy as np
import pandas as pd
import pytest


BUILD_OPTIONS_PATH = Path(__file__).resolve().parents[1] / "data" / "buildOptions.ts"


def starter_codes(language: str) -> dict[str, str]:
    text = BUILD_OPTIONS_PATH.read_text(encoding="utf-8")
    blocks = re.split(r"\n  \{\n    id: '", text)[1:]
    out: dict[str, str] = {}
    for block in blocks:
        option_id = block.split("'", 1)[0]
        lang_match = re.search(r"codeLanguage:\s*'([^']+)'", block)
        code_match = re.search(r"starterCode:\s*`((?:\\.|[^`])*)`", block, flags=re.DOTALL)
        if lang_match and code_match and lang_match.group(1) == language:
            out[option_id] = code_match.group(1)
    return out


class _NullContext:
    def __enter__(self) -> "_NullContext":
        return self

    def __exit__(self, *exc: object) -> bool:
        return False


class _StreamlitStub(types.ModuleType):
    def __init__(self) -> None:
        super().__init__("streamlit")
        self.metrics: list[tuple[str, str, str | None]] = []
        self.writes: list[str] = []
        self.charts: list[dict[str, Any]] = []

    def title(self, *_: object, **__: object) -> None:
        return None

    def tabs(self, labels: list[str]) -> list[_NullContext]:
        return [_NullContext() for _ in labels]

    @staticmethod
    def _default(args: tuple[Any, ...], kwargs: dict[str, Any], fallback: Any) -> Any:
        if "value" in kwargs:
            return kwargs["value"]
        return args[2] if len(args) >= 3 else fallback

    def slider(self, _label: str, *args: Any, **kwargs: Any) -> Any:
        return self._default(args, kwargs, args[0] if args else 0)

    def number_input(self, _label: str, *args: Any, **kwargs: Any) -> Any:
        return self._default(args, kwargs, 42)

    def write(self, body: object) -> None:
        self.writes.append(str(body))

    def metric(self, label: str, value: str, delta: str | None = None) -> None:
        self.metrics.append((label, value, delta))

    def line_chart(self, data: dict[str, Any]) -> None:
        self.charts.append(data)


def test_all_python_starters_parse_as_valid_python() -> None:
    codes = starter_codes("python")
    assert set(codes) == {"streamlit-marimo", "simulation-bayesian"}
    for code in codes.values():
        compile(code, "<starter>", "exec")


def test_streamlit_starter_executes_and_tests_observed_counts(monkeypatch: pytest.MonkeyPatch) -> None:
    stub = _StreamlitStub()
    monkeypatch.setitem(sys.modules, "streamlit", stub)
    namespace: dict[str, Any] = {"__name__": "__main__"}
    exec(compile(starter_codes("python")["streamlit-marimo"], "ab_mmm_lab.py", "exec"), namespace)

    n = namespace["n"]
    conv_a, conv_b = namespace["conv_a"], namespace["conv_b"]
    assert 0 <= conv_a <= n and 0 <= conv_b <= n
    assert namespace["phat_a"] == conv_a / n
    assert namespace["phat_b"] == conv_b / n
    assert 0.0 <= namespace["p_val"] <= 1.0
    # Deterministic under the fixed default seed=42.
    assert len(stub.metrics) == 1
    assert re.fullmatch(r"\d\.\d{4}", stub.metrics[0][1])
    assert len(stub.charts) == 1
    chart = stub.charts[0]
    assert np.all(np.isfinite(chart["Revenue ($k)"]))
    assert chart["Adstock"][0] == chart["Spend ($k)"][0]


def test_synthetic_dgp_starter_runs_and_recovers_search_effect_with_seasonality(capsys: pytest.CaptureFixture[str]) -> None:
    namespace: dict[str, Any] = {"__name__": "__main__"}
    exec(compile(starter_codes("python")["simulation-bayesian"], "synthetic_mmm_dgp.py", "exec"), namespace)
    df = namespace["df"]
    assert isinstance(df, pd.DataFrame)
    assert len(df) == 104
    assert list(df.columns) == ["week", "tv", "search", "sales"]
    assert np.isfinite(df.to_numpy(dtype=float)).all()
    assert "week" in capsys.readouterr().out

    # Teaching point of the snippet: omitting seasonality biases the Search coefficient.
    seasonality = 20 * np.sin(2 * np.pi * namespace["weeks"] / 52)
    x_with = np.column_stack([np.ones(104), seasonality, namespace["tv_effect"], namespace["search_spend"]])
    x_naive = np.column_stack([np.ones(104), namespace["tv_effect"], namespace["search_spend"]])
    y = namespace["sales"]
    beta_with = np.linalg.lstsq(x_with, y, rcond=None)[0]
    beta_naive = np.linalg.lstsq(x_naive, y, rcond=None)[0]
    residual = y - x_with @ beta_with
    s2 = float(residual @ residual) / (len(y) - x_with.shape[1])
    se_search = float(np.sqrt(np.diag(s2 * np.linalg.inv(x_with.T @ x_with)))[-1])

    truth = namespace["TRUE_BETA_SEARCH"]
    err_with = abs(float(beta_with[-1]) - truth)
    err_naive = abs(float(beta_naive[-1]) - truth)
    # Noise SD=12 vs residual Search SD=4 over 104 weeks gives SE ~0.31: judge against SE, not <0.05.
    assert err_with < 3.5 * se_search
    assert err_naive > 5 * max(err_with, se_search)

