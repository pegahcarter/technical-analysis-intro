#!/usr/bin/env python3
"""Download the price history behind every chart into data/<name>.json.

Rows are [date, open, high, low, close, volume]. Prices are adjusted for splits
and not for dividends. Weekly and monthly rows carry the date of their last
trading day. Each file starts well before its chart does, so the averages have
a full window of history by the first candle shown.
"""
import datetime as dt
import json
import pathlib
import urllib.request

FILES = {
    # name: (ticker, period, first day, last day)
    "spy-monthly": ("SPY", "month", "1993-01-01", "2026-11-30"),
    "meta-daily": ("META", "day", "2019-04-01", "2024-06-28"),
    "shop-weekly": ("SHOP", "week", "2018-01-01", "2024-03-29"),
    "pypl-weekly": ("PYPL", "week", "2017-09-01", "2024-12-27"),
    "nvda-weekly": ("NVDA", "week", "2019-06-03", "2025-09-26"),
    "qqq-weekly": ("QQQ", "week", "2017-01-02", "2025-06-27"),
    "aapl-daily": ("AAPL", "day", "2022-06-01", "2023-12-29"),
    "nflx-daily": ("NFLX", "day", "2021-01-04", "2023-11-24"),
    "dis-daily": ("DIS", "day", "2019-10-01", "2022-08-31"),
    "ba-daily": ("BA", "day", "2022-02-01", "2024-06-28"),
}
URL = "https://query1.finance.yahoo.com/v8/finance/chart/{}?period1={}&period2={}&interval=1d"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data"


def epoch(day):
    return int(dt.datetime.fromisoformat(day).replace(tzinfo=dt.timezone.utc).timestamp())


def daily(ticker, first, last):
    url = URL.format(ticker, epoch(first), epoch(last) + 86400)
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        result = json.load(response)["chart"]["result"][0]
    quote = result["indicators"]["quote"][0]
    rows = []
    for i, stamp in enumerate(result["timestamp"]):
        values = [quote[k][i] for k in ("open", "high", "low", "close")]
        if None not in values:
            day = dt.datetime.fromtimestamp(stamp, dt.timezone.utc).date()
            rows.append([day, *values, quote["volume"][i] or 0])
    return rows


def group(rows, period):
    key = {
        "day": lambda d: d,
        "week": lambda d: d.isocalendar()[:2],
        "month": lambda d: (d.year, d.month),
    }[period]
    out = []
    for row in rows:
        if out and key(out[-1][0]) == key(row[0]):
            last = out[-1]
            out[-1] = [row[0], last[1], max(last[2], row[2]), min(last[3], row[3]), row[4], last[5] + row[5]]
        else:
            out.append(list(row))
    return out


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for name, (ticker, period, first, last) in FILES.items():
        rows = group(daily(ticker, first, last), period)
        body = ",\n".join(
            json.dumps([r[0].isoformat(), *(round(x, 2) for x in r[1:5]), r[5]], separators=(",", ":"))
            for r in rows
        )
        (OUT / f"{name}.json").write_text(f"[\n{body}\n]\n")
        print(name, len(rows), rows[0][0], rows[-1][0])
