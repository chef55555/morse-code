import { flags } from './browser/flags.js';
import { storage } from './browser/storage.js';
import { createViewport } from './browser/viewport.js';
import { createRenderer } from './browser/canvas/renderer.js';
import { createSea } from './browser/canvas/sea.js';
import { createShip } from './browser/canvas/ship.js';
import { createBeam } from './browser/canvas/beam.js';
import { createTrail } from './browser/canvas/trail.js';
import { createAudio } from './browser/audio.js';
import { createHaptics } from './browser/haptics.js';
import { createClock } from './browser/clock.js';
import { createTransmitter } from './browser/transmit.js';
import { createSceneManager } from './browser/scene.js';
import { createToaster } from './browser/toast.js';
import { loadSave, persistSave, touchDaily, defaultAuthor, AUTHOR_KEY } from './core/save.js';
import { mergeMessages } from './core/envelopes.js';
import { SHIPPED_MESSAGES } from './data/messages.js';
import { createWatch } from './core/session.js';
import { createTitleScene } from './browser/scenes/title.js';
import { createPlayScene } from './browser/scenes/play.js';
import { createReplyScene } from './browser/scenes/reply.js';
import { createDawnScene } from './browser/scenes/dawn.js';
import { createJournalScene } from './browser/scenes/journal.js';
import { createDrawerScene } from './browser/scenes/drawer.js';
import { createSettingsScene } from './browser/scenes/settings.js';
import { createAuthorScene } from './browser/scenes/author.js';
import { VERSION } from './version.js';

const canvas = document.getElementById('sea');
const view = createViewport(canvas);
view.userReducedMotion = false;

const save = loadSave(storage);
const audio = createAudio(save.settings);
const haptics = createHaptics(() => save.settings.haptics);
const clock = createClock(audio);
const transmitter = createTransmitter({ audio, haptics });
const renderer = createRenderer(canvas, view);
const scenes = createSceneManager();
const toast = createToaster();

const app = {
  flags, view, storage, save, audio, haptics, clock, transmitter, scenes, toast,
  sea: null, ship: null, beam: null, trail: null,
  author: null, messages: null,

  todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  },

  reloadMessages() {
    app.author = storage.get(AUTHOR_KEY, null) ?? defaultAuthor();
    app.messages = mergeMessages(SHIPPED_MESSAGES, app.author);
  },

  startWatch({ comeback = false } = {}) {
    touchDaily(save, app.todayStr());
    const watch = createWatch({
      save,
      messages: app.messages,
      rng: Math.random,
      tallScreen: view.h >= 700,
      audioAvailable: audio.isAudible(),
      comeback,
    });
    persistSave(storage, save);
    scenes.go('play', { watch });
  },
};

app.sea = createSea(view);
app.ship = createShip(view, () => save.settings.light);
app.beam = createBeam(view, () => view.reducedMotion || view.userReducedMotion);
app.trail = createTrail(view);
app.reloadMessages();

view.userReducedMotion = save.settings.reducedMotion;
document.body.classList.toggle('reduced-motion', save.settings.reducedMotion);
document.body.classList.toggle('high-contrast', save.settings.highContrast);

renderer.add(app.sea);
renderer.add({
  update: (dt, t) => scenes.update(dt, t),
  render: (ctx) => scenes.renderCanvas(ctx, view),
});
renderer.start();

scenes.register('title', createTitleScene(app));
scenes.register('play', createPlayScene(app));
scenes.register('reply', createReplyScene(app));
scenes.register('dawn', createDawnScene(app));
scenes.register('journal', createJournalScene(app));
scenes.register('drawer', createDrawerScene(app));
scenes.register('settings', createSettingsScene(app));
scenes.register('author', createAuthorScene(app));
scenes.go('title');

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') audio.ensureResumed();
});

// Test hook: the e2e driver and selftest reach the app through this.
if (flags.debug || flags.selftest) window.__lk = app;

// Dev helpers: ?debug=1 adds a panel with fast-forward cheats.
if (flags.debug) {
  const panel = document.createElement('div');
  panel.className = 'debug-panel';
  panel.innerHTML = `<div>Lightkeeper v${VERSION} | <span id="dbg-state">-</span></div>`;
  const btn = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    panel.appendChild(b);
  };
  btn('win watch', () => {
    touchDaily(save, app.todayStr());
    const watch = createWatch({ save, messages: app.messages, rng: Math.random });
    while (watch.hasNext()) {
      const signal = watch.nextSignal();
      for (let i = 0; i < signal.chars.length; i++) watch.attempt(watch.target(), 900);
    }
    const dawn = watch.finish({ replyPassed: true });
    save.lastPlayedDate = app.todayStr();
    persistSave(storage, save);
    scenes.go('dawn', { dawn });
  });
  btn('win 5', () => {
    for (let w = 0; w < 5; w++) {
      touchDaily(save, app.todayStr());
      const watch = createWatch({ save, messages: app.messages, rng: Math.random });
      while (watch.hasNext()) {
        const signal = watch.nextSignal();
        for (let i = 0; i < signal.chars.length; i++) watch.attempt(watch.target(), 900);
      }
      watch.finish({ replyPassed: true });
    }
    persistSave(storage, save);
    toast.show(`pool: ${save.learning.pool.join(' ')}`);
  });
  btn('play K', () => {
    audio.unlock().then(() => {
      const tx = transmitter.transmit('K');
      app.ship.attach(tx);
    });
  });
  btn('reset', () => {
    storage.remove('lk.save');
    location.reload();
  });
  document.body.appendChild(panel);
  setInterval(() => {
    const el = document.getElementById('dbg-state');
    if (el) {
      el.textContent =
        `${scenes.name()} | audio ${audio.state()} | watch ${save.watchesPlayed} | pool ${save.learning.pool.length}`;
    }
  }, 500);
}

// Service worker registration lands with the ship-it milestone. ?nosw
// cleans up any previous registration so dev never fights a stale cache.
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
