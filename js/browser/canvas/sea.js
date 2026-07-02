// The night: sky, twinkling stars, moon, layered sea. Always-on backdrop.
import { mulberry32 } from '../../core/rng.js';

export const HORIZON = 0.62;
const TAU = Math.PI * 2;

export function createSea(view) {
  const rand = mulberry32(20260702);
  const stars = Array.from({ length: 90 }, () => ({
    x: rand(),
    y: rand() * (HORIZON - 0.08),
    r: 0.6 + rand() * 1.3,
    phase: rand() * TAU,
    speed: 0.4 + rand() * 1.1,
  }));

  let t = 0;

  const sea = {
    moonVisible: true,
    update(dt) {
      if (!view.reducedMotion && !view.userReducedMotion) t += dt;
    },
    render(ctx) {
      const { w, h } = view;
      const hy = Math.round(h * HORIZON);

      const sky = ctx.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, '#060f1d');
      sky.addColorStop(1, '#10233c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, hy);

      ctx.fillStyle = '#e8eef7';
      for (const s of stars) {
        ctx.globalAlpha = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(s.phase + t * s.speed));
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const mx = w * 0.78;
      const my = h * 0.15;
      const mr = Math.min(w, h) * 0.05;
      if (sea.moonVisible) {
        const glow = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.4);
        glow.addColorStop(0, 'rgba(244, 236, 216, 0.32)');
        glow.addColorStop(1, 'rgba(244, 236, 216, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(mx - mr * 3.4, my - mr * 3.4, mr * 6.8, mr * 6.8);
        ctx.fillStyle = '#f4ecd8';
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(11, 29, 51, 0.4)';
        ctx.beginPath();
        ctx.arc(mx - mr * 0.38, my - mr * 0.28, mr * 0.82, 0, TAU);
        ctx.fill();
      }

      const water = ctx.createLinearGradient(0, hy, 0, h);
      water.addColorStop(0, '#0e2440');
      water.addColorStop(1, '#081526');
      ctx.fillStyle = water;
      ctx.fillRect(0, hy, w, h - hy);

      if (sea.moonVisible) {
        const shimmer = ctx.createLinearGradient(0, hy, 0, h);
        shimmer.addColorStop(0, 'rgba(244, 236, 216, 0.14)');
        shimmer.addColorStop(1, 'rgba(244, 236, 216, 0)');
        ctx.fillStyle = shimmer;
        ctx.fillRect(mx - mr * 1.6, hy, mr * 3.2, h - hy);
      }

      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const yBase = hy + (i + 1) * (h - hy) * 0.2;
        const amp = 2.5 + i * 1.5;
        const wavelength = w / (3 + i);
        const drift = t * (12 + i * 8);
        ctx.strokeStyle = `rgba(159, 184, 207, ${0.14 - i * 0.03})`;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = yBase + Math.sin((x + drift) / wavelength * TAU) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
  };

  return sea;
}
