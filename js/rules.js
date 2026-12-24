import { CLOUD_SHIFT, ichimoku, macd, sma } from './indicators.js';

// A rule turns price bars into `holding`: true while it owns the stock, null
// while it has too little history to say. Every rule uses only bars up to the
// one it is judging, so no signal depends on what happened later.

const track = (bars, start, decide) => {
  let state = start;
  return bars.map((_, i) => (state = decide(i, state)));
};

export const aboveAverage = (bars, n) => {
  const avg = sma(bars.map((b) => b.close), n);
  return { avg, holding: avg.map((a, i) => (a === null ? null : bars[i].close > a)) };
};

export const crossover = (bars, fast, slow) => {
  const close = bars.map((b) => b.close);
  const f = sma(close, fast);
  const s = sma(close, slow);
  return { fast: f, slow: s, holding: s.map((v, i) => (v === null || f[i] === null ? null : f[i] > v)) };
};

const pivots = (values, k, better) =>
  values.flatMap((v, i) => {
    if (i < k || i >= values.length - k) return [];
    const around = values.slice(i - k, i + k + 1);
    return around.every((x) => x === v || better(v, x)) ? [i] : [];
  });

// Price makes a new extreme and MACD does not. The signal waits `k` bars, which is
// when the extreme is known to have held, and for MACD to be on the matching side
// of its signal line. The rule starts at bar `from` already owning the stock, and
// divergences before then are ignored.
export const divergence = (bars, from = 0, k = 5) => {
  const m = macd(bars.map((b) => b.close));
  const find = (values, side) => {
    const beyond = (a, b) => (side === 'buy' ? a < b : a > b);
    const p = pivots(values, k, beyond);
    return p.slice(1).flatMap((b, j) => {
      const a = p[j];
      if (!beyond(values[b], values[a]) || !beyond(m.line[a], m.line[b])) return [];
      for (let at = b + k; at <= b + 3 * k && at < bars.length; at++) {
        if (beyond(m.signal[at], m.line[at])) return [{ side, a, b, at }];
      }
      return [];
    });
  };
  const found = [
    ...find(bars.map((b) => b.low), 'buy'),
    ...find(bars.map((b) => b.high), 'sell'),
  ].filter((d) => d.at > from).sort((x, y) => x.at - y.at);
  const holding = track(bars, null, (i, was) => {
    if (i <= from) return i === from ? true : null;
    const hit = found.find((d) => d.at === i);
    return hit ? hit.side === 'buy' : was;
  });
  return { ...m, found, holding };
};

export const cloudBreak = (bars) => {
  const ich = ichimoku(bars);
  const holding = track(bars, null, (i, was) => {
    const { spanA: { [i]: a }, spanB: { [i]: b } } = ich;
    if (a === null || b === null) return null;
    if (bars[i].close > Math.max(a, b)) return true;
    if (bars[i].close < Math.min(a, b)) return false;
    return was ?? false;
  });
  return { ...ich, holding };
};

export const lineCross = (bars) => {
  const ich = ichimoku(bars);
  return { ...ich, holding: ich.kijun.map((k, i) => (k === null ? null : ich.tenkan[i] > k)) };
};

export const allAgree = (bars) => {
  const ich = ichimoku(bars);
  const { tenkan, kijun, nextA, nextB, spanA, spanB } = ich;
  const checks = bars.map((b, i) => (spanB[i] === null ? null : [
    b.close > Math.max(spanA[i], spanB[i]),
    tenkan[i] > kijun[i],
    nextA[i] > nextB[i],
    b.close > bars[i - CLOUD_SHIFT].close,
  ]));
  const holding = track(bars, null, (i, was) => {
    if (!checks[i]) return null;
    if (!was) return checks[i].every(Boolean);
    return !(bars[i].close < kijun[i] && tenkan[i] < kijun[i]);
  });
  return { ...ich, checks, holding };
};

/** Buys and sells: the bars where `holding` changes. */
export const signals = (holding) =>
  holding.flatMap((h, i) => {
    const before = i ? holding[i - 1] : null;
    if (h === null || before === null || h === before) return [];
    return [{ i, side: h ? 'buy' : 'sell' }];
  });

const drawdown = (curve) => {
  let peak = 0;
  return Math.min(...curve.map((v) => v / (peak = Math.max(peak, v)) - 1));
};

/** The rule against buying and holding, over every bar the rule can judge. */
export const score = (bars, holding) => {
  const start = holding.findIndex((h) => h !== null);
  const rule = [1];
  const hold = [1];
  for (let i = start + 1; i < bars.length; i++) {
    const move = bars[i].close / bars[i - 1].close;
    rule.push(rule.at(-1) * (holding[i - 1] ? move : 1));
    hold.push(hold.at(-1) * move);
  }
  const years = (Date.parse(bars.at(-1).time) - Date.parse(bars[start].time)) / (365.25 * 864e5);
  const yearly = (curve) => curve.at(-1) ** (1 / years) - 1;

  const results = [];
  let bought = null;
  for (const s of signals(holding)) {
    if (s.side === 'buy') bought = s.i;
    else if (bought !== null) results.push(bars[s.i].close / bars[bought].close - 1);
  }
  const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  const wins = results.filter((r) => r > 0);
  return {
    from: bars[start].time,
    trades: results.length,
    wins: wins.length,
    averageWin: mean(wins),
    averageLoss: mean(results.filter((r) => r <= 0)),
    rule: { yearly: yearly(rule), worst: drawdown(rule) },
    hold: { yearly: yearly(hold), worst: drawdown(hold) },
  };
};
