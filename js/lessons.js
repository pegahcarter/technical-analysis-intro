import { CLOUD_SHIFT } from './indicators.js';
import { aboveAverage, allAgree, cloudBreak, crossover, divergence, lineCross } from './rules.js';

const FAST = '#257de0';
const SLOW = '#d9601a';
const EXTRA = '#6a4ce2';
const BUY = '#157f3b';
const SELL = '#c0271a';

const cloudLines = (r) => [
  { key: 'tenkan', name: 'Fast line (9 weeks)', color: FAST, values: r.tenkan },
  { key: 'kijun', name: 'Slow line (26 weeks)', color: SLOW, values: r.kijun },
];
const cloud = (r) => ({ a: r.nextA, b: r.nextB, shift: CLOUD_SHIFT });

// Each `view` receives the bars, the slider values and the index of the first bar shown.
export const LESSONS = {
  average: {
    file: 'spy-monthly', symbol: 'AMEX:SPY', from: '2006-01-01', to: '2010-04-30',
    sliders: [{ key: 'n', label: 'Months in the average', min: 3, max: 20, step: 1, value: 10 }],
    view: (bars, { n }) => {
      const r = aboveAverage(bars, n);
      return { holding: r.holding, lines: [{ key: 'avg', name: `${n}-month average`, color: FAST, values: r.avg }] };
    },
    buy: 'The month closed above the average. The trend has turned up.',
    sell: 'The month closed below the average. The trend has turned down.',
  },

  crossover: {
    file: 'meta-daily', symbol: 'NASDAQ:META', from: '2020-03-30', to: '2024-06-28', look: 'line',
    sliders: [
      { key: 'fast', label: 'Days in the fast average', min: 10, max: 90, step: 5, value: 50 },
      { key: 'slow', label: 'Days in the slow average', min: 100, max: 200, step: 10, value: 200 },
    ],
    notes: [{ time: '2022-02-03', text: 'News, 3 Feb 2022: −26% in a day' }],
    view: (bars, { fast, slow }) => {
      const r = crossover(bars, fast, slow);
      return {
        holding: r.holding,
        lines: [
          { key: 'fast', name: `${fast}-day average`, color: FAST, values: r.fast },
          { key: 'slow', name: `${slow}-day average`, color: SLOW, values: r.slow },
        ],
      };
    },
    buy: 'The fast line crossed above the slow line. Traders call this a golden cross.',
    sell: 'The fast line crossed below the slow line. Traders call this a death cross.',
  },

  divergence: {
    file: 'shop-weekly', symbol: 'NASDAQ:SHOP', from: '2021-04-01', to: '2024-03-28',
    view: (bars, _, from) => {
      const r = divergence(bars, from);
      const links = r.found.flatMap(({ side, a, b, at }) => {
        const edge = side === 'buy' ? 'low' : 'high';
        const shared = { from: a, to: b, shownAt: at, color: side === 'buy' ? BUY : SELL };
        return [
          { ...shared, a: bars[a][edge], b: bars[b][edge], pane: 0 },
          { ...shared, a: r.line[a], b: r.line[b], pane: 1 },
        ];
      });
      return {
        holding: r.holding,
        links,
        lines: [
          { key: 'hist', name: 'Gap between the two', color: '#a9d0b6', values: r.hist, pane: 1, hist: true },
          { key: 'macd', name: 'MACD line', color: FAST, values: r.line, pane: 1 },
          { key: 'signal', name: 'Signal line', color: SLOW, values: r.signal, pane: 1 },
        ],
      };
    },
    buy: 'Price made a lower low, MACD made a higher low, and the low held for five weeks. The selling is losing strength.',
    sell: 'Price made a higher high, MACD made a lower high, and the high stood for five weeks. The buying is losing strength.',
  },

  cloud: {
    file: 'pypl-weekly', symbol: 'NASDAQ:PYPL', from: '2020-04-01', to: '2024-06-28',
    notes: [{ time: '2022-02-04', text: 'News, 2 Feb 2022: −25% in a day' }],
    view: (bars) => {
      const r = cloudBreak(bars);
      return { holding: r.holding, cloud: cloud(r), lines: [] };
    },
    buy: 'The week closed above the cloud.',
    sell: 'The week closed below the cloud.',
  },

  lines: {
    file: 'nvda-weekly', symbol: 'NASDAQ:NVDA', from: '2021-04-01', to: '2025-03-28', log: true,
    view: (bars) => {
      const r = lineCross(bars);
      return { holding: r.holding, cloud: cloud(r), lines: cloudLines(r) };
    },
    buy: 'The fast line crossed above the slow line.',
    sell: 'The fast line crossed below the slow line.',
  },

  agree: {
    file: 'qqq-weekly', symbol: 'NASDAQ:QQQ', from: '2019-01-01', to: '2024-12-27',
    view: (bars) => {
      const r = allAgree(bars);
      return {
        holding: r.holding,
        checks: r.checks,
        cloud: cloud(r),
        lines: [
          ...cloudLines(r),
          { key: 'chikou', name: 'Price, drawn 26 weeks back', color: EXTRA, width: 1, values: bars.map((b) => b.close), shift: -CLOUD_SHIFT },
        ],
      };
    },
    buy: 'All four checks agree.',
    sell: 'Price and the fast line are both below the slow line.',
  },
};

export const CHECKS = [
  'Price is above the cloud',
  'Fast line is above the slow line',
  'The cloud ahead is green',
  'Price is above where it was 26 weeks ago',
];

export const QUIZ = [
  {
    file: 'nflx-daily', from: '2021-11-01', at: '2022-11-23', to: '2023-11-22', answer: 'buy',
    name: 'Netflix, November 2022',
    prompt: 'This stock lost more than half its value over the past year. What does the crossover rule say to do today?',
    after: 'The 50-day average had just crossed above the 200-day, so the rule said buy. A year later the stock was up 64%.',
  },
  {
    file: 'dis-daily', from: '2020-08-20', at: '2021-08-30', to: '2022-08-30', answer: 'sell',
    name: 'Disney, August 2021',
    prompt: 'You own this one. It is a household name, about 11% below its record close. What does the rule say today?',
    after: 'The 50-day average had just crossed below the 200-day, so the rule said sell. A year later the stock was down 38%.',
  },
  {
    file: 'ba-daily', from: '2022-12-20', at: '2023-12-20', to: '2024-06-20', answer: 'buy',
    name: 'Boeing, December 2023',
    prompt: 'This stock has jumped over the past two months. What does the rule say today?',
    after: 'The rule said buy, and it lost money. Two weeks later a panel blew off a Boeing jet in flight and the stock fell. The rule got out on 8 March, down 24%. You can follow a rule correctly and still lose, and it will happen often. That is why each trade has to be small.',
  },
];
