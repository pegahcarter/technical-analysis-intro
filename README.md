# Intro to Technical Analysis

[![Test](https://github.com/pegahcarter/technical-analysis-intro/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/pegahcarter/technical-analysis-intro/actions/workflows/test.yml)

An interactive introduction to reading price charts, written for people who trade on the news: https://pegahcarter.github.io/technical-analysis-intro/

[![A chart of Meta's share price from 2020 to 2024 with its 50-day and 200-day averages. Arrows mark where the crossover rule bought in June 2020, sold in December 2021 and bought again in March 2023.](images/preview.png)](https://pegahcarter.github.io/technical-analysis-intro/#averages)

It covers what the research says, two moving average lessons, a gallery of other tools, three Ichimoku lessons, a short quiz, a live chart, a list of places to keep learning and a suggested workstation. Every lesson marks where its rule would have bought and sold. The examples were picked because they are clear, so they look better than an average trade would. This is for learning and is not financial advice.

## Run it

There is no build step. Serve the folder and open http://localhost:8123:

```bash
python3 -m http.server 8123
```

Run the tests (checked on Node 22):

```bash
node --test
```

## Layout

- `index.html`: all of the text
- `js/lessons.js`: the lesson and quiz examples
- `js/rules.js`: the buy and sell rules, which only use prices known on that day
- `js/indicators.js`: the indicator math, tested against [ta-indicators](https://github.com/pegahcarter/ta-indicators)
- `js/chart.js`, `js/gallery.js`, `js/live.js`: the charts
- `js/progress.js`: the section toolbar and the reading time meter
- `images/preview.png`: the picture shown when the site is shared, and in this README
- `data/`: price history, written by `scripts/fetch_data.py`
- `.github/workflows/test.yml`: runs the tests on every pull request and push to `main`
- `test/ta-indicators.json`: expected indicator values, written by `scripts/make_fixture.py`

## Credits

- Code: [MIT](LICENSE)
- Charts: [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts), Apache 2.0, in `vendor/`. The live chart is TradingView's Advanced Chart widget.
- Font: Atkinson Hyperlegible Next, SIL Open Font License, in `fonts/`
- Prices: Yahoo Finance, adjusted for splits and not for dividends. The MIT licence does not cover them.
