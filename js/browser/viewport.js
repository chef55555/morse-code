// Canvas sizing (dpr capped at 2), safe live view state, reduced-motion flag.
export function createViewport(canvas) {
  const view = { w: 0, h: 0, dpr: 1, reducedMotion: false };

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    view.w = w;
    view.h = h;
    view.dpr = dpr;
  }

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  view.reducedMotion = mq.matches;
  mq.addEventListener('change', () => {
    view.reducedMotion = mq.matches;
  });

  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  resize();
  return view;
}
