import { flags } from './browser/flags.js';
import { storage } from './browser/storage.js';
import { createViewport } from './browser/viewport.js';
import { createRenderer } from './browser/canvas/renderer.js';
import { createSea, HORIZON } from './browser/canvas/sea.js';
import { createAudio } from './browser/audio.js';
import { createHaptics } from './browser/haptics.js';
import { createClock } from './browser/clock.js';
import { patternFor } from './core/morse.js';
import { timingFor, DEFAULT_TIMING_CFG, patternToTimeline, makeCursor } from './core/timing.js';
import { VERSION } from './version.js';

const canvas = document.getElementById('sea');
const view = createViewport(canvas);
const renderer = createRenderer(canvas, view);
const sea = renderer.add(createSea(view));

const settings = storage.get('lk.settings', { volume: 0.8, toneHz: 600, haptics: true });
const audio = createAudio(settings);
const haptics = createHaptics(() => settings.haptics);
const clock = createClock(audio);

// Temporary horizon lamp used to validate audio/light sync until the ship
// scene lands. Attached per transmission, driven by the capture-time clock.
const lamp = {
  cursor: null,
  startMs: 0,
  nowFn: null,
  offsetMs: 0,
  attach(timeline, startMs, nowFn, offsetMs = 0) {
    lamp.cursor = makeCursor(timeline);
    lamp.startMs = startMs;
    lamp.nowFn = nowFn;
    lamp.offsetMs = offsetMs;
  },
  render(ctx) {
    if (!lamp.cursor) return;
    const t = lamp.nowFn() - lamp.startMs - lamp.offsetMs;
    if (!lamp.cursor.isOn(t)) return;
    const x = view.w * 0.5;
    const y = view.h * HORIZON - 8;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 26);
    glow.addColorStop(0, 'rgba(255, 233, 184, 0.95)');
    glow.addColorStop(1, 'rgba(255, 233, 184, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 26, y - 26, 52, 52);
  },
};
renderer.add(lamp);
renderer.start();

async function playChar(ch) {
  const pattern = patternFor(ch);
  if (!pattern) return;
  const running = await audio.unlock();
  const timing = timingFor(DEFAULT_TIMING_CFG);
  const timeline = patternToTimeline(pattern, { unitMs: timing.unitMs });
  haptics.play(timeline);
  if (running) {
    const playback = audio.playPattern(pattern, { unitMs: timing.unitMs });
    lamp.attach(timeline, playback.startTime * 1000, () => audio.currentTimeMs(), audio.getOutputLatencyMs());
  } else {
    lamp.attach(timeline, performance.now(), () => performance.now());
  }
}

if (flags.debug) {
  const panel = document.createElement('div');
  panel.className = 'debug-panel';
  panel.innerHTML = `<div>Lightkeeper v${VERSION} | audio: <span id="dbg-audio">-</span></div>`;
  for (const ch of ['K', 'M', 'E', 'S']) {
    const b = document.createElement('button');
    b.textContent = `play ${ch}`;
    b.addEventListener('click', () => playChar(ch));
    panel.appendChild(b);
  }
  document.body.appendChild(panel);
  setInterval(() => {
    const el = document.getElementById('dbg-audio');
    if (el) el.textContent = `${audio.state()} clock:${clock.audioBased() ? 'audio' : 'perf'}`;
  }, 500);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') audio.ensureResumed();
});

// Service worker arrives in the ship-it milestone; ?nosw cleans up any
// previous registration so dev never fights a stale cache.
if ('serviceWorker' in navigator && flags.nosw) {
  navigator.serviceWorker.getRegistrations?.().then((regs) => {
    for (const reg of regs) reg.unregister();
  });
  if (window.caches?.keys) {
    caches.keys().then((keys) => {
      for (const key of keys) {
        if (key.startsWith('lk-')) caches.delete(key);
      }
    });
  }
}
