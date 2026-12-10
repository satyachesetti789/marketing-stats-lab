# SignalLab — Marketing Statistics (Option 1: Streamlit)

An interactive, free-to-run learning app for **marketing, media, and marketing-science statistics**.
Plain language first, formulas one click away.

## What's inside (4 labs)

1. **A/B test: real or noise?** — two-proportion z-test, p-values, power, sample size, and a "run 100 experiments" simulator.
2. **Ad memory & diminishing returns** — geometric adstock + Hill saturation curve (the core of media mix models), with marginal vs. average return.
3. **Reach & frequency** — how impressions pile up on heavy users, why reach flattens, and what a frequency cap does.
4. **Incrementality (holdout lift)** — reported ROAS vs. incremental ROAS (iROAS) and why selection bias makes retargeting look better than it is.

## Run it locally (free)

```bash
# 1. Install Python 3.10+ (https://www.python.org/downloads/)
# 2. Install dependencies
pip install -r requirements.txt

# 3. Run the app
streamlit run app.py
```

Then open the URL shown in your terminal (usually http://localhost:8501).

## Deploy it free online (Streamlit Community Cloud)

This is the easiest free hosting option.

1. Create a free GitHub account at https://github.com (if you don't have one).
2. Create a new **public** repository (e.g. `signallab-marketing-stats`).
3. Upload these files to the repo: `app.py`, `requirements.txt`, and the `.streamlit/config.toml` folder/file.
4. Create a free account at https://share.streamlit.io using your GitHub account.
5. Click **"New app"** → select your repo → set **Main file path** to `app.py` → click **Deploy**.
6. In a minute or two you'll get a free public URL like `https://your-app.streamlit.app`.

> Streamlit Community Cloud is free for public apps. No credit card required.

## Other free hosting options

- **Hugging Face Spaces (free):** create a new Space, pick the "Streamlit" SDK, upload the same files. Free public URL.
- **Render (free tier):** deploy as a web service with start command `streamlit run app.py --server.port $PORT --server.address 0.0.0.0`.

## Customise it

- Edit the numbers, presets, or copy in `app.py` to match your own campaigns.
- Add a CSV upload (`st.file_uploader`) to analyse real campaign data.
- The math is plain NumPy/SciPy — easy to extend with Bayesian tests (PyMC), MMM libraries, or your own models.
