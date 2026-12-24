// Values before an indicator has a full window are null.

export const sma = (src, n) => {
  let sum = 0;
  return src.map((v, i) => {
    sum += v - (i >= n ? src[i - n] : 0);
    return i >= n - 1 ? sum / n : null;
  });
};

const smooth = (src, alpha) => {
  let prev;
  return src.map((v, i) => (prev = i ? alpha * v + (1 - alpha) * prev : v));
};

export const ema = (src, n) => smooth(src, 2 / (n + 1));

export const macd = (close, fast = 12, slow = 26, signal = 9) => {
  const a = ema(close, fast);
  const b = ema(close, slow);
  const line = a.map((v, i) => v - b[i]);
  const sig = ema(line, signal);
  return { line, signal: sig, hist: line.map((v, i) => v - sig[i]) };
};

export const rsi = (close, n = 14) => {
  const change = close.map((v, i) => (i ? v - close[i - 1] : 0));
  const up = smooth(change.map((c) => Math.max(c, 0)), 1 / n);
  const down = smooth(change.map((c) => Math.max(-c, 0)), 1 / n);
  return up.map((u, i) => (i < n ? null : 100 - 100 / (1 + u / down[i])));
};

export const bollinger = (close, n = 20, k = 2) => {
  const mid = sma(close, n);
  const sd = mid.map((m, i) => {
    if (m === null) return null;
    const window = close.slice(i - n + 1, i + 1);
    return Math.sqrt(window.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1));
  });
  const band = (sign) => mid.map((m, i) => (m === null ? null : m + sign * k * sd[i]));
  return { mid, upper: band(1), lower: band(-1) };
};

export const cmf = (bars, n = 20) => {
  const flow = bars.map((b) => ((2 * b.close - b.high - b.low) / (b.high - b.low + 1e-9)) * b.volume);
  const a = sma(flow, n);
  const v = sma(bars.map((b) => b.volume), n);
  return a.map((x, i) => (x === null ? null : x / v[i]));
};

const midpoint = (bars, n) =>
  bars.map((_, i) => {
    if (i < n - 1) return null;
    const window = bars.slice(i - n + 1, i + 1);
    return (Math.max(...window.map((b) => b.high)) + Math.min(...window.map((b) => b.low))) / 2;
  });

const shift = (src, n) => src.map((_, i) => (i >= n ? src[i - n] : null));

// TradingView draws the cloud 26 candles ahead counting the current one, a shift of 25.
export const CLOUD_SHIFT = 25;

export const ichimoku = (bars, fast = 9, base = 26, slow = 52) => {
  const tenkan = midpoint(bars, fast);
  const kijun = midpoint(bars, base);
  const nextA = tenkan.map((t, i) => (kijun[i] === null ? null : (t + kijun[i]) / 2));
  const nextB = midpoint(bars, slow);
  return {
    tenkan, kijun, nextA, nextB,
    spanA: shift(nextA, CLOUD_SHIFT),
    spanB: shift(nextB, CLOUD_SHIFT),
  };
};

export const atr = (bars, n = 14) =>
  sma(
    bars.map((b, i) => {
      const prev = i ? bars[i - 1].close : b.close;
      return Math.max(b.high - b.low, Math.abs(b.high - prev), Math.abs(b.low - prev));
    }),
    n,
  );

// Bricks use the median ATR as their size. A reversal needs a move of two bricks.
export const renko = (bars) => {
  const ranges = atr(bars).filter((v) => v !== null).sort((a, b) => a - b);
  const m = ranges.length / 2;
  const size = (ranges[Math.floor(m - 0.5)] + ranges[Math.floor(m)]) / 2;
  let top = Math.floor(bars[0].close / size) * size;
  let dir = 0;
  const bricks = [];
  for (const { close } of bars) {
    const gap = Math.trunc((close - top) / size);
    const step = Math.sign(gap);
    if (!step) continue;
    let count = Math.abs(gap);
    if (dir && step !== dir) {
      if (count < 2) continue;
      top += step * size;
      count -= 1;
    }
    dir = step;
    for (; count; count--) {
      bricks.push({ open: top, close: top + step * size });
      top += step * size;
    }
  }
  return { size, bricks };
};

// DeMark setup: closes in a row above (+) or below (-) the close four candles earlier.
export const tdSetup = (close) => {
  let run = 0;
  return close.map((v, i) => {
    const step = i < 4 ? 0 : Math.sign(v - close[i - 4]);
    run = step === 0 ? 0 : Math.sign(run) === step ? run + step : step;
    return run;
  });
};
