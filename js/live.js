// TradingView's own Advanced Chart widget, with today's prices.
const WIDGET = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';

const PRESETS = {
  averages: [
    { id: 'MASimple@tv-basicstudies', inputs: { length: 50 } },
    { id: 'MASimple@tv-basicstudies', inputs: { length: 200 } },
  ],
  macd: ['MACD@tv-basicstudies'],
  ichimoku: ['IchimokuCloud@tv-basicstudies'],
};

export const mountLive = (root) => {
  const frame = root.querySelector('.live-frame');
  const buttons = [...root.querySelectorAll('[data-preset]')];

  const load = (preset) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === preset)));
    const script = document.createElement('script');
    script.src = WIDGET;
    script.async = true;
    script.textContent = JSON.stringify({
      autosize: true,
      symbol: 'NASDAQ:AAPL',
      interval: preset === 'ichimoku' ? 'W' : 'D',
      range: preset === 'ichimoku' ? '60M' : '12M',
      theme: 'light',
      style: '1',
      locale: 'en',
      allow_symbol_change: true,
      withdateranges: true,
      studies: PRESETS[preset],
      support_host: 'https://www.tradingview.com',
    });
    // The script sizes its parent, so that parent is a fresh element inside the frame.
    const container = document.createElement('div');
    container.className = 'tradingview-widget-container';
    const holder = document.createElement('div');
    holder.className = 'tradingview-widget-container__widget';
    container.append(holder, script);
    frame.replaceChildren(container);
  };

  // The widget is a third-party download, so it waits until the reader is near it.
  const nearby = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    nearby.disconnect();
    load('averages');
  }, { rootMargin: '400px' });
  nearby.observe(root);

  buttons.forEach((b) => {
    b.onclick = () => {
      nearby.disconnect();
      load(b.dataset.preset);
    };
  });
};
