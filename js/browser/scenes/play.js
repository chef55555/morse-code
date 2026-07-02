// The watch: the ship signals, she answers on the buoys. The core loop.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { GAME, pacingGapMs } from '../../core/constants.js';
import { tilesFor } from '../../core/envelopes.js';

export function createPlayScene(app) {
  const root = sceneRoot('play-screen');

  const stripEl = el('div', { class: 'strip' });
  const lanternsEl = el('div', { class: 'lanterns' });
  const captionEl = el('div', { class: 'play-caption' });
  const buoysEl = el('div', { class: 'buoys' });
  root.append(
    stripEl,
    el('div', { class: 'play-hud' }, lanternsEl),
    el('div', { class: 'play-space' }, captionEl),
    buoysEl
  );

  let watch = null;
  let signal = null;
  let charIdx = 0;
  let tx = null;
  let buoysEnabled = false;
  let enabledAt = 0;
  let deadline = 0; // response window
  let nextSignalAt = 0; // pacing gap
  let introQueue = 0;
  let done = false;

  function modifier() {
    return watch?.plan.modifier ?? 'clear';
  }

  function txOptions(slow = false) {
    return {
      audioOn: modifier() !== 'moonless',
      lightOn: modifier() !== 'fog',
      slow,
    };
  }

  function renderStrip(flipped = []) {
    clear(stripEl);
    const state = watch.stripState();
    if (state.driftwood) {
      stripEl.append(
        el('div', { class: 'strip-driftwood' },
          ...flipped.map((ch) => el('span', { class: 'tile revealed flip', text: ch })))
      );
      return;
    }
    let tileIndex = 0;
    const row = el('div', { class: 'strip-row' });
    for (const token of tilesFor(state.text)) {
      if (token.type === 'gap') {
        row.append(el('span', { class: 'tile-gap' }));
        continue;
      }
      const revealed = tileIndex < state.revealed;
      const justFlipped =
        revealed && tileIndex >= state.revealed - flipped.length;
      row.append(
        el('span', {
          class: `tile ${revealed ? 'revealed' : ''} ${justFlipped ? 'flip' : ''}`,
          text: revealed ? token.char : '',
        })
      );
      tileIndex += 1;
    }
    stripEl.append(row);
    // Keep the next unflipped tile in view on small screens.
    const target = row.children[Math.min(state.revealed, row.children.length - 1)];
    target?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  }

  function renderLanterns(count) {
    clear(lanternsEl);
    const shown = Math.min(count, 12);
    for (let i = 0; i < shown; i++) {
      lanternsEl.append(el('span', { class: 'lantern lit' }));
    }
    if (count > 12) {
      lanternsEl.append(el('span', { class: 'lantern-count', text: `x${count}` }));
    }
  }

  function renderBuoys(letters, { disabled = true, glowChar = null } = {}) {
    clear(buoysEl);
    for (const letter of letters) {
      buoysEl.append(
        el('button', {
          class: `buoy ${glowChar === letter ? 'glow' : ''}`,
          text: letter,
          disabled: disabled ? true : null,
          onClick: () => onBuoy(letter),
        })
      );
    }
  }

  function setBuoysEnabled(enabled) {
    buoysEnabled = enabled;
    for (const b of buoysEl.children) {
      if (enabled) b.removeAttribute('disabled');
      else b.setAttribute('disabled', '');
    }
  }

  function play(char, { slow = false } = {}) {
    tx?.cancel();
    root.classList.add('listening');
    setBuoysEnabled(false);
    tx = app.transmitter.transmit(char, txOptions(slow));
    app.ship.attach(tx);
    deadline = 0;
    if (app.flags.debug) root.dataset.target = char;
  }

  function startSignal() {
    if (!watch.hasNext()) {
      finishSignals();
      return;
    }
    signal = watch.nextSignal();
    charIdx = 0;
    renderBuoys(signal.buoys[0]);
    play(signal.chars[0]);
  }

  function startIntro() {
    captionEl.textContent = 'A new signal reaches the shore tonight.';
    renderBuoys([watch.plan.introChar], { glowChar: watch.plan.introChar });
    introQueue = GAME.INTRO_REPS;
    playIntroRep();
  }

  function playIntroRep() {
    introQueue -= 1;
    play(watch.plan.introChar);
  }

  function onBuoy(letter) {
    if (!buoysEnabled) return;

    // Intro freebies: any tap on the lone glowing buoy advances the ritual.
    if (introQueue >= 0 && signal === null) {
      app.audio.playSuccess();
      app.haptics.tick();
      if (introQueue > 0) playIntroRep();
      else {
        introQueue = -1;
        captionEl.textContent = '';
        startSignal();
      }
      return;
    }

    const responseMs = performance.now() - enabledAt;
    const result = watch.attempt(letter, responseMs);
    deadline = 0;

    if (result.correct) {
      app.audio.playSuccess();
      app.haptics.tick();
      if (result.streak >= 3) app.audio.playStreak(result.streak);
      bloomBuoy(letter);
      renderLanterns(result.lanterns);
      if (result.flips) renderStrip(result.flips.tiles ?? []);
      if (result.whale) {
        app.audio.playWhale();
        if (!app.whale.breach()) {
          app.toast.show('Something vast and gentle breaches beyond the buoys.');
        }
      }
      if (result.signalDone) {
        setBuoysEnabled(false);
        nextSignalAt =
          performance.now() +
          pacingGapMs(result.streak, app.save.settings.comfort, modifier() === 'storm');
      } else {
        charIdx += 1;
        renderBuoys(signal.buoys[charIdx]);
        play(signal.chars[charIdx]);
      }
      return;
    }

    app.audio.playMiss();
    dimBuoy(letter);
    renderLanterns(result.lanterns);
    applyAssist(result.assist);
  }

  function applyAssist(assist) {
    const target = watch.target();
    if (assist === 'narrow') {
      const current = [...buoysEl.children].map((b) => b.textContent);
      const distractor = current.find((c) => c !== target) ?? target;
      renderBuoys(shufflePair(target, distractor));
    } else if (assist === 'glow') {
      const current = [...buoysEl.children].map((b) => b.textContent);
      renderBuoys(current, { glowChar: target });
    }
    play(target, { slow: true });
  }

  function bloomBuoy(letter) {
    for (const b of buoysEl.children) {
      if (b.textContent === letter) b.classList.add('bloom');
    }
    root.classList.add('wave-of-light');
    setTimeout(() => root.classList.remove('wave-of-light'), 700);
  }

  function dimBuoy(letter) {
    for (const b of buoysEl.children) {
      if (b.textContent === letter) b.classList.add('dim');
    }
  }

  function finishSignals() {
    tx?.cancel();
    app.ship.clear();
    app.scenes.go('reply', { watch });
  }

  return {
    el: root,
    enter({ watch: w }) {
      watch = w;
      signal = null;
      introQueue = -1;
      done = false;
      nextSignalAt = 0;
      captionEl.textContent = '';
      root.classList.remove('fog', 'moonless', 'storm');
      const mod = modifier();
      if (mod !== 'clear') root.classList.add(mod);
      app.sea.moonVisible = mod !== 'moonless';
      app.ship.setVisible(mod !== 'fog');
      app.rain.setActive(mod === 'storm');
      if (mod === 'storm') setTimeout(() => app.audio.playThunder(), 700);
      renderStrip();
      renderLanterns(0);
      if (watch.plan.introChar) startIntro();
      else startSignal();
    },
    exit() {
      tx?.cancel();
      tx = null;
      app.ship.clear();
      app.ship.setVisible(true);
      app.sea.moonVisible = true;
      app.rain.setActive(false);
      root.classList.remove('fog', 'moonless', 'storm', 'listening');
    },
    update() {
      const now = performance.now();

      // End of playback: open the response window.
      if (tx && tx.isDone() && !buoysEnabled && !nextSignalAt) {
        root.classList.remove('listening');
        setBuoysEnabled(true);
        enabledAt = now;
        deadline = now + GAME.RESPONSE_WINDOW_MS;
      }

      // Pacing gap elapsed: next signal.
      if (nextSignalAt && now >= nextSignalAt) {
        nextSignalAt = 0;
        startSignal();
        return;
      }

      // Response window expired.
      if (deadline && now >= deadline && buoysEnabled) {
        deadline = 0;
        if (introQueue >= 0 && signal === null) {
          // Intro is unhurried: just play it again.
          if (introQueue > 0) playIntroRep();
          else play(watch.plan.introChar, { slow: true });
          return;
        }
        const result = watch.timeout();
        if (result.action === 'replay') {
          play(watch.target(), { slow: true });
        } else {
          app.audio.playMiss();
          applyAssist(result.assist);
        }
      }
    },
    renderCanvas(ctx) {
      app.ship.render(ctx);
      app.beam.render(ctx);
      app.whale.render(ctx);
      app.rain.render(ctx);
    },
  };
}

function shufflePair(a, b) {
  return Math.random() < 0.5 ? [a, b] : [b, a];
}
