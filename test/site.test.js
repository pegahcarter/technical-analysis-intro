import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { bollinger, cmf, ichimoku, renko, rsi, sma } from '../js/indicators.js';
import { LESSONS, QUIZ } from '../js/lessons.js';
import { sectionAt, timeLeft, wordsLeft } from '../js/progress.js';
import { crossover, score, signals } from '../js/rules.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const load = (name) =>
  read(`../data/${name}.json`).map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }));
const barAt = (bars, date) => bars.findIndex((b) => b.time >= date);

const lessonSignals = (key) => {
  const lesson = LESSONS[key];
  const bars = load(lesson.file);
  const from = barAt(bars, lesson.from);
  const values = Object.fromEntries((lesson.sliders ?? []).map((s) => [s.key, s.value]));
  const { holding } = lesson.view(bars, values);
  return signals(holding)
    .filter((s) => s.i >= from && bars[s.i].time <= lesson.to)
    .map((s) => `${s.side} ${bars[s.i].time} ${bars[s.i].close}`);
};

test('indicators match ta-indicators', () => {
  const want = read('./ta-indicators.json');
  const bars = load('aapl-daily');
  const close = bars.map((b) => b.close);
  const bands = bollinger(close);
  const got = {
    sma50: sma(close, 50), rsi14: rsi(close), cmf20: cmf(bars),
    upper: bands.upper, lower: bands.lower, ...ichimoku(bars),
  };
  for (const [name, values] of Object.entries(want)) {
    if (!Array.isArray(values) || name === 'brickCloses') continue;
    got[name].slice(-values.length).forEach((v, i) =>
      assert.ok(Math.abs(v - values[i]) < 1e-3, `${name}[${i}]: ${v} is not ${values[i]}`));
  }
  const { size, bricks } = renko(bars);
  assert.ok(Math.abs(size - want.brickSize) < 1e-9);
  assert.deepEqual(bricks.map((b) => b.close.toFixed(6)), want.brickCloses.map((v) => v.toFixed(6)));
});

test('each lesson gives the expected signals', () => {
  assert.deepEqual(lessonSignals('average'), ['sell 2007-12-31 146.21', 'buy 2009-06-30 91.95']);
  assert.deepEqual(lessonSignals('crossover'), ['buy 2020-06-03 230.16', 'sell 2021-12-10 329.75', 'buy 2023-03-02 174.53']);
  assert.deepEqual(lessonSignals('cloud'), ['buy 2020-04-17 111.85', 'sell 2021-11-12 208.3']);
  assert.deepEqual(lessonSignals('lines'), [
    'buy 2021-05-14 14.24', 'sell 2022-02-04 24.32', 'buy 2022-12-16 16.57',
    'sell 2023-12-15 48.89', 'buy 2024-01-05 49.1', 'sell 2025-03-14 121.67',
  ]);
  assert.deepEqual(lessonSignals('agree'), ['buy 2019-04-05 184.66', 'sell 2022-01-28 351.8', 'buy 2023-05-19 336.51']);
});

test('quoted lows and gains match the data', () => {
  const lowest = (name, from, to) => Math.min(...load(name).filter((b) => b.time >= from && b.time <= to).map((b) => b.close));
  assert.equal(lowest('meta-daily', '2022-01-01', '2023-12-31'), 88.91);
  assert.equal((336.51 / lowest('qqq-weekly', '2022-01-28', '2023-05-19') - 1).toFixed(2), '0.29');
  assert.ok(Math.max(...load('pypl-weekly').filter((b) => b.time >= '2021-06-21' && b.time <= '2021-09-22').map((b) => b.close)) > 300);

  const news = (date) => {
    const bars = load('meta-daily');
    const i = barAt(bars, date);
    return (bars[i].close / bars[i - 1].close - 1).toFixed(2);
  };
  assert.equal(news('2022-02-03'), '-0.26');
});

test('the 10-month rule earns a little less than holding, with a much smaller worst fall', () => {
  const bars = load('spy-monthly');
  const s = score(bars, LESSONS.average.view(bars, { n: 10 }).holding);
  assert.ok(s.rule.yearly < s.hold.yearly && s.hold.yearly - s.rule.yearly < 0.01);
  assert.ok(s.rule.worst > s.hold.worst / 2);
});

test('each practice round stops on the day of its signal', () => {
  const change = { 'nflx-daily': '0.64', 'dis-daily': '-0.38' };
  for (const q of QUIZ) {
    const bars = load(q.file);
    const at = barAt(bars, q.at);
    const hit = signals(crossover(bars, 50, 200).holding).find((s) => s.i === at);
    assert.equal(hit?.side, q.answer, q.name);
    if (change[q.file]) assert.equal((bars[barAt(bars, q.to)].close / bars[at].close - 1).toFixed(2), change[q.file]);
  }
});

test('no signal uses a later price', () => {
  for (const [key, lesson] of Object.entries(LESSONS)) {
    const bars = load(lesson.file);
    const from = barAt(bars, lesson.from);
    const to = barAt(bars, lesson.to);
    const values = Object.fromEntries((lesson.sliders ?? []).map((s) => [s.key, s.value]));
    const full = lesson.view(bars, values).holding;
    for (let end = from + 1; end <= to; end += 7) {
      const known = lesson.view(bars.slice(0, end + 1), values).holding;
      assert.equal(known[end], full[end], `${key} at ${bars[end].time}`);
    }
  }
});

test('the share preview exists and has the size its tags give', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const tag = (name) => html.match(new RegExp(`<meta property="${name}" content="([^"]*)">`))?.[1];
  const [page, image] = [tag('og:url'), tag('og:image')];
  assert.ok(image.startsWith(page), `${image} is not under ${page}`);
  const png = readFileSync(new URL(`../${image.slice(page.length)}`, import.meta.url));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  // A PNG header holds the width at byte 16 and the height at byte 20.
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [tag('og:image:width'), tag('og:image:height')].map(Number));
});

test('the toolbar follows the page and the meter counts down', () => {
  assert.deepEqual([50, 100, 250, 900].map((line) => sectionAt([100, 200, 300], line)), [-1, 0, 1, 2]);
  const blocks = [{ words: 300, bottom: 100 }, { words: 101, bottom: 200 }];
  assert.deepEqual([0, 100, 200].map((line) => timeLeft(wordsLeft(blocks, line))), ['3 min left', '1 min left', 'Finished']);
});
