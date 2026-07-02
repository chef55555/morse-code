// Dawn: the watch ends, the sky warms, ceremonies happen here.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { nextSealed, tilesFor } from '../../core/envelopes.js';
import { persistSave } from '../../core/save.js';

export function createDawnScene(app) {
  const root = sceneRoot('dawn-screen');

  function glowLabel(glow) {
    return {
      flickering: 'The lamp flickers tonight.',
      steady: 'The lamp burns steady.',
      bright: 'The lamp burns bright.',
      brilliant: 'The lamp is brilliant tonight.',
    }[glow];
  }

  function envelopeCard(msg) {
    return el(
      'div',
      { class: 'dawn-card envelope-ceremony' },
      el('div', { class: 'envelope opened' }, el('span', { class: 'seal-mark' })),
      el('p', { class: 'card-title', text: 'A letter from him has come ashore.' }),
      el('div', { class: 'strip-row preview' },
        ...tilesFor(msg.text).slice(0, 14).map((t) =>
          t.type === 'gap'
            ? el('span', { class: 'tile-gap' })
            : el('span', { class: 'tile' })
        )
      ),
      el('p', { class: 'card-sub', text: 'Its words will appear as you catch signals.' })
    );
  }

  function readingCard(msgId) {
    const msg = app.messages.find((m) => m.id === msgId);
    if (!msg) return null;
    return el(
      'div',
      { class: 'dawn-card reading-ceremony' },
      el('p', { class: 'card-title', text: 'His letter is complete.' }),
      el('p', { class: 'parchment-text', text: msg.text }),
      el('button', {
        class: 'btn',
        text: 'Hear it as light',
        onClick: () => {
          const tx = app.transmitter.transmit(msg.text, { slow: true, interCharMs: 480 });
          app.ship.attach(tx);
        },
      }),
      el('p', { class: 'card-sub', text: 'It rests in your keepsake drawer now.' })
    );
  }

  return {
    el: root,
    enter({ dawn }) {
      clear(root);
      persistSave(app.storage, app.save);

      const poolPlus = app.save.pendingIntro
        ? [...app.save.learning.pool, app.save.pendingIntro]
        : app.save.learning.pool;
      const sealed = nextSealed(app.messages, app.save, poolPlus);

      const cards = [];

      if (dawn.unlockChar) {
        cards.push(
          el(
            'div',
            { class: 'dawn-card unlock-ceremony' },
            el('p', { class: 'card-title', text: 'A new signal reaches the shore tonight.' }),
            el('div', { class: 'unlock-char', text: dawn.unlockChar }),
            el('button', {
              class: 'btn',
              text: 'Hear it',
              onClick: () => {
                const tx = app.transmitter.transmit(dawn.unlockChar, { slow: true });
                app.ship.attach(tx);
              },
            })
          )
        );
      }

      for (const msg of dawn.envelopeUnlocks) cards.push(envelopeCard(msg));
      if (dawn.readingCeremony) {
        const card = readingCard(dawn.readingCeremony);
        if (card) cards.push(card);
      }

      root.append(
        el('div', { class: 'dawn-panel' },
          el('h2', { class: 'dawn-title', text: 'Dawn' }),
          el('div', { class: `lamp-icon glow-${dawn.glow}` }),
          el('p', { class: 'dawn-glow', text: glowLabel(dawn.glow) }),
          el('p', {
            class: 'dawn-stats',
            text: `${dawn.lanterns} lantern${dawn.lanterns === 1 ? '' : 's'} lit tonight` +
              (dawn.chainBest >= 3 ? ` · best chain ${dawn.chainBest}` : ''),
          }),
          dawn.dawnPost
            ? el('p', { class: 'dawn-post', text: 'He stayed up writing. One extra character came free.' })
            : null,
          ...cards,
          sealed
            ? el('div', { class: 'dawn-card sealed-tease' },
                el('div', { class: 'envelope sealed' }, el('span', { class: 'seal-mark' })),
                el('p', {
                  class: 'card-sub',
                  text: sealed.missing === 0
                    ? 'A letter waits for the next dawn.'
                    : `${sealed.missing} signal${sealed.missing === 1 ? '' : 's'} to go.`,
                }))
            : null,
          el('p', { class: 'forecast', text: dawn.forecast }),
          el('div', { class: 'dawn-buttons' },
            el('button', {
              class: 'btn btn-gold',
              text: 'One more watch',
              onClick: () => app.startWatch({}),
            }),
            el('button', {
              class: 'btn-quiet',
              text: 'Back to shore',
              onClick: () => app.scenes.go('title'),
            })
          )
        )
      );
    },
    exit() {
      app.ship.clear();
    },
    renderCanvas(ctx) {
      app.ship.render(ctx);
      app.beam.render(ctx);
    },
  };
}
