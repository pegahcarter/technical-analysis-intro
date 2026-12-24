// The section toolbar.

/** Index of the last top at or above `line`, or -1 before the first one. */
export const sectionAt = (tops, line) => tops.findLastIndex((top) => top <= line);

const el = (tag, props) => Object.assign(document.createElement(tag), props);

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

export const mountProgress = (nav, main) => {
  const parts = [mountToolbar(nav)];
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
