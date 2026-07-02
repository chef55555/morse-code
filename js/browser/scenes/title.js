// The title is a letter from him. Breaking its wax seal is the audio
// unlock gesture. The moon above hides the author door (five taps).
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { daysBetween } from '../../core/save.js';

export function createTitleScene(app) {
  const root = sceneRoot('title-screen');
  let moonTaps = [];

  function herName() {
    return app.author?.herName?.trim() || 'my lightkeeper';
  }

  function letterBody(comeback) {
    if (!app.save.onboarded) {
      return [
        'I am out on the dark water tonight, but I can see your lamp from here.',
        'Learn the language of the light, and every letter I send will find its way home to you.',
        'Keep the light burning tonight.',
      ];
    }
    if (comeback) {
      return ['The sea kept your place. The ship is still out there, waiting for your light.'];
    }
    return ['The ship is out there tonight, waiting for your light.'];
  }

  function render() {
    clear(root);
    const comeback =
      app.save.lastPlayedDate &&
      daysBetween(app.save.lastPlayedDate, app.todayStr()) >= 3;

    const sealed = !app.save.onboarded;

    const letter = el(
      'div',
      { class: 'parchment title-letter' },
      el('p', { class: 'salutation', text: `To ${herName()},` }),
      ...letterBody(comeback).map((line) => el('p', { text: line })),
      el('p', { class: 'signoff', text: 'Yours, from the sea.' })
    );

    const begin = el('button', {
      class: 'btn btn-gold begin-btn',
      text: app.save.onboarded ? 'Begin the watch' : 'Begin your first watch',
      onClick: async () => {
        await app.audio.unlock();
        app.startWatch({ comeback });
      },
    });

    if (sealed) {
      letter.classList.add('folded');
      begin.classList.add('hidden');
      const seal = el('button', {
        class: 'wax-seal',
        'aria-label': 'Break the seal',
        onClick: async () => {
          await app.audio.unlock();
          seal.classList.add('cracked');
          setTimeout(() => {
            seal.remove();
            letter.classList.remove('folded');
            begin.classList.remove('hidden');
          }, 650);
        },
      });
      letter.appendChild(seal);
    }

    const icons = el(
      'div',
      { class: 'title-icons' },
      app.save.onboarded &&
        el('button', {
          class: 'btn-quiet', text: 'Journal',
          onClick: () => app.scenes.go('journal'),
        }),
      app.save.onboarded &&
        el('button', {
          class: 'btn-quiet', text: 'Letters',
          onClick: () => app.scenes.go('drawer'),
        }),
      el('button', {
        class: 'btn-quiet', text: 'Lantern',
        onClick: () => app.scenes.go('settings'),
      })
    );

    // Invisible hotspot over the painted moon (author door: 5 taps in 4s).
    const moon = el('button', {
      class: 'moon-hotspot',
      'aria-label': 'moon',
      onClick: () => {
        const now = performance.now();
        moonTaps = moonTaps.filter((t) => now - t < 4000);
        moonTaps.push(now);
        if (moonTaps.length >= 5) {
          moonTaps = [];
          app.scenes.go('author');
        }
      },
    });

    root.append(moon, letter, begin, icons);
  }

  return {
    el: root,
    enter() {
      app.sea.moonVisible = true;
      app.ship.setVisible(true);
      app.ship.clear();
      render();
    },
    renderCanvas(ctx) {
      app.ship.render(ctx);
      app.beam.render(ctx);
    },
  };
}
