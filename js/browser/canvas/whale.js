// Something vast and gentle: the whale breaches once per night at a
// 20-lantern chain. Skipped under reduced motion (a toast speaks instead).
import { HORIZON } from './sea.js';

const TAU = Math.PI * 2;

export function createWhale(view, isReducedMotion = () => false) {
  let start = 0;
  const DUR = 3200;

  return {
    breach() {
      if (isReducedMotion()) return false;
      start = performance.now();
      return true;
    },
    render(ctx) {
      if (!start) return;
      const p = (performance.now() - start) / DUR;
      if (p >= 1) {
        start = 0;
        return;
      }
      const { w, h } = view;
      const hy = h * HORIZON;
      const scale = Math.min(w, h) / 420;
      const jump = Math.sin(p * Math.PI);
      const x = w * 0.38 + (p - 0.5) * 100 * scale;
      const y = hy + 30 * scale - jump * 95 * scale;
      const angle = (0.5 - p) * 1.3;
      const alpha = Math.min(1, jump * 2.2);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(-angle);

      ctx.fillStyle = '#0a1a2c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 46 * scale, 15 * scale, 0, 0, TAU);
      ctx.fill();

      ctx.beginPath(); // tail flukes
      ctx.moveTo(38 * scale, 0);
      ctx.quadraticCurveTo(60 * scale, -6 * scale, 70 * scale, -18 * scale);
      ctx.quadraticCurveTo(58 * scale, -2 * scale, 70 * scale, 14 * scale);
      ctx.quadraticCurveTo(56 * scale, 6 * scale, 38 * scale, 4 * scale);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(159, 184, 207, 0.22)'; // moonlit belly
      ctx.beginPath();
      ctx.ellipse(-4 * scale, 7 * scale, 34 * scale, 7 * scale, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 233, 184, 0.9)'; // eye glint
      ctx.beginPath();
      ctx.arc(-32 * scale, -3 * scale, 1.7 * scale, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Spout near the apex.
      if (p > 0.34 && p < 0.62) {
        const sp = (p - 0.34) / 0.28;
        ctx.save();
        ctx.globalAlpha = (1 - sp) * 0.6;
        ctx.strokeStyle = '#9fb8cf';
        ctx.lineWidth = 2;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(x - 20 * scale, y - 14 * scale);
          ctx.quadraticCurveTo(
            x - 20 * scale + i * 8 * scale, y - (30 + sp * 26) * scale,
            x - 20 * scale + i * 13 * scale, y - (24 + sp * 34) * scale
          );
          ctx.stroke();
        }
        ctx.restore();
      }

      // Splash on re-entry.
      if (p > 0.78) {
        const sp = (p - 0.78) / 0.22;
        ctx.save();
        ctx.globalAlpha = (1 - sp) * 0.7;
        ctx.fillStyle = '#9fb8cf';
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI;
          const r = (10 + sp * 46) * scale;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * r, hy + 8 * scale - Math.sin(a) * r * 0.6, 2 * scale, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    },
  };
}
