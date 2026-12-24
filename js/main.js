import { barAt, day, lessonChart, loadBars, money, percent } from './chart.js';
import { drawGallery, drawOpening } from './gallery.js';
import { CHECKS, LESSONS, QUIZ } from './lessons.js';
import { mountLive } from './live.js';
import { mountProgress } from './progress.js';
import { crossover, score, signals } from './rules.js';

const node = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Steps `chart` forward from its current bar and calls `done(i)` at `stop`. */
const play = (chart, stop, perSecond, done) => {
  let frame;
  if (still.matches) {
    chart.show(stop);
    done();
    return () => {};
  }
  const start = performance.now();
  const first = chart.cut;
  const tick = (now) => {
    const i = Math.min(stop, first + Math.floor(((now - start) / 1000) * perSecond));
    if (i !== chart.cut) chart.show(i);
    if (i >= stop) done();
    else frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
};

const tradeRows = (bars, list, from, to) => {
  const rows = [];
  let last = null;
  for (const s of list) {
    const { time, close } = bars[s.i];
    const move = last && close / last.close - 1;
    let result;
    if (!last) result = s.side === 'sell' ? 'Owned since before this chart starts' : 'First buy';
    else if (s.side === 'sell') result = `${move < 0 ? 'Lost' : 'Made'} ${percent(move)} on the trade`;
    else result = `Price moved ${percent(move)} while you were out`;
    rows.push({ date: day(time), side: s.side, price: money(close), result });
    last = { close, side: s.side };
  }
  if (last?.side === 'buy') {
    const { time, close } = bars[to];
    rows.push({ date: day(time), side: 'hold', price: money(close), result: `Still holding, ${percent(close / last.close - 1)} so far` });
  }
  if (!last) rows.push({ date: day(bars[from].time), side: 'none', price: money(bars[from].close), result: 'No signals in this stretch' });
  return rows;
};

const SIDE = { buy: '▲ Buy', sell: '▼ Sell', hold: 'Holding', none: 'None' };

const mountLesson = async (figure) => {
  const lesson = LESSONS[figure.dataset.lesson];
  const bars = await loadBars(lesson.file);
  const from = barAt(bars, lesson.from);
  const to = barAt(bars, lesson.to);
  const values = Object.fromEntries((lesson.sliders ?? []).map((s) => [s.key, s.value]));

  const readout = node('p', { className: 'readout' });
  const legend = node('div', { className: 'legend' });
  const canvas = node('div', { className: 'canvas' });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${figure.dataset.title}. The buys and sells are listed in the table below the chart.`);
  const caption = node('div', { className: 'caption' });
  caption.setAttribute('aria-live', 'polite');
  const button = node('button', { className: 'primary', type: 'button' });
  const skip = node('button', { className: 'plain', type: 'button', textContent: 'Skip to the end', hidden: true });
  const controls = node('div', { className: 'controls' }, button, skip);
  const body = node('tbody');
  const table = node('table', { className: 'log' },
    node('thead', {}, node('tr', {}, ...['Date', 'Signal', 'Price', 'What happened'].map((t) => node('th', { scope: 'col', textContent: t })))),
    body);
  const checklist = figure.dataset.lesson === 'agree' ? node('ul', { className: 'checks' }) : null;

  figure.append(
    node('figcaption', {}, node('strong', { textContent: figure.dataset.title }), readout),
    legend, canvas, ...(checklist ? [checklist] : []), caption, controls, node('div', { className: 'scroll' }, table),
    node('a', { className: 'tv', href: `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(lesson.symbol)}`, target: '_blank', rel: 'noopener', textContent: 'Open this one on TradingView' }),
  );

  let view;
  let list;
  let stopPlaying = () => {};

  const read = (i) => {
    readout.textContent = `${day(bars[i].time)} · closed at ${money(bars[i].close)}`;
    checklist?.replaceChildren(...CHECKS.map((text, k) => {
      const pass = Boolean(view.checks[i]?.[k]);
      return node('li', { className: pass ? 'pass' : 'fail', textContent: `${pass ? '✓' : '✗'} ${text}` });
    }));
  };
  const chart = lessonChart(canvas, { bars, from, to, look: lesson.look, log: lesson.log, onHover: read });

  const idle = () => {
    stopPlaying();
    stopPlaying = () => {};
    chart.show(to);
    read(to);
    button.textContent = '▶ Replay it, one signal at a time';
    button.onclick = restart;
    skip.hidden = true;
    caption.hidden = true;
  };

  const run = () => {
    const next = list.find((s) => s.i > chart.cut);
    const stop = next?.i ?? to;
    button.textContent = 'Playing…';
    button.disabled = true;
    stopPlaying = play(chart, stop, (to - from) / 11, () => {
      button.disabled = false;
      read(chart.cut);
      if (!next) {
        idle();
        return;
      }
      caption.hidden = false;
      caption.className = `caption ${next.side}`;
      caption.replaceChildren(
        node('strong', { textContent: `${SIDE[next.side]} at ${money(bars[next.i].close)}` }),
        node('span', { textContent: ` ${lesson[next.side]}` }),
      );
      button.textContent = 'Keep going ▶';
      button.onclick = run;
      button.focus({ preventScroll: true });
    });
  };

  const restart = () => {
    chart.show(from);
    caption.hidden = true;
    skip.hidden = false;
    run();
  };
  skip.onclick = () => {
    button.disabled = false;
    idle();
  };

  const drawLegend = () => {
    const chip = (key, name, color, kind = 'line') => {
      const b = node('button', { type: 'button', className: 'chip', title: 'Show or hide' }, node('i', { className: kind }), name);
      b.style.setProperty('--c', color);
      b.setAttribute('aria-pressed', 'true');
      b.onclick = () => b.setAttribute('aria-pressed', String(chart.toggle(key)));
      return b;
    };
    legend.replaceChildren(
      ...view.lines.map((l) => chip(l.key, l.name, l.color)),
      ...(view.cloud ? [chip('cloud', 'The cloud', '#a9d0b6', 'block')] : []),
      node('span', { className: 'key' }, node('i', { className: 'strip on' }), 'Own it', node('i', { className: 'strip' }), 'In cash'),
      ...(lesson.notes ?? []).map((n) => node('span', { className: 'key' }, node('i', { className: 'dot' }), n.text)),
    );
  };

  const scoreboard = document.querySelector(`[data-score="${figure.dataset.lesson}"]`);
  const drawScore = () => {
    const s = score(bars, view.holding);
    const cell = (text) => node('td', { textContent: text });
    const row = (name, r) => node('tr', {}, node('th', { scope: 'row', textContent: name }), cell(percent(r.yearly, 1)), cell(percent(r.worst)));
    scoreboard.replaceChildren(
      node('div', { className: 'scroll' }, node('table', {},
        node('thead', {}, node('tr', {}, ...['', 'Growth per year', 'Worst fall'].map((t) => node('th', { scope: 'col', textContent: t })))),
        node('tbody', {}, row(`${values.n}-month rule`, s.rule), row('Buy and never sell', s.hold)))),
      node('p', { textContent: `${s.trades} finished trades since ${s.from.slice(0, 4)}: ${s.wins} made money and ${s.trades - s.wins} lost. The average winner was ${percent(s.averageWin)}, the average loser ${percent(s.averageLoss)}.` }),
    );
  };

  const refresh = () => {
    view = lesson.view(bars, values);
    view.notes = lesson.notes;
    view.signals = signals(view.holding);
    list = view.signals.filter((s) => s.i >= from && s.i <= to);
    chart.setView(view);
    drawLegend();
    body.replaceChildren(...tradeRows(bars, list, from, to).map((r) => node('tr', {},
      node('td', { textContent: r.date }), node('td', { className: r.side, textContent: SIDE[r.side] }),
      node('td', { textContent: r.price }), node('td', { textContent: r.result }))));
    if (scoreboard) drawScore();
    button.disabled = false;
    idle();
  };

  for (const s of lesson.sliders ?? []) {
    const out = node('output', { textContent: s.value });
    const input = node('input', { type: 'range', min: s.min, max: s.max, step: s.step, value: s.value });
    input.oninput = () => {
      values[s.key] = Number(input.value);
      out.textContent = input.value;
      refresh();
    };
    controls.append(node('label', { className: 'slider' }, node('span', {}, s.label, ' ', out), input));
  }
  refresh();
};

const mountQuiz = (root) => {
  let round = 0;
  let right = 0;

  const start = async () => {
    const q = QUIZ[round];
    const bars = await loadBars(q.file);
    const from = barAt(bars, q.from);
    const at = barAt(bars, q.at);
    const to = barAt(bars, q.to);
    const canvas = node('div', { className: 'canvas' });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Price with its 50-day and 200-day averages, stopping today.');
    const choices = node('div', { className: 'choices' });
    const reply = node('div', { className: 'caption', hidden: true });
    reply.setAttribute('aria-live', 'polite');
    root.replaceChildren(
      node('p', { className: 'round', textContent: `Round ${round + 1} of ${QUIZ.length}` }),
      node('p', { className: 'prompt', textContent: q.prompt }),
      node('div', { className: 'legend' }, node('span', { className: 'key' }, node('i', { className: 'line fast' }), '50-day average', node('i', { className: 'line slow' }), '200-day average')),
      canvas, choices, reply,
    );

    const r = crossover(bars, 50, 200);
    const chart = lessonChart(canvas, { bars, from, to, look: 'line' });
    const view = {
      lines: [
        { key: 'fast', color: '#257de0', values: r.fast },
        { key: 'slow', color: '#d9601a', values: r.slow },
      ],
    };
    // The strip and arrows would give the answer away.
    chart.setView({ ...view, holding: [], signals: [] });
    chart.show(at);

    const answer = (choice) => {
      const correct = choice === q.answer;
      if (correct) right += 1;
      choices.replaceChildren();
      chart.setView({ ...view, holding: r.holding, signals: signals(r.holding) });
      chart.show(at);
      play(chart, to, (to - at) / 4, () => {
        reply.hidden = false;
        reply.className = `caption ${q.answer}`;
        reply.replaceChildren(
          node('strong', { textContent: `${correct ? 'Right.' : 'Not this time.'} ${q.name}.` }),
          node('span', { textContent: ` ${q.after}` }),
        );
        const last = round === QUIZ.length - 1;
        const next = node('button', { type: 'button', className: 'primary', textContent: last ? 'Start again' : 'Next round' });
        next.onclick = () => {
          if (last) right = 0;
          round = last ? 0 : round + 1;
          start();
        };
        choices.replaceChildren(next, ...(last ? [node('span', { textContent: `You read ${right} of ${QUIZ.length} correctly.` })] : []));
      });
    };
    for (const [value, text] of [['buy', '▲ Buy'], ['sell', '▼ Sell'], ['wait', 'Do nothing']]) {
      const b = node('button', { type: 'button', className: `choice ${value}`, textContent: text });
      b.onclick = () => answer(value);
      choices.append(b);
    }
  };
  return start();
};

const failed = (el) => (error) => {
  console.error(error);
  el.append(node('p', { className: 'error', textContent: 'This chart did not load. Refresh the page to try again.' }));
};

mountProgress(document.querySelector('.parts'), document.querySelector('main'));

for (const button of document.querySelectorAll('[data-copy]')) {
  const source = document.getElementById(button.dataset.copy);
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(source);
      button.textContent = 'Selected. Now press copy';
    }
  };
}

await document.fonts.load('16px "Atkinson Hyperlegible Next"').catch(() => {});
document.querySelectorAll('[data-lesson]').forEach((el) => mountLesson(el).catch(failed(el)));
const quiz = document.querySelector('#quiz');
mountQuiz(quiz).catch(failed(quiz));
const opening = document.querySelector('#opening-chart');
drawOpening(opening).catch(failed(opening));
const gallery = document.querySelector('#gallery');
drawGallery(gallery).catch(failed(gallery));
mountLive(document.querySelector('#live'));
