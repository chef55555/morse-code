// Her lighthouse: a foreground silhouette on the left, whose beam sweeps
// the sea when a reply lands true.
import { HORIZON } from './sea.js';

export function createBeam(view, isReducedMotion = () => false) {
  let sweepStart = 0;
  const SWEEP_MS = 1700;

  return {
    sweep() {
      sweepStart = performance.now();
    },
    render(ctx) {
      const { w, h } = view;
      const hy = h * HORIZON;
      const scale = Math.min(w, h) / 420;
      const baseX = w * 0.1;
      const topY = hy - 64 * scale;

      // Tower silhouette.
      ctx.fillStyle = '#04101e';
      ctx.beginPath();
      ctx.moveTo(baseX - 12 * scale, hy + 10 * scale);
      ctx.lineTo(baseX - 7 * scale, topY);
      ctx.lineTo(baseX + 7 * scale, topY);
      ctx.lineTo(baseX + 12 * scale, hy + 10 * scale);
      ctx.closePath();
      ctx.fill();
      // Lamp room.
      ctx.fillStyle = '#0a1a2e';
      ctx.fillRect(baseX - 8 * scale, topY - 10 * scale, 16 * scale, 10 * scale);
      ctx.fillStyle = 'rgba(255, 233, 184, 0.7)';
      ctx.fillRect(baseX - 5.5 * scale, topY - 8 * scale, 11 * scale, 6 * scale);

      if (!sweepStart) return;
      const t = performance.now() - sweepStart;
      if (t > SWEEP_MS) {
        sweepStart = 0;
        return;
      }

      const progress = t / SWEEP_MS;
      const fade = Math.sin(progress * Math.PI);
      const lampX = baseX;
      const lampY = topY - 5 * scale;

      if (isReducedMotion()) {
        // A still, bright pulse instead of a sweep.
        const glow = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, 120 * scale);
        glow.addColorStop(0, `rgba(255, 233, 184, ${0.5 * fade})`);
        glow.addColorStop(1, 'rgba(255, 233, 184, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        return;
      }

      const angle = -0.05 + progress * 0.62; // sweeps out over the bay
      const len = w * 1.1;
      const spread = 0.09;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(
        lampX, lampY,
        lampX + Math.cos(angle) * len, lampY + Math.sin(angle) * len
      );
      grad.addColorStop(0, `rgba(255, 233, 184, ${0.5 * fade})`);
      grad.addColorStop(1, 'rgba(255, 233, 184, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lampX, lampY);
      ctx.lineTo(lampX + Math.cos(angle - spread) * len, lampY + Math.sin(angle - spread) * len);
      ctx.lineTo(lampX + Math.cos(angle + spread) * len, lampY + Math.sin(angle + spread) * len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
  };
}
