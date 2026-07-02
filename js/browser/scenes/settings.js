// The lantern room: comfort settings that never break the pedagogy
// (element speed is untouchable), plus the dedication plaque.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { KOCH_LETTERS } from '../../core/morse.js';
import { persistSave, defaultSave, SAVE_KEY } from '../../core/save.js';
import { VERSION } from '../../version.js';

export function createSettingsScene(app) {
  const root = sceneRoot('settings-screen');

  function saveSettings() {
    persistSave(app.storage, app.save);
  }

  function row(label, control) {
    return el('div', { class: 'settings-row' }, el('span', { class: 'settings-label', text: label }), control);
  }

  function select(options, current, onChange) {
    const sel = el('select', { class: 'settings-select' });
    for (const [value, label] of options) {
      const opt = el('option', { value, text: label });
      if (value === current) opt.selected = true;
      sel.append(opt);
    }
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }

  function toggle(current, onChange) {
    const btn = el('button', {
      class: `settings-toggle ${current ? 'on' : ''}`,
      text: current ? 'On' : 'Off',
    });
    btn.addEventListener('click', () => {
      const next = !btn.classList.contains('on');
      btn.classList.toggle('on', next);
      btn.textContent = next ? 'On' : 'Off';
      onChange(next);
    });
    return btn;
  }

  function render() {
    clear(root);
    const s = app.save.settings;
    let resetArmed = false;

    const volume = el('input', {
      type: 'range', min: '0', max: '100', value: String(Math.round(s.volume * 100)),
      class: 'settings-slider',
    });
    volume.addEventListener('input', () => {
      s.volume = Number(volume.value) / 100;
      app.audio.setVolume(s.volume);
      saveSettings();
    });
    volume.addEventListener('change', () => app.audio.playSuccess());

    const resetBtn = el('button', { class: 'btn danger-btn', text: 'Start over from the first night' });
    resetBtn.addEventListener('click', () => {
      if (!resetArmed) {
        resetArmed = true;
        resetBtn.textContent = 'Are you sure? Every lantern goes dark.';
        setTimeout(() => {
          resetArmed = false;
          resetBtn.textContent = 'Start over from the first night';
        }, 4000);
        return;
      }
      // Author letters live under their own key and survive this.
      app.storage.remove(SAVE_KEY);
      Object.assign(app.save, defaultSave());
      persistSave(app.storage, app.save);
      app.toast.show('The sea begins again.');
      app.scenes.go('title');
    });

    root.append(
      el('h2', { class: 'screen-title', text: 'The Lantern Room' }),
      el('div', { class: 'settings-list' },
        row('Sound', volume),
        row('Tone', select(
          [['440', 'Low'], ['600', 'Mid'], ['750', 'High']],
          String(s.toneHz),
          (v) => { s.toneHz = Number(v); app.audio.setToneHz(s.toneHz); app.audio.playSuccess(); saveSettings(); }
        )),
        app.haptics.supported
          ? row('Vibration', toggle(s.haptics, (v) => { s.haptics = v; if (v) app.haptics.tick(); saveSettings(); }))
          : null,
        row('Light flash', select(
          [['soft', 'Soft'], ['standard', 'Standard'], ['bright', 'Bright']],
          s.light,
          (v) => { s.light = v; saveSettings(); }
        )),
        row('Sea pace', select(
          [['calm', 'Calm'], ['steady', 'Steady'], ['brisk', 'Brisk']],
          s.comfort,
          (v) => { s.comfort = v; saveSettings(); }
        )),
        row('Reduced motion', toggle(s.reducedMotion, (v) => {
          s.reducedMotion = v;
          document.body.classList.toggle('reduced-motion', v);
          app.view.userReducedMotion = v;
          saveSettings();
        })),
        row('High contrast', toggle(s.highContrast, (v) => {
          s.highContrast = v;
          document.body.classList.toggle('high-contrast', v);
          saveSettings();
        })),
        app.save.learning.pool.length >= KOCH_LETTERS.length
          ? row('Harbor numbers', toggle(s.numbers, (v) => { s.numbers = v; saveSettings(); }))
          : null,
        el('button', {
          class: 'btn', text: 'Re-tune the key',
          onClick: () => {
            app.save.calibrated = false;
            saveSettings();
            app.toast.show('The key will learn your hand on the next reply.');
          },
        }),
        resetBtn
      ),
      el('div', { class: 'plaque' },
        el('p', { class: 'plaque-text', text: 'Built for you, one dot at a time.' }),
        el('p', { class: 'plaque-version', text: `The Lightkeeper's Letters · v${VERSION}` })
      ),
      el('button', { class: 'btn-quiet back-btn', text: 'Back to shore', onClick: () => app.scenes.go('title') })
    );
  }

  return {
    el: root,
    enter() {
      render();
    },
  };
}
