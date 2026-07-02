// End-to-end drive of the real game in headless Chrome over the DevTools
// protocol: break the seal, play a full watch on the buoys, calibrate the
// key, send the reply, reach dawn, play a second watch. Zero dependencies
// (uses Node's built-in WebSocket).
//
// Usage: node tools/e2e.mjs [appUrl]
// Expects the dev server to be running (node tools/serve.mjs).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MORSE } from '../js/core/morse.js';

const APP_URL = process.argv[2] ?? 'http://localhost:8123/?nosw&debug=1';
const CDP_PORT = 9333;
const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

const profile = mkdtempSync(path.join(tmpdir(), 'lk-e2e-'));
const chromePath = CHROME_PATHS.find((p) => {
  try {
    return !!spawn; // existence checked below by spawn failure
  } catch {
    return false;
  }
});

const chrome = spawn(CHROME_PATHS[0], [
  '--headless=new',
  '--disable-gpu',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  APP_URL,
], { stdio: 'ignore' });

let ws;
let msgId = 0;
const pending = new Map();

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function ev(expression, { awaitPromise = false } = {}) {
  const res = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise,
  });
  if (res.exceptionDetails) {
    throw new Error(`page threw: ${JSON.stringify(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text)}`);
  }
  return res.result?.value;
}

async function waitFor(expression, label, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await ev(expression)) return;
    await sleep(120);
  }
  throw new Error(`timeout waiting for: ${label}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('localhost'));
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.onopen = resolve;
          ws.onerror = reject;
        });
        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id && pending.has(msg.id)) {
            pending.get(msg.id).resolve(msg.result ?? {});
            pending.delete(msg.id);
          }
        };
        await send('Runtime.enable');
        return;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error('could not connect to headless Chrome');
}

// Simulated pointer press of a given duration on the telegraph key.
const PRESS_FN = `
window.__press = (durMs) => new Promise((resolve) => {
  const key = document.querySelector('.telegraph-key');
  const opts = { isPrimary: true, pointerId: 1, bubbles: true };
  key.dispatchEvent(new PointerEvent('pointerdown', opts));
  setTimeout(() => {
    key.dispatchEvent(new PointerEvent('pointerup', opts));
    resolve(true);
  }, durMs);
});
window.__keyChar = async (pattern) => {
  for (const sym of pattern) {
    await window.__press(sym === '-' ? 320 : 90);
    await new Promise((r) => setTimeout(r, 150));
  }
  return true;
};`;

async function playWatchOnBuoys() {
  // Answer signals until the scene changes to reply.
  for (let guard = 0; guard < 40; guard++) {
    const scene = await ev(`window.__lk.scenes.name()`);
    if (scene === 'reply') return;
    if (scene !== 'play') throw new Error(`unexpected scene ${scene}`);
    const ready = await ev(`(() => {
      const buoys = [...document.querySelectorAll('.play-screen .buoy')];
      return buoys.length > 0 && buoys.some((b) => !b.disabled);
    })()`);
    if (!ready) {
      await sleep(200);
      guard -= 1; // waiting for playback is not an answer attempt
      continue;
    }
    const clicked = await ev(`(() => {
      const target = document.querySelector('.play-screen').dataset.target;
      const buoy = [...document.querySelectorAll('.play-screen .buoy')]
        .find((b) => b.textContent === target && !b.disabled);
      if (!buoy) return false;
      buoy.click();
      return true;
    })()`);
    if (!clicked) await sleep(150);
    else await sleep(250);
  }
  throw new Error('watch never reached the reply');
}

async function doCalibrationIfNeeded() {
  const calibrated = await ev(`window.__lk.save.calibrated`);
  if (calibrated) return;
  await waitFor(
    `document.querySelector('.reply-caption')?.textContent.includes('Tap it three times')`,
    'calibration prompt'
  );
  for (let i = 0; i < 3; i++) {
    await ev(`window.__press(90)`, { awaitPromise: true });
    await sleep(200);
  }
  await waitFor(
    `document.querySelector('.reply-caption')?.textContent.includes('hold the key')`,
    'hold prompt'
  );
  await ev(`window.__press(600)`, { awaitPromise: true });
  await sleep(400);
  await ev(`window.__press(600)`, { awaitPromise: true });
  await waitFor(`window.__lk.save.calibrated === true`, 'calibration saved');
}

async function doReply() {
  const morse = JSON.stringify(MORSE);
  for (let guard = 0; guard < 30; guard++) {
    const scene = await ev(`window.__lk.scenes.name()`);
    if (scene === 'dawn') return;
    const ready = await ev(
      `document.querySelector('.telegraph-key')?.classList.contains('ready') ?? false`
    );
    if (!ready) {
      await sleep(300);
      continue;
    }
    const done = await ev(
      `(async () => {
        const MORSE = ${morse};
        const char = document.querySelector('.reply-char').textContent;
        if (!char) return false;
        return window.__keyChar(MORSE[char]);
      })()`,
      { awaitPromise: true }
    );
    await sleep(done ? 800 : 300);
  }
  throw new Error('reply never reached dawn');
}

async function main() {
  await connect();
  await waitFor(`!!window.__lk`, 'app boot');
  await ev(PRESS_FN);

  // A fresh keeper each run.
  await ev(`localStorage.clear(); location.reload();`);
  await sleep(800);
  await waitFor(`!!window.__lk`, 'app reboot');
  await ev(PRESS_FN);

  console.log('1. title: breaking the seal');
  await waitFor(`!!document.querySelector('.wax-seal')`, 'wax seal');
  await ev(`document.querySelector('.wax-seal').click()`);
  await sleep(900);
  await ev(`document.querySelector('.begin-btn').click()`);
  await waitFor(`window.__lk.scenes.name() === 'play'`, 'play scene');

  console.log('2. watch 1: answering buoys');
  await playWatchOnBuoys();

  console.log('3. reply: calibration + keying');
  await doCalibrationIfNeeded();
  await doReply();
  await waitFor(`window.__lk.scenes.name() === 'dawn'`, 'dawn scene');

  const w1 = await ev(`window.__lk.save.watchesPlayed`);
  if (w1 !== 1) throw new Error(`watchesPlayed after watch 1: ${w1}`);

  console.log('4. dawn: one more watch');
  await ev(`[...document.querySelectorAll('.dawn-buttons button')].find((b) => b.textContent.includes('One more')).click()`);
  await waitFor(`window.__lk.scenes.name() === 'play'`, 'second watch');
  await playWatchOnBuoys();
  await doReply();
  await waitFor(`window.__lk.scenes.name() === 'dawn'`, 'second dawn');

  const summary = await ev(`(() => {
    const s = window.__lk.save;
    return {
      watches: s.watchesPlayed,
      pool: s.learning.pool.join(''),
      exposures: Object.values(s.learning.letters).reduce((a, l) => a + l.exposures, 0),
      streak: s.learning.streak,
      calibrated: s.calibrated,
      keyerThreshold: s.keyer.thresholdMs,
    };
  })()`);
  console.log('summary:', JSON.stringify(summary));

  if (summary.watches !== 2) throw new Error('expected 2 watches played');
  if (summary.exposures < 16) throw new Error('expected 16+ scored exposures');
  if (!summary.calibrated) throw new Error('expected calibration to persist');

  console.log('E2E: PASS');
}

main()
  .then(() => cleanup(0))
  .catch((err) => {
    console.error('E2E: FAIL:', err.message);
    cleanup(1);
  });

function cleanup(code) {
  try {
    chrome.kill();
  } catch {}
  setTimeout(() => {
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {}
    process.exit(code);
  }, 500);
}
