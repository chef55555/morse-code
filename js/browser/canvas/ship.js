// The distant ship: a silhouette on the horizon whose lamp blinks the
// signal, hidden in fog, and able to blink back a heart.
import { HORIZON } from './sea.js';

const TAU = Math.PI * 2;
const INTENSITY = { soft: 0.55, standard: 0.85, bright: 1.1 };

export function createShip(view, getLightIntensity = () => 'standard') {
  let tx = null;
  let visible = true;
  let heartStart = 0;

  // Two pulses shaped like a heartbeat.
  const HEART = [
    { start: 0, end: 140 },
    { start: 260, end: 520 },
  ];
  const HEART_TOTAL = 1400;

  function lampGlow(ctx, x, y, r, alpha) {
    const glow = ctx.createRadialGradient(x, y, 1, x, y, r);
    glow.addColorStop(0, `rgba(255, 233, 184, ${alpha})`);
    glow.addColorStop(0.4, `rgba(255, 217, 138, ${alpha * 0.5})`);
    glow.addColorStop(1, 'rgba(255, 217, 138, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return {
    setVisible(v) {
      visible = v;
    },
    attach(handle) {
      tx = handle;
    },
    clear() {
      tx = null;
    },
    heart() {
      heartStart = performance.now();
    },
    render(ctx) {
      const { w, h } = view;
      const hy = h * HORIZON;
      const x = w * 0.72;
      const y = hy - 3;
      const scale = Math.min(w, h) / 420;

      if (visible) {
        ctx.fillStyle = '#050d18';
        ctx.beginPath(); // hull
        ctx.moveTo(x - 26 * scale, y);
        ctx.lineTo(x + 26 * scale, y);
        ctx.lineTo(x + 18 * scale, y + 8 * scale);
        ctx.lineTo(x - 18 * scale, y + 8 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(x - 3 * scale, y - 22 * scale, 3 * scale, 22 * scale); // mast
        ctx.fillRect(x + 6 * scale, y - 14 * scale, 2.5 * scale, 14 * scale);
      }

      const intensity = INTENSITY[getLightIntensity()] ?? 0.85;

      if (visible && tx && tx.isOn()) {
        const r = 34 * scale * intensity;
        lampGlow(ctx, x - 1.5 * scale, y - 24 * scale, r, Math.min(0.95, intensity));
        ctx.fillStyle = '#ffe9b8';
        ctx.beginPath();
        ctx.arc(x - 1.5 * scale, y - 24 * scale, 3.4 * scale, 0, TAU);
        ctx.fill();
      }

      if (heartStart) {
        const t = performance.now() - heartStart;
        if (t > HEART_TOTAL) {
          heartStart = 0;
        } else {
          const beat = HEART.some((p) => t >= p.start && t < p.end);
          const fade = 1 - t / HEART_TOTAL;
          if (beat || t > HEART[1].end) {
            const alpha = beat ? 0.9 : 0.35 * fade;
            drawHeart(ctx, x - 1.5 * scale, y - 44 * scale, 9 * scale, alpha);
          }
        }
      }
    },
  };
}

function drawHeart(ctx, x, y, size, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#e2688a';
  ctx.shadowColor = '#e2688a';
  ctx.shadowBlur = size;
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.9);
  ctx.bezierCurveTo(x - size * 1.3, y, x - size * 0.6, y - size, x, y - size * 0.25);
  ctx.bezierCurveTo(x + size * 0.6, y - size, x + size * 1.3, y, x, y + size * 0.9);
  ctx.fill();
  ctx.restore();
}
