// The hidden author screen (five taps on the moon). Plain and functional:
// this is where Thomas writes the real letters before gifting.
import { el, clear } from '../dom.js';
import { sceneRoot } from '../scene.js';
import { gateInfo } from '../../core/envelopes.js';
import { KOCH_LETTERS } from '../../core/morse.js';
import { AUTHOR_KEY, SAVE_KEY, persistSave, migrate } from '../../core/save.js';

export function createAuthorScene(app) {
  const root = sceneRoot('author-screen');

  function persistAuthor() {
    app.storage.set(AUTHOR_KEY, app.author);
    app.storage.flush();
    app.reloadMessages();
  }

  function validate(text) {
    const upper = text.toUpperCase();
    const allowed = app.save.settings.numbers ? /[^A-Z0-9 ]/g : /[^A-Z ]/g;
    const bad = [...new Set(upper.match(allowed) ?? [])];
    const gate = gateInfo(upper);
    const warnings = [];
    if (bad.length) warnings.push(`Cannot be sent: ${bad.join(' ')}`);
    if (!bad.length && gate.position > 24) {
      warnings.push(`Opens very late (needs ${gate.gateChar}, signal ${gate.position} of ${KOCH_LETTERS.length}).`);
    }
    if (upper.replace(/\s/g, '').length > 120) {
      warnings.push('Very long: it will take many nights to reveal.');
    }
    const twin = app.messages.find(
      (m) => m.gate.gateIndex === gate.gateIndex && m.text !== upper
    );
    if (!bad.length && twin) warnings.push('Another letter opens on the same night.');
    return { upper, bad, gate, warnings };
  }

  function editor(existing) {
    const overlay = el('div', { class: 'author-editor' });
    const area = el('textarea', {
      class: 'author-textarea',
      maxlength: '300',
      placeholder: 'YOUR MESSAGE IN CAPITAL LETTERS',
    });
    area.value = existing?.text ?? '';
    const info = el('div', { class: 'author-info' });

    function refresh() {
      const v = validate(area.value);
      clear(info);
      if (area.value.trim()) {
        info.append(el('p', {
          text: v.bad.length
            ? ''
            : `Needs ${v.gate.required.size} letters · opens after ${v.gate.gateChar} (signal ${v.gate.position} of ${KOCH_LETTERS.length})`,
        }));
        for (const w of v.warnings) info.append(el('p', { class: 'author-warn', text: w }));
      }
      saveBtn.disabled = !area.value.trim() || v.bad.length > 0;
    }

    const saveBtn = el('button', {
      class: 'btn btn-gold', text: 'Save letter',
      onClick: () => {
        const text = area.value.toUpperCase().replace(/\s+/g, ' ').trim();
        if (existing?.custom) {
          const entry = app.author.added.find((m) => m.id === existing.id);
          if (entry) entry.text = text;
        } else if (existing) {
          app.author.overrides[existing.id] = text;
        } else {
          app.author.added.push({ id: `c${Date.now().toString(36)}`, text });
        }
        persistAuthor();
        render();
      },
    });

    area.addEventListener('input', refresh);
    overlay.append(
      area, info,
      el('div', { class: 'author-editor-actions' },
        saveBtn,
        el('button', { class: 'btn-quiet', text: 'Cancel', onClick: () => render() })
      )
    );
    refresh();
    return overlay;
  }

  function exportBlob(includeProgress) {
    const payload = { author: app.author };
    if (includeProgress) payload.save = app.save;
    return `LKL1:${btoa(unescape(encodeURIComponent(JSON.stringify(payload))))}`;
  }

  function importBlob(blob) {
    try {
      const raw = blob.trim();
      if (!raw.startsWith('LKL1:')) throw new Error('bad prefix');
      const payload = JSON.parse(decodeURIComponent(escape(atob(raw.slice(5)))));
      const parts = [];
      if (payload.author) parts.push(`${(payload.author.added ?? []).length} added letters, name "${payload.author.herName || 'unset'}"`);
      if (payload.save) parts.push('progress included');
      if (!confirm(`Import ${parts.join('; ')}? This replaces what is here.`)) return;
      if (payload.author) {
        app.author = payload.author;
        persistAuthor();
      }
      if (payload.save) {
        const migrated = migrate(payload.save);
        Object.assign(app.save, migrated);
        persistSave(app.storage, app.save);
      }
      app.toast.show('Imported.');
      render();
    } catch {
      app.toast.show('That did not look like an export blob.');
    }
  }

  function render() {
    clear(root);

    const nameInput = el('input', {
      class: 'author-name', type: 'text', maxlength: '24',
      placeholder: 'Her name (used on the title letter)',
    });
    nameInput.value = app.author.herName ?? '';
    nameInput.addEventListener('change', () => {
      app.author.herName = nameInput.value.trim();
      persistAuthor();
    });

    const list = el('div', { class: 'author-list' });
    app.messages.forEach((msg, i) => {
      list.append(
        el('div', { class: 'author-row' },
          el('div', { class: 'author-row-main' },
            el('span', { class: 'author-row-text', text: msg.text }),
            el('span', {
              class: 'author-row-gate',
              text: `Opens ${ordinal(i + 1)} of ${app.messages.length} · needs ${msg.gate.gateChar} (${msg.gate.position}/${KOCH_LETTERS.length})`,
            })),
          el('div', { class: 'author-row-actions' },
            el('button', { class: 'btn-quiet', text: 'Edit', onClick: () => { clear(root); root.append(editor(msg)); } }),
            el('button', {
              class: 'btn-quiet', text: 'Delete',
              onClick: () => {
                if (msg.custom) {
                  app.author.added = app.author.added.filter((m) => m.id !== msg.id);
                } else {
                  app.author.deleted.push(msg.id);
                }
                persistAuthor();
                render();
              },
            }))
        )
      );
    });

    const blobArea = el('textarea', { class: 'author-blob', placeholder: 'Paste an export blob here to import' });
    const includeProgress = el('input', { type: 'checkbox', id: 'inc-prog' });

    root.append(
      el('div', { class: 'author-panel' },
        el('h2', { class: 'screen-title', text: 'For the letter writer' }),
        el('p', { class: 'author-hint', text: 'These are the letters she will unlock. Replace the placeholders with your own words. Letters and spaces only.' }),
        nameInput,
        list,
        el('button', { class: 'btn', text: 'Add a letter', onClick: () => { clear(root); root.append(editor(null)); } }),
        el('div', { class: 'author-transfer' },
          el('label', { for: 'inc-prog' }, includeProgress, ' include her progress'),
          el('div', { class: 'author-editor-actions' },
            el('button', {
              class: 'btn-quiet', text: 'Copy export',
              onClick: async () => {
                const blob = exportBlob(includeProgress.checked);
                blobArea.value = blob;
                try {
                  await navigator.clipboard.writeText(blob);
                  app.toast.show('Copied to clipboard.');
                } catch {
                  app.toast.show('Copy failed; select the text below.');
                }
              },
            }),
            el('button', { class: 'btn-quiet', text: 'Import', onClick: () => importBlob(blobArea.value) })
          ),
          blobArea
        ),
        el('button', { class: 'btn-quiet back-btn', text: 'Back to title', onClick: () => app.scenes.go('title') })
      )
    );
  }

  return {
    el: root,
    enter() {
      render();
    },
  };
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
