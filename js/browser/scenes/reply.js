// The reply moment: the brass key rises, the rhythm crosses the sky as
// fading light, and she keys it back. First run doubles as calibration.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { patternFor } from '../../core/morse.js';
import { patternToTimeline } from '../../core/timing.js';
import { GAME } from '../../core/constants.js';
import { KEYER, updateModel, seedCalibration, classifyPress } from '../../core/keyer.js';
import { judgeReply, ADVICE_LINES } from '../../core/replyJudge.js';
import { persistSave } from '../../core/save.js';

function tierFor(watchNumber) {
  if (watchNumber >= 20) return 3;
  if (watchNumber >= 9) return 2;
  return 1;
}

export function createReplyScene(app) {
  const root = sceneRoot('reply-screen');

  const captionEl = el('div', { class: 'reply-caption' });
  const charEl = el('div', { class: 'reply-char' });
  const sparksEl = el('div', { class: 'sparks' });
  const keyEl = el('button', { class: 'telegraph-key', 'aria-label': 'telegraph key' },
    el('span', { class: 'key-cap' }),
    el('span', { class: 'key-hint', text: 'tap and hold' })
  );
  root.append(captionEl, charEl, sparksEl, el('div', { class: 'key-dock' }, keyEl));

  let watch = null;
  let phase = 'idle'; // calibrate-tap | calibrate-hold | listen | key | done
  let chars = '';
  let ci = 0;
  let attempts = 0;
  let anyAutoAccept = false;
  let presses = [];
  let pressStart = 0;
  let pressing = false;
  let tx = null;
  let finalizeTimer = 0;
  let calTaps = [];
  let calHolds = [];

  function setCaption(text) {
    captionEl.textContent = text;
  }

  function addSpark(durMs) {
    const isDot = classifyPress(durMs, app.save.keyer).element === '.';
    sparksEl.append(el('span', { class: `spark ${isDot ? '' : 'spark-long'}` }));
  }

  // ---- Calibration -------------------------------------------------------
  function startCalibration() {
    phase = 'calibrate-tap';
    calTaps = [];
    calHolds = [];
    charEl.textContent = '';
    setCaption('The key sleeps. Tap it three times to wake it.');
    keyEl.classList.add('asleep');
  }

  function calibrationPress(durMs) {
    if (phase === 'calibrate-tap') {
      calTaps.push(durMs);
      keyEl.classList.remove('asleep');
      keyEl.dataset.charge = String(calTaps.length);
      app.haptics.tick();
      if (calTaps.length >= 3) {
        phase = 'calibrate-hold';
        setCaption('Now hold the key to charge the beam. Let go when it feels full.');
        keyEl.classList.add('charging');
      }
      return;
    }
    if (phase === 'calibrate-hold') {
      if (durMs < 200) return; // that was a tap; the beam needs a real hold
      calHolds.push(durMs);
      app.beam.sweep();
      if (calHolds.length >= 2) {
        app.save.keyer = seedCalibration(calTaps, calHolds);
        app.save.calibrated = true;
        persistSave(app.storage, app.save);
        keyEl.classList.remove('charging');
        delete keyEl.dataset.charge;
        setCaption('The lamp knows your hand now.');
        setTimeout(() => startChar(), 1100);
      } else {
        setCaption('Once more, to be sure.');
      }
    }
  }

  // ---- The reply itself --------------------------------------------------
  function startChar() {
    phase = 'listen';
    presses = [];
    clear(sparksEl);
    const char = chars[ci];
    charEl.textContent = char;
    setCaption(ci === 0 ? 'Watch the sky, then send it back.' : 'And the next.');

    const pattern = patternFor(char);
    const timeline = patternToTimeline(pattern, { unitMs: GAME.UNIT_MS, intraGapMs: 140 });
    app.trail.play(timeline, { persist: attempts >= 2 });
    tx = app.transmitter.transmit(char, { lightOn: false, slow: true });
    const wait = timeline.durationMs + 500;
    setTimeout(() => {
      if (phase === 'listen') {
        phase = 'key';
        keyEl.classList.add('ready');
      }
    }, wait);
  }

  function finalizeChar() {
    finalizeTimer = 0;
    if (phase !== 'key') return;
    phase = 'judging';
    keyEl.classList.remove('ready');

    const char = chars[ci];
    const pattern = patternFor(char);
    const tier = attempts >= 2 ? 1 : tierFor(watch.plan.watchNumber);
    const verdict = judgeReply(presses, pattern, { tier, model: app.save.keyer });

    if (verdict.pass || attempts >= 4) {
      if (!verdict.pass) {
        anyAutoAccept = true;
        setCaption('Close enough for the night sea.');
      }
      app.audio.playSuccess();
      charSolved();
      return;
    }

    attempts += 1;
    app.audio.playMiss();
    setCaption(ADVICE_LINES[verdict.advice] ?? 'Listen once more.');
    setTimeout(() => startChar(), 900);
  }

  function charSolved() {
    app.trail.clear();
    ci += 1;
    attempts = 0;
    if (ci < chars.length) {
      setTimeout(() => startChar(), 600);
      return;
    }
    phase = 'done';
    app.beam.sweep();
    setTimeout(() => app.ship.heart(), 900);
    setCaption('The ship sees you. It blinks back.');
    setTimeout(() => {
      const dawn = watch.finish({ replyPassed: !anyAutoAccept });
      app.save.lastPlayedDate = app.todayStr();
      persistSave(app.storage, app.save);
      app.scenes.go('dawn', { dawn });
    }, 2200);
  }

  // ---- Key input ---------------------------------------------------------
  keyEl.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || pressing) return;
    if (phase !== 'key' && phase !== 'calibrate-tap' && phase !== 'calibrate-hold') return;
    pressing = true;
    pressStart = performance.now();
    try {
      keyEl.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointers (tests) have no capturable id.
    }
    keyEl.classList.add('pressed');
    app.audio.keyDown();
    if (phase === 'key') app.haptics.tick();
  });

  function releasePress(cancelled = false) {
    if (!pressing) return;
    pressing = false;
    keyEl.classList.remove('pressed');
    app.audio.keyUp();
    const durMs = performance.now() - pressStart;
    if (cancelled) return;

    if (phase === 'calibrate-tap' || phase === 'calibrate-hold') {
      calibrationPress(durMs);
      return;
    }
    if (phase !== 'key') return;
    if (durMs < KEYER.MIN_PRESS_MS) return;
    if (durMs > KEYER.MAX_PRESS_MS) {
      setCaption('The key sticks under a heavy hand. Lightly, keeper.');
      return;
    }

    const symbolIndex = presses.length;
    const pattern = patternFor(chars[ci]);
    presses.push({ down: pressStart, up: pressStart + durMs });
    addSpark(durMs);
    app.save.keyer = updateModel(app.save.keyer, durMs, {
      expected: pattern[symbolIndex] ?? undefined,
    });

    clearTimeout(finalizeTimer);
    if (presses.length >= pattern.length) {
      finalizeTimer = setTimeout(finalizeChar, KEYER.REPLY_GRACE_MS + 120);
    }
  }

  keyEl.addEventListener('pointerup', () => releasePress(false));
  keyEl.addEventListener('pointercancel', () => releasePress(true));

  return {
    el: root,
    enter({ watch: w }) {
      watch = w;
      chars = watch.replyTarget();
      ci = 0;
      attempts = 0;
      anyAutoAccept = false;
      phase = 'idle';
      clear(sparksEl);
      keyEl.classList.remove('ready', 'pressed', 'asleep', 'charging');
      root.classList.add('key-risen');
      if (!app.save.calibrated) startCalibration();
      else startChar();
    },
    exit() {
      tx?.cancel();
      app.trail.clear();
      clearTimeout(finalizeTimer);
      root.classList.remove('key-risen');
    },
    renderCanvas(ctx) {
      app.ship.render(ctx);
      app.beam.render(ctx);
      app.trail.render(ctx);
    },
  };
}
