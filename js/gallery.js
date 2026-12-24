import { COLOR, arrow, barAt, dollars, loadBars, smallChart } from './chart.js';
import { bollinger, cmf, renko, rsi, tdSetup } from './indicators.js';
import { crossover, signals } from './rules.js';

const SOURCE = 'https://github.com/pegahcarter/ta-indicators/blob/master/ta_indicators/indicators/';

const TOOLS = [
  {
    name: 'Support and resistance',
    text: 'Prices where a stock keeps turning around. Apple stalled below $157 for weeks, then ran once it broke through.',
    draw: ({ chart, bars }) => {
      const s = chart.candles(bars);
      chart.level(s, 157, COLOR.fast);
    },
  },
  {
    name: 'Bollinger Bands', file: 'bollinger.py',
    text: 'A band around the average that widens when the stock gets jumpy and narrows when it goes quiet. A tight squeeze often comes before a big move.',
    draw: ({ chart, bars, points, all }) => {
      const b = bollinger(all.map((x) => x.close));
      chart.candles(bars);
      chart.line(points(b.upper), COLOR.fast);
      chart.line(points(b.mid), COLOR.slow, { lineWidth: 1 });
      chart.line(points(b.lower), COLOR.fast);
    },
  },
  {
    name: 'RSI', file: 'rsi.py',
    text: 'A 0 to 100 speedometer. Above 70 means it has climbed very fast, below 30 means it has fallen very fast.',
    draw: ({ chart, bars, points, all }) => {
      chart.candles(bars);
      // Only the two levels are labeled: other ticks would sit under them.
      const formatter = (v) => (v === 70 || v === 30 ? String(v) : '');
      const s = chart.line(points(rsi(all.map((x) => x.close))), COLOR.extra, { priceFormat: { type: 'custom', formatter } }, 1);
      chart.level(s, 70, COLOR.sell);
      chart.level(s, 30, COLOR.buy);
    },
  },
  {
    name: 'Renko bricks', file: 'renko.py',
    text: 'Ignores time. A new brick appears only when price moves a set amount, so small wiggles vanish.',
    draw: ({ chart, bars }) => {
      const { bricks } = renko(bars);
      // Bricks have no dates, so they sit on consecutive placeholder days.
      const at = (i) => new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10);
      const s = chart.candles(bricks.map((b, i) => ({
        time: at(i), open: b.open, close: b.close, high: Math.max(b.open, b.close), low: Math.min(b.open, b.close),
      })));
      s.applyOptions({ upColor: '#a9d0b6', borderUpColor: COLOR.buy, downColor: '#e3b2ab', borderDownColor: COLOR.sell });
      chart.chart.timeScale().applyOptions({ visible: false });
      chart.chart.applyOptions({ crosshair: { vertLine: { labelVisible: false } } });
    },
  },
  {
    name: 'TD Sequential', file: 'td_sequential.py',
    text: 'Counts days in a row that close above or below the close four days earlier. A count of 9 hints that the move is tired.',
    draw: ({ chart, bars, all, from }) => {
      const run = tdSetup(all.map((x) => x.close)).slice(from);
      const s = chart.candles(bars);
      chart.mark(s, bars.flatMap((b, i) => (Math.abs(run[i]) === 9 ? [arrow(b.time, run[i] < 0 ? 'buy' : 'sell', '9')] : [])));
    },
  },
  {
    name: 'Chaikin Money Flow', file: 'cmf.py',
    text: 'Adds trading volume to the picture. Green means the heavy trading happened on strong closes, red on weak ones.',
    draw: ({ chart, bars, points, all }) => {
      chart.candles(bars);
      chart.columns(points(cmf(all)).map((p) => ({ ...p, color: p.value < 0 ? COLOR.barDown : COLOR.barUp })), 1);
    },
  },
];

export const drawGallery = async (root) => {
  const all = await loadBars('aapl-daily');
  const from = barAt(all, '2022-12-01');
  const to = barAt(all, '2023-11-30');
  const bars = all.slice(from, to + 1);
  const points = (values) => bars.map((b, i) => ({ time: b.time, value: values[from + i] }));

  for (const tool of TOOLS) {
    const card = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = tool.name;
    const canvas = document.createElement('div');
    canvas.className = 'canvas small';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${tool.name} on Apple, December 2022 to November 2023`);
    const text = document.createElement('p');
    text.textContent = tool.text;
    card.append(title, canvas, text);
    if (tool.file) {
      const link = document.createElement('a');
      link.href = SOURCE + tool.file;
      link.textContent = 'See the math';
      card.append(link);
    }
    root.append(card);
    const chart = smallChart(canvas);
    tool.draw({ chart, bars, points, all, from });
    chart.fit();
  }
};

export const drawOpening = async (el) => {
  const all = await loadBars('meta-daily');
  const from = barAt(all, '2021-08-02');
  const to = barAt(all, '2022-04-29');
  const bars = all.slice(from, to + 1);
  const { fast, slow, holding } = crossover(all, 50, 200);
  const points = (values) => bars.map((b, i) => ({ time: b.time, value: values[from + i] }));
  const chart = smallChart(el);
  const price = chart.line(points(all.map((b) => b.close)), COLOR.ink, dollars);
  chart.line(points(fast), COLOR.fast);
  chart.line(points(slow), COLOR.slow);
  chart.mark(price, [
    ...signals(holding).filter((s) => s.i >= from && s.i <= to).map((s) => arrow(all[s.i].time, s.side)),
    { time: '2022-02-03', position: 'belowBar', shape: 'circle', color: COLOR.news, size: 1, text: 'News' },
  ]);
  chart.fit();
};
