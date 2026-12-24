# /// script
# requires-python = ">=3.9"
# dependencies = ["ta-indicators==1.0.1"]
# ///
"""Write test/ta-indicators.json: what ta-indicators gives for data/aapl-daily.json.

The JavaScript indicators are tested against these numbers.
Run with `uv run scripts/make_fixture.py`.
"""
import json
import pathlib

import matplotlib

matplotlib.use("Agg")

import pandas as pd
from ta_indicators.indicators import Bollinger, Ichimoku, Renko, cmf, ema, rsi, sma

ROOT = pathlib.Path(__file__).resolve().parent.parent
rows = json.loads((ROOT / "data/aapl-daily.json").read_text())
df = pd.DataFrame(rows, columns=["date", "open", "high", "low", "close", "volume"])
df["date"] = pd.to_datetime(df["date"])
df["volume"] = df["volume"].astype(float)

bands = Bollinger(df).build(n=20, ndev=2)
cloud = Ichimoku(df).build(9, 26, 52, 25)
bricks = Renko(df)
size = bricks.set_brick_size()
built = bricks.build()

TAIL = 60


def last(series, end=None):
    return [float(v) for v in list(series)[:end][-TAIL:]]


out = {
    "sma50": last(sma(df["close"], 50)),
    "ema26": last(ema(df["close"], 26)),
    "rsi14": last(rsi(df["close"], 14)),
    "cmf20": last(cmf(df, 20)),
    "upper": last(bands["h_band"]),
    "lower": last(bands["l_band"]),
    # The last 25 rows are future dates for the cloud.
    "tenkan": last(cloud["tenkan"], -25),
    "kijun": last(cloud["kijun"], -25),
    "spanA": last(cloud["senkou_a"], -25),
    "spanB": last(cloud["senkou_b"], -25),
    "brickSize": float(size),
    "brickCloses": [float(p) for p in built["price"][1:]],
}
(ROOT / "test/ta-indicators.json").write_text(json.dumps(out, indent=1) + "\n")
