// The field journal: a stamp per letter, mastery shown as a filling ring.
// Notation appears as light sparks, and only for letters already learned.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { KOCH_LETTERS, KOCH_DIGITS, patternFor } from '../../core/morse.js';
import { recentAccuracy, isSolid } from '../../core/learning.js';

export function createJournalScene(app) {
  const root = sceneRoot('journal-screen');
  const gridEl = el('div', { class: 'journal-grid' });
  const songEl = el('div', { class: 'journal-song' });
  root.append(
    el('h2', { class: 'screen-title', text: 'Field Journal' }),
    gridEl,
    songEl,
    el('button', { class: 'btn-quiet back-btn', text: 'Back to shore', onClick: () => app.scenes.go('title') })
  );

  function ringStamp(char) {
    const learning = app.save.learning;
    const learned = learning.pool.includes(char);
    const ls = learning.letters[char];
    const acc = learned ? recentAccuracy(ls) : 0;
    const C = 2 * Math.PI * 26;

    const stamp = el('button', {
      class: `journal-stamp ${learned ? 'learned' : 'locked'} ${learned && isSolid(ls) ? 'solid' : ''}`,
      disabled: learned ? null : true,
      onClick: () => {
        if (!learned) return;
        const tx = app.transmitter.transmit(char, { slow: true });
        app.ship.attach(tx);
        showSong(char);
      },
    });
    stamp.innerHTML = `
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="30" r="26" class="ring-track"/>
        <circle cx="30" cy="30" r="26" class="ring-fill"
          stroke-dasharray="${(acc * C).toFixed(1)} ${C.toFixed(1)}"
          transform="rotate(-90 30 30)"/>
      </svg>
      <span class="stamp-char">${learned ? char : '~'}</span>`;
    return stamp;
  }

  function showSong(char) {
    clear(songEl);
    const pattern = patternFor(char);
    songEl.append(
      el('span', { class: 'song-label', text: `The song of ${char}` }),
      el('span', { class: 'sparks' },
        ...[...pattern].map((s) =>
          el('span', { class: `spark ${s === '-' ? 'spark-long' : ''}` })
        ))
    );
  }

  return {
    el: root,
    enter() {
      clear(gridEl);
      clear(songEl);
      const order = app.save.settings.numbers
        ? [...KOCH_LETTERS, ...KOCH_DIGITS]
        : KOCH_LETTERS;
      for (const char of order) gridEl.append(ringStamp(char));
    },
    exit() {
      app.ship.clear();
    },
    renderCanvas(ctx) {
      app.ship.render(ctx);
    },
  };
}
