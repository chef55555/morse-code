// Offline verification in two phases sharing one Chrome profile:
//   node tools/swtest.mjs install   (server running: SW installs, cache fills)
//   node tools/swtest.mjs offline   (server STOPPED: game must boot from cache)
import { spawn } from 'node:child_process';
import { rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const phase = process.argv[2];
const APP_URL = 'http://localhost:8123/?selftest=1';
const CDP_PORT = 9345;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = path.join(tmpdir(), 'lk-swtest-profile');

if (!['install', 'offline'].includes(phase)) {
  console.error('usage: node tools/swtest.mjs install|offline');
  process.exit(2);
}

if (phase === 'install') {
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
}

const chrome = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--mute-audio',
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  APP_URL,
], { stdio: 'ignore' });

let ws;
let msgId = 0;
const pending = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++msgId;
    pending.set(id, { resolve });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function ev(expression, awaitPromise = false) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  return res.result?.value;
}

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

function finish(ok, message) {
  console.log(`${ok ? 'SW-TEST' : 'SW-TEST'} ${phase}: ${ok ? 'PASS' : 'FAIL'} ${message ?? ''}`);
  try {
    chrome.kill();
  } catch {}
  setTimeout(() => process.exit(ok ? 0 : 1), 400);
}

async function main() {
  await connect();

  if (phase === 'install') {
    // Wait for the SW to control the page and the cache to fill.
    for (let i = 0; i < 80; i++) {
      const state = await ev(
        `(async () => {
          const controlled = !!navigator.serviceWorker.controller;
          const keys = await caches.keys();
          const name = keys.find((k) => k.startsWith('lk-'));
          const count = name ? (await (await caches.open(name)).keys()).length : 0;
          return { controlled, name, count, title: document.title };
        })()`,
        true
      );
      if (state?.controlled && state.count >= 48 && state.title.includes('PASS')) {
        finish(true, `cache ${state.name} holds ${state.count} entries, selftest passed`);
        return;
      }
      await sleep(300);
    }
    finish(false, 'service worker never took control with a full cache');
    return;
  }

  // Offline phase: the server is down; the page we just loaded must have
  // come from the service worker cache and fully booted.
  for (let i = 0; i < 40; i++) {
    const state = await ev(
      `({ title: document.title, booted: !!window.__lk, scene: window.__lk?.scenes?.name?.() })`
    );
    if (state?.title?.includes('PASS') && state.booted && state.scene === 'title') {
      finish(true, 'booted fully offline from the service worker cache');
      return;
    }
    if (state?.title?.includes('FAIL')) {
      finish(false, state.title);
      return;
    }
    await sleep(300);
  }
  finish(false, 'page did not boot offline');
}

main().catch((err) => finish(false, err.message));
