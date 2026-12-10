"""Packaging, Streamlit Cloud config, and Git ignore contracts."""

from __future__ import annotations

import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tomllib


ROOT = Path(__file__).resolve().parents[1]


def test_runtime_requirements_have_lower_and_compatible_upper_bounds() -> None:
    lines = [
        line.strip()
        for line in (ROOT / "requirements.txt").read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    assert lines, "requirements.txt must list runtime dependencies"
    for line in lines:
        name = re.split(r"[<>=!~\[]", line, maxsplit=1)[0].strip().lower()
        assert name in {"streamlit", "numpy", "pandas", "scipy", "plotly"}, f"Unexpected runtime dep: {line}"
        assert ">=" in line and "<" in line, f"Expected compatible lower + upper bounds: {line}"
        assert name not in {"pytest", "playwright", "ruff", "mypy"}


def test_dev_requirements_layer_on_runtime_without_duplicating_pins() -> None:
    dev = (ROOT / "requirements-dev.txt").read_text(encoding="utf-8")
    assert "-r requirements.txt" in dev
    assert re.search(r"^pytest\s*>=", dev, flags=re.MULTILINE)
    assert "streamlit>" not in dev


def test_streamlit_config_is_valid_toml_and_cloud_safe() -> None:
    cfg = tomllib.loads((ROOT / ".streamlit" / "config.toml").read_text(encoding="utf-8"))
    assert cfg["server"]["headless"] is True
    assert cfg["browser"]["gatherUsageStats"] is False
    assert cfg["theme"]["base"] == "light"
    assert cfg["theme"]["primaryColor"].startswith("#")


def test_gitignore_excludes_artifacts_and_secrets_but_tracks_theme_config() -> None:
    ignored = [
        "node_modules/example/index.js",
        "dist/index.html",
        "signallab/__pycache__/stats.cpython-311.pyc",
        ".pytest_cache/v/cache/lastfailed",
        ".streamlit/secrets.toml",
        ".venv/bin/python",
    ]
    proc = subprocess.run(
        ["git", "check-ignore", "--no-index", *ignored],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0
    assert set(proc.stdout.splitlines()) == set(ignored)

    tracked = subprocess.run(
        ["git", "check-ignore", "--no-index", ".streamlit/config.toml", "app.py", "signallab/stats.py"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert tracked.returncode == 1, f"Files that must stay trackable were ignored: {tracked.stdout}"


def test_ci_workflow_covers_both_stacks_and_lower_bounds() -> None:
    wf = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    assert "streamlit==1.50.0" in wf
    assert "plotly==6.3.0" in wf
    assert "pip install -r requirements-dev.txt" in wf
    assert "PYTHONDONTWRITEBYTECODE=1 python -m pytest" in wf
    assert "python -m pip install" in wf
    assert "@v4" not in wf and "@v5" not in wf
    assert "npm ci" in wf
    assert "npm run check" in wf


def test_readme_documents_both_entrypoints_and_full_repo_deploy() -> None:
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    for needle in ["streamlit run app.py", "npm ci", "npm run check", "pytest", "signallab/", "dist/index.html"]:
        assert needle in readme, f"README should mention {needle}"
    assert "Python 3.10+" not in readme


def test_pytest_ini_exposes_repo_root_to_console_script_invocation() -> None:
    ini = (ROOT / "pytest.ini").read_text(encoding="utf-8")
    assert re.search(r"^testpaths\s*=\s*tests\s*$", ini, flags=re.MULTILINE)
    assert re.search(r"^pythonpath\s*=\s*\.\s*$", ini, flags=re.MULTILINE)
    # Bare `pytest` puts its own bin/ dir at sys.path[0]; pythonpath = . must still resolve root packages.
    exe_name = "pytest.exe" if os.name == "nt" else "pytest"
    console = shutil.which(exe_name, path=str(Path(sys.executable).parent)) or shutil.which(exe_name)
    assert console, "pytest console script should be installed next to the test interpreter"
    proc = subprocess.run(
        [console, "--collect-only", "-q"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"bare pytest collection failed:\n{proc.stdout}\n{proc.stderr}"
    assert "ModuleNotFoundError" not in proc.stderr
