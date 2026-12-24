// The section toolbar and the reading time meter.
const WORDS_PER_MINUTE = 200;
// Chart internals and generated tables are looked at, not read through.
const NOT_READING = '.canvas, .legend, .controls, .log, .live-frame, button, script, [hidden]';

/** Index of the last top at or above `line`, or -1 before the first one. */
export const sectionAt = (tops, line) => tops.findLastIndex((top) => top <= line);

/** Words in blocks that end below `line`. */
export const wordsLeft = (blocks, line) => blocks.reduce((sum, b) => (b.bottom > line ? sum + b.words : sum), 0);

export const timeLeft = (words) => (words ? `${Math.ceil(words / WORDS_PER_MINUTE)} min left` : 'Finished');

const el = (tag, props) => Object.assign(document.createElement(tag), props);

const readingBlocks = (root) => {
  const blocks = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement } = walker.currentNode;
    const words = data.match(/\S+/g)?.length;
    if (words && !parentElement.closest(NOT_READING)) {
      blocks.push({ words, bottom: parentElement.getBoundingClientRect().bottom + scrollY });
    }
  }
  return blocks;
};

const mountToolbar = (nav) => {
  const track = nav.querySelector('.track');
  const links = [...track.querySelectorAll('a')];
  const sections = links.map((a) => document.querySelector(a.hash));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const slide = (left) => track.scrollTo({ left, behavior: still.matches ? 'auto' : 'smooth' });

  const arrows = [[-1, 'left', '‹'], [1, 'right', '›']].map(([way, side, textContent]) => {
    const button = el('button', { type: 'button', className: `more ${side}`, textContent, ariaLabel: `Show more sections to the ${side}`, hidden: true });
    button.onclick = () => slide(track.scrollLeft + way * track.clientWidth * 0.7);
    nav.append(button);
    return button;
  });
  const showArrows = () => {
    arrows[0].hidden = track.scrollLeft < 2;
    arrows[1].hidden = track.scrollLeft + track.clientWidth > track.scrollWidth - 2;
  };
  track.addEventListener('scroll', showArrows, { passive: true });

  let current = -1;
  let width;
  const center = () => {
    const link = links[current];
    slide(link ? link.offsetLeft - (track.clientWidth - link.offsetWidth) / 2 : 0);
  };
  return {
    resize() {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      showArrows();
      center();
    },
    update() {
      const next = sectionAt(sections.map((s) => s.getBoundingClientRect().top), innerHeight * 0.4);
      if (next === current) return;
      links[current]?.removeAttribute('aria-current');
      links[next]?.setAttribute('aria-current', 'true');
      current = next;
      center();
    },
  };
};

const mountMeter = (main) => {
  const meter = el('div', { className: 'meter', role: 'progressbar', ariaLabel: 'Reading progress' });
  const fill = el('i');
  const label = el('span');
  meter.append(fill, label);
  document.body.append(meter);

  let blocks = [];
  let total = 0;
  return {
    resize() {
      blocks = readingBlocks(main);
      total = wordsLeft(blocks, -Infinity);
    },
    update() {
      // The line runs from the top of the screen to the bottom, so nothing is read at the start and all of it is at the end.
      const last = main.offsetTop + main.offsetHeight - innerHeight;
      const part = Math.min(1, scrollY / last);
      const left = part === 1 ? 0 : wordsLeft(blocks, scrollY + innerHeight * part);
      const done = Math.round(100 * (1 - left / total));
      fill.style.height = `${done}%`;
      meter.ariaValueNow = String(done);
      meter.ariaValueText = timeLeft(left);
      label.textContent = timeLeft(left);
    },
  };
};

export const mountProgress = (nav, main) => {
  const parts = [mountToolbar(nav), mountMeter(main)];
  let resized = true;
  let queued = false;
  const run = () => {
    queued = false;
    if (resized) parts.forEach((p) => p.resize());
    resized = false;
    parts.forEach((p) => p.update());
  };
  const queue = () => {
    if (!queued) requestAnimationFrame(run);
    queued = true;
  };
  addEventListener('scroll', queue, { passive: true });
  // Charts and tables change the page height as they load.
  const watch = new ResizeObserver(() => { resized = true; queue(); });
  watch.observe(main);
  watch.observe(nav);
};
