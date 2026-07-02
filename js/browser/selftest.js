// In-browser smoke suite (?selftest=1). Results land in document.title
// as 'LK-SELFTEST: PASS' or 'LK-SELFTEST: FAIL ...' plus a #selftest node,
// so headless tooling (or a human) can read them.
import { patternToTimeline } from '../core/timing.js';
import { MORSE } from '../core/morse.js';

export async function runSelftest(app) {
  const failures = [];
  const check = (name, cond) => {
    if (!cond) failures.push(name);
  };

  try {
    check('canvas-context', !!document.getElementById('sea').getContext('2d'));
    check('scene-title', app.scenes.name() === 'title');
    check('messages-merged', Array.isArray(app.messages) && app.messages.length >= 1);
    check('save-loaded', app.save && Array.isArray(app.save.learning.pool));
    check('morse-table', MORSE.K === '-.-' && MORSE.E === '.');
    const tl = patternToTimeline('-.-', { unitMs: 80 });
    check('timeline-math', Math.round(tl.durationMs) === 720);

    try {
      localStorage.setItem('lk.selftest', 'x');
      check('storage-roundtrip', localStorage.getItem('lk.selftest') === 'x');
      localStorage.removeItem('lk.selftest');
    } catch {
      failures.push('storage-roundtrip');
    }

    try {
      const res = await fetch('manifest.webmanifest');
      const manifest = await res.json();
      check('manifest-fetch', manifest.display === 'standalone');
    } catch {
      failures.push('manifest-fetch');
    }

    check('transmit-builds', app.transmitter.buildTimeline('K').segments.length === 5);
  } catch (err) {
    failures.push(`threw:${err.message}`);
  }

  const verdict = failures.length ? `LK-SELFTEST: FAIL ${failures.join(',')}` : 'LK-SELFTEST: PASS';
  document.title = verdict;
  const node = document.createElement('div');
  node.id = 'selftest';
  node.style.display = 'none';
  node.textContent = verdict;
  document.body.appendChild(node);
  return failures;
}
