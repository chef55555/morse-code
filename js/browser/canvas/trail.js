// The reply trail: the target rhythm drawn once as fading light across the
// sky. Short sparks for dots, long streaks for dashes. Never notation.
export function createTrail(view) {
  let active = null;

  const FADE_MS = 2600;

  return {
    play(timeline, { persist = false } = {}) {
      active = { timeline, born: performance.now(), persist };
    },
    clear() {
      active = null;
    },
    isShowing() {
      return !!active;
    },
    render(ctx) {
      if (!active) return;
      const { w, h } = view;
      const t = performance.now() - active.born;
      const { timeline } = active;
      const margin = w * 0.12;
      const span = w - margin * 2;
      const y = h * 0.2;
      const unitW = span / Math.max(timeline.durationMs, 1);

      let anyVisible = false;
      for (const seg of timeline.segments) {
        if (!seg.on) continue;
        if (t < seg.start) continue;
        const sinceLit = t - seg.end;
        let alpha = active.persist ? 0.85 : 1 - Math.max(0, sinceLit) / FADE_MS;
        if (t < seg.end) alpha = 1;
        if (alpha <= 0) continue;
        anyVisible = true;

        const x0 = margin + seg.start * unitW;
        const segW = Math.max((seg.end - seg.start) * unitW, 6);
        const r = 5;

        ctx.save();
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.fillStyle = '#ffe9b8';
        ctx.shadowColor = '#ffd98a';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        if (segW <= 12) {
          ctx.arc(x0 + segW / 2, y, r, 0, Math.PI * 2);
        } else {
          ctx.roundRect(x0, y - r, segW, r * 2, r);
        }
        ctx.fill();
        ctx.restore();
      }

      if (!anyVisible && !active.persist && t > active.timeline.durationMs + FADE_MS) {
        active = null;
      }
    },
  };
}
