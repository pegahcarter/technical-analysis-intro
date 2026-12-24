import {
  CandlestickSeries, HistogramSeries, LineSeries, LineStyle, PriceScaleMode,
  createChart, createSeriesMarkers,
} from '../vendor/lightweight-charts-5.4.0.mjs';

export const COLOR = {
  ink: '#16202c', muted: '#5a6675', grid: '#eaeef2', candle: '#8793a1',
  fast: '#257de0', slow: '#d9601a', extra: '#6a4ce2',
  buy: '#157f3b', sell: '#c0271a', news: '#5a6675',
  barUp: '#a9d0b6', barDown: '#e3b2ab',
  cloudUp: 'rgba(21,127,59,.20)', cloudDown: 'rgba(192,39,26,.18)', out: '#cfd6de',
};

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const day = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
export const money = (v) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (v, digits = 0) => `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toFixed(digits)}%`;

const cache = new Map();
export const loadBars = (name) => {
  if (!cache.has(name)) {
    cache.set(name, fetch(`data/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`data/${name}.json: ${r.status}`);
      return r.json();
    }).then((rows) => rows.map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }))));
  }
  return cache.get(name);
};

/** Index of the first bar on or after `date`, or the last bar. */
export const barAt = (bars, date) => {
  const i = bars.findIndex((b) => b.time >= date);
  return i < 0 ? bars.length - 1 : i;
};

// Draws under the candles: the Ichimoku cloud, and a strip along the bottom that
// is green while the rule owns the stock.
class Backdrop {
  data = { cloud: [], strip: [] };

  attached({ chart, series, requestUpdate }) {
    Object.assign(this, { chart, series, requestUpdate });
  }

  update(data) {
    this.data = data;
    this.requestUpdate?.();
  }

  paneViews() {
    const draw = (target) => target.useBitmapCoordinateSpace((scope) => this.paint(scope));
    return [{ zOrder: () => 'bottom', renderer: () => ({ draw }) }];
  }

  paint({ context: ctx, bitmapSize, horizontalPixelRatio: hr, verticalPixelRatio: vr }) {
    const scale = this.chart.timeScale();
    const x = (time) => scale.timeToCoordinate(time) * hr;
    const y = (price) => this.series.priceToCoordinate(price) * vr;

    const fill = (points, up) => {
      ctx.beginPath();
      points.forEach((p) => ctx.lineTo(p.x, p.a));
      [...points].reverse().forEach((p) => ctx.lineTo(p.x, p.b));
      ctx.closePath();
      ctx.fillStyle = up ? COLOR.cloudUp : COLOR.cloudDown;
      ctx.fill();
    };
    let run = [];
    let runUp = null;
    for (const c of this.data.cloud) {
      const p = { x: x(c.time), a: y(c.a), b: y(c.b) };
      const up = c.a >= c.b;
      if (run.length && up !== runUp) {
        const q = run.at(-1);
        const t = (q.a - q.b) / (q.a - q.b - (p.a - p.b));
        const height = q.a + t * (p.a - q.a);
        const cross = { x: q.x + t * (p.x - q.x), a: height, b: height };
        fill([...run, cross], runUp);
        run = [cross];
      }
      run.push(p);
      runUp = up;
    }
    if (run.length > 1) fill(run, runUp);

    const height = 7 * vr;
    const half = (scale.options().barSpacing / 2) * hr;
    for (const s of this.data.strip) {
      const left = Math.max(0, x(s.from) - half);
      ctx.fillStyle = s.holding ? COLOR.buy : COLOR.out;
      ctx.fillRect(left, bitmapSize.height - height, x(s.to) + half - left, height);
    }
  }
}

const base = (el, options = {}) =>
  createChart(el, {
    autoSize: true,
    layout: {
      background: { color: '#ffffff' }, textColor: COLOR.muted, fontSize: 13,
      fontFamily: '"Atkinson Hyperlegible Next", system-ui, sans-serif',
      panes: { separatorColor: '#d8dee5', enableResize: false },
    },
    grid: { vertLines: { visible: false }, horzLines: { color: COLOR.grid } },
    rightPriceScale: { borderVisible: false },
    timeScale: { borderVisible: false, minBarSpacing: 0.1 },
    localization: { timeFormatter: day },
    // The wheel and vertical swipes stay with the page.
    handleScroll: { mouseWheel: false, vertTouchDrag: false },
    handleScale: { mouseWheel: false, axisPressedMouseMove: false },
    ...options,
  });

/** Options for a series that shows a price. */
export const dollars = {
  priceFormat: { type: 'custom', minMove: 0.01, formatter: (v) => `$${v.toFixed(v && Math.abs(v) < 10 ? 2 : 0)}` },
};

const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };

// Shows `count` bars with room at the edges for labels, now and at every resize.
// fitContent() would leave out trailing bars that have no price yet.
const keepFitted = (chart, count) => {
  const scale = chart.timeScale();
  const fit = () => scale.setVisibleLogicalRange({ from: -0.03 * count(), to: 1.02 * count() });
  scale.subscribeSizeChange(fit);
  return fit;
};

const candleStyle = {
  ...dollars,
  upColor: '#ffffff', downColor: COLOR.candle,
  borderUpColor: COLOR.candle, borderDownColor: COLOR.candle,
  wickUpColor: COLOR.candle, wickDownColor: COLOR.candle,
  priceLineVisible: false, lastValueVisible: false,
};

export const arrow = (time, side, text = side.toUpperCase()) => ({
  time, text, size: 1.6, color: COLOR[side],
  position: side === 'buy' ? 'belowBar' : 'aboveBar',
  shape: side === 'buy' ? 'arrowUp' : 'arrowDown',
});

/**
 * A lesson chart. `view` holds full-length arrays that line up with `bars`:
 *   lines   [{ key, name, color, values, pane?, width?, hist?, shift? }]
 *   cloud   { a, b, shift }, drawn `shift` bars ahead
 *   holding true / false / null per bar
 *   links   [{ from, to, a, b, pane, color, shownAt }], straight segments
 *   notes   [{ time, text }], news markers
 *   signals [{ i, side }]
 * `show(cut)` draws everything known at bar `cut` and nothing later.
 */
export const lessonChart = (el, { bars, from, to, look = 'candles', log = false, onHover }) => {
  const chart = base(el);
  const price = look === 'line'
    ? chart.addSeries(LineSeries, { ...quiet, ...dollars, color: COLOR.ink, lineWidth: 1 })
    : chart.addSeries(CandlestickSeries, candleStyle);
  const backdrop = new Backdrop();
  price.attachPrimitive(backdrop);
  price.priceScale().applyOptions({
    mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
    scaleMargins: { top: 0.12, bottom: 0.12 },
  });
  const markers = createSeriesMarkers(price, []);

  let view;
  let extra = [];
  let cut = to;
  let end = to;
  const hidden = new Set();
  const fit = keepFitted(chart, () => end - from + 1);

  const pointsFor = (line) => {
    const move = line.shift ?? 0;
    const points = [];
    for (let i = Math.max(0, from - move); i <= cut; i++) {
      const target = i + move;
      const value = line.values[i];
      if (value === null || target < from || target > end) continue;
      const point = { time: bars[target].time, value };
      if (line.hist) point.color = value < 0 ? COLOR.barDown : COLOR.barUp;
      points.push(point);
    }
    return points;
  };

  const cloudFor = ({ a, b, shift }) => {
    const points = [];
    for (let i = Math.max(0, from - shift); i <= cut && i + shift <= end; i++) {
      if (a[i] !== null && b[i] !== null) points.push({ time: bars[i + shift].time, a: a[i], b: b[i] });
    }
    return points;
  };

  const show = (at) => {
    cut = Math.max(from, Math.min(at, to));

    // Bars after `cut` keep their place on the time axis with no price.
    price.setData(bars.slice(from, end + 1).map((b, k) => {
      if (from + k > cut) return { time: b.time };
      return look === 'line' ? { time: b.time, value: b.close } : b;
    }));

    for (const { line, link, series } of extra) {
      if (link) {
        series.setData(cut < link.shownAt ? [] : [
          { time: bars[link.from].time, value: link.a },
          { time: bars[link.to].time, value: link.b },
        ]);
      } else {
        series.setData(pointsFor(line));
        series.applyOptions({ visible: !hidden.has(line.key) });
      }
    }

    const strip = [];
    for (let i = from; i <= cut; i++) {
      const holding = Boolean(view.holding[i]);
      if (strip.at(-1)?.holding === holding) strip.at(-1).to = bars[i].time;
      else strip.push({ from: bars[i].time, to: bars[i].time, holding });
    }
    backdrop.update({ strip, cloud: view.cloud && !hidden.has('cloud') ? cloudFor(view.cloud) : [] });

    markers.setMarkers([
      ...view.signals.filter((s) => s.i >= from && s.i <= cut).map((s) => arrow(bars[s.i].time, s.side)),
      ...(view.notes ?? []).filter((n) => n.time <= bars[cut].time).map((n) => ({
        time: n.time, text: 'News', position: 'belowBar', shape: 'circle', color: COLOR.news, size: 0.8,
      })),
    ].sort((a, b) => (a.time < b.time ? -1 : 1)));

    // New data scrolls the chart to its last price.
    fit();
  };

  const setView = (next) => {
    view = next;
    const reach = Math.max(0, view.cloud?.shift ?? 0);
    end = Math.min(bars.length - 1, to + reach);
    extra.forEach(({ series }) => chart.removeSeries(series));
    extra = [
      ...view.lines.map((line) => ({
        line,
        series: line.hist
          ? chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, line.pane ?? 0)
          : chart.addSeries(LineSeries, { ...quiet, color: line.color, lineWidth: line.width ?? 2 }, line.pane ?? 0),
      })),
      ...(view.links ?? []).map((link) => ({
        link,
        series: chart.addSeries(LineSeries, { ...quiet, color: link.color, lineWidth: 3, lineStyle: LineStyle.Dashed }, link.pane),
      })),
    ];
    if (chart.panes().length > 1) {
      chart.panes()[0].setStretchFactor(2.2);
      chart.panes()[1].setStretchFactor(1);
    }
    show(cut);
  };

  chart.subscribeCrosshairMove(({ time }) => {
    const i = time ? bars.findIndex((b) => b.time === time) : -1;
    onHover?.(i < 0 ? cut : Math.min(i, cut));
  });

  return {
    setView,
    show,
    toggle: (key) => {
      if (!hidden.delete(key)) hidden.add(key);
      show(cut);
      return !hidden.has(key);
    },
    get cut() { return cut; },
  };
};

/** A small, still chart for the gallery and the opening. */
export const smallChart = (el) => {
  const chart = base(el, { handleScroll: false, handleScale: false });
  // The page footer carries the TradingView link; the logo would cover these.
  chart.applyOptions({ layout: { attributionLogo: false } });
  let count = 0;
  const add = (type, options, pane, data) => {
    const series = chart.addSeries(type, options, pane);
    series.setData(data);
    count = Math.max(count, data.length);
    return series;
  };
  return {
    chart,
    candles: (bars) => add(CandlestickSeries, candleStyle, 0, bars),
    line: (points, color, options = {}, pane = 0) =>
      add(LineSeries, { ...quiet, color, lineWidth: 2, ...options }, pane, points),
    columns: (points, pane = 0) =>
      add(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane, points),
    level: (series, price, color) =>
      series.createPriceLine({ price, color, lineWidth: 2, lineStyle: LineStyle.Dashed, axisLabelVisible: true }),
    mark: (series, list) => createSeriesMarkers(series, list),
    fit: keepFitted(chart, () => count),
  };
};
