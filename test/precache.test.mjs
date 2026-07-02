// The offline guarantee, enforced at test time: every runtime file must be
// in sw.js PRECACHE, every PRECACHE entry must exist on disk, and the cache
// version must match js/version.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../js/version.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const swSource = readFileSync(path.join(root, 'sw.js'), 'utf8');

function precacheList() {
  const match = swSource.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert.ok(match, 'PRECACHE array found in sw.js');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

// Files the browser never requests.
const EXCLUDE_DIRS = new Set(['.git', '.claude', 'node_modules', 'test', 'tools']);
const EXCLUDE_FILES = new Set(['package.json', 'README.md', 'TESTING.md', '.gitignore', 'sw.js']);

function walk(dir, base = '') {
  const files = [];
  for (const name of readdirSync(dir)) {
    const rel = base ? `${base}/${name}` : name;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!EXCLUDE_DIRS.has(name)) files.push(...walk(full, rel));
    } else if (!EXCLUDE_FILES.has(name)) {
      files.push(rel);
    }
  }
  return files;
}

test('every runtime file is precached', () => {
  const precache = new Set(precacheList());
  const missing = walk(root).filter((f) => !precache.has(f));
  assert.deepEqual(missing, [], `add to sw.js PRECACHE: ${missing.join(', ')}`);
});

test('every precache entry exists on disk', () => {
  const ghosts = precacheList()
    .filter((entry) => entry !== './')
    .filter((entry) => !existsSync(path.join(root, entry)));
  assert.deepEqual(ghosts, [], `remove from sw.js PRECACHE: ${ghosts.join(', ')}`);
});

test('cache version matches the app version', () => {
  const match = swSource.match(/const CACHE = 'lk-v([^']+)'/);
  assert.ok(match, 'CACHE constant found');
  assert.equal(match[1], VERSION, 'bump sw.js CACHE together with js/version.js');
});
