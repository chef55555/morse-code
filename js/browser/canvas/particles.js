// Storm rain: pooled streaks, off under reduced motion.
import { mulberry32 } from '../../core/rng.js';

export function createRain(view, isReducedMotion = () => false) {
  const rand = mulberry32(9042);
  let drops = null;
  let active = false;
  let last = 0;

  function init() {
    drops = Array.from({ length: 110 }, () => ({
      x: rand(),
      y: rand(),
      len: 10 + rand() * 14,
      speed: 520 + rand() * 380,
    }));
  }

  return {
    setActive(v) {
      active = v;
      if (v && !drops) init();
      last = performance.now();
    },
    render(ctx) {
      if (!active || isReducedMotion()) return;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { w, h } = view;
      ctx.save();
      ctx.strokeStyle = 'rgba(159, 184, 207, 0.3)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of drops) {
        d.y += (d.speed * dt) / h;
        d.x -= (d.speed * dt * 0.18) / w;
        if (d.y > 1.02) {
          d.y = -0.04;
          d.x = rand();
        }
        const x = d.x * w;
        const y = d.y * h;
        ctx.moveTo(x, y);
        ctx.lineTo(x + d.len * 0.18, y - d.len);
      }
      ctx.stroke();
      ctx.restore();
    },
  };
}
