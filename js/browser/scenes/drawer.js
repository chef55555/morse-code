// The keepsake drawer: opened letters to reread and replay as light,
// arriving letters mid-reveal, and sealed envelopes with progress rings.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { tilesFor, tileCount, missingLetters } from '../../core/envelopes.js';

export function createDrawerScene(app) {
  const root = sceneRoot('drawer-screen');
  const listEl = el('div', { class: 'drawer-list' });
  const readerEl = el('div', { class: 'reader-overlay hidden' });
  root.append(
    el('h2', { class: 'screen-title', text: 'Keepsake Drawer' }),
    listEl,
    el('button', { class: 'btn-quiet back-btn', text: 'Back to shore', onClick: () => app.scenes.go('title') }),
    readerEl
  );

  function openReader(msg) {
    clear(readerEl);
    readerEl.classList.remove('hidden');
    readerEl.append(
      el('div', { class: 'parchment reader-card' },
        el('p', { class: 'parchment-text', text: msg.text }),
        el('div', { class: 'reader-actions' },
          el('button', {
            class: 'btn',
            text: 'Hear it as light',
            onClick: () => {
              const tx = app.transmitter.transmit(msg.text, { slow: true, interCharMs: 480 });
              app.ship.attach(tx);
            },
          }),
          el('button', {
            class: 'btn-quiet',
            text: 'Close',
            onClick: () => {
              app.ship.clear();
              readerEl.classList.add('hidden');
            },
          })
        ))
    );
  }

  function card(msg) {
    const env = app.save.envelopes[msg.id];
    const total = tileCount(msg.text);

    if (env && env.revealed >= total) {
      const preview = msg.text.split(/\s+/).slice(0, 3).join(' ');
      return el('button', {
        class: 'drawer-card opened',
        onClick: () => openReader(msg),
      },
        el('span', { class: 'card-preview', text: preview + (preview.length < msg.text.length ? '…' : '') }),
        el('span', { class: 'card-sub', text: 'Read again' })
      );
    }

    if (env) {
      const row = el('div', { class: 'strip-row preview' });
      let idx = 0;
      for (const token of tilesFor(msg.text)) {
        if (token.type === 'gap') {
          row.append(el('span', { class: 'tile-gap' }));
          continue;
        }
        const revealed = idx < env.revealed;
        row.append(el('span', { class: `tile ${revealed ? 'revealed' : ''}`, text: revealed ? token.char : '' }));
        idx += 1;
      }
      return el('div', { class: 'drawer-card arriving' }, row,
        el('span', { class: 'card-sub', text: 'Still arriving, signal by signal.' }));
    }

    const missing = missingLetters(msg, app.save.learning.pool).length;
    const required = msg.gate.required.size;
    const progress = required ? (required - missing) / required : 0;
    const C = 2 * Math.PI * 15;
    const ring = el('span', { class: 'seal-ring' });
    ring.innerHTML = `
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15" class="ring-track"/>
        <circle cx="18" cy="18" r="15" class="ring-fill"
          stroke-dasharray="${(progress * C).toFixed(1)} ${C.toFixed(1)}"
          transform="rotate(-90 18 18)"/>
      </svg>`;
    return el('div', { class: 'drawer-card sealed-card' },
      el('div', { class: 'envelope sealed small' }, el('span', { class: 'seal-mark' })),
      ring,
      el('span', {
        class: 'card-sub',
        text: `${missing} signal${missing === 1 ? '' : 's'} to go`,
      })
    );
  }

  return {
    el: root,
    enter() {
      clear(listEl);
      readerEl.classList.add('hidden');
      for (const msg of app.messages) listEl.append(card(msg));
    },
    exit() {
      app.ship.clear();
    },
    renderCanvas(ctx) {
      app.ship.render(ctx);
    },
  };
}
