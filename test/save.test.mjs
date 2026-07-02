import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCHEMA_VERSION, defaultSave, migrate, loadSave, persistSave,
  touchDaily, daysBetween, SAVE_KEY,
} from '../js/core/save.js';

function fakeStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get: (k, fb = null) => (store.has(k) ? store.get(k) : fb),
    set: (k, v) => store.set(k, v),
    dump: () => store,
  };
}

test('default save is complete and versioned', () => {
  const save = defaultSave();
  assert.equal(save.version, SCHEMA_VERSION);
  assert.deepEqual(save.learning.pool, ['K', 'M']);
  assert.equal(save.settings.comfort, 'steady');
  assert.equal(save.calibrated, false);
});

test('garbage input falls back to defaults without crashing', () => {
  assert.equal(migrate(null).version, SCHEMA_VERSION);
  assert.equal(migrate('corrupt').version, SCHEMA_VERSION);
  assert.equal(migrate({ nonsense: true }).version, SCHEMA_VERSION);
  assert.equal(migrate(42).version, SCHEMA_VERSION);
});

test('missing fields are backfilled on load', () => {
  const partial = { version: SCHEMA_VERSION, watchesPlayed: 9, settings: { volume: 0.5 } };
  const save = migrate(partial);
  assert.equal(save.watchesPlayed, 9);
  assert.equal(save.settings.volume, 0.5);
  assert.equal(save.settings.comfort, 'steady'); // backfilled
  assert.ok(save.learning);
  assert.ok(save.records);
});

test('save round-trips through injected storage', () => {
  const storage = fakeStorage();
  const save = defaultSave();
  save.watchesPlayed = 4;
  persistSave(storage, save);
  const loaded = loadSave(storage);
  assert.equal(loaded.watchesPlayed, 4);
  assert.ok(storage.dump().has(SAVE_KEY));
});

test('daily counters roll on a new date', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  save.daily.unlocks = 2;
  save.daily.watches = 3;
  touchDaily(save, '2026-07-02');
  assert.equal(save.daily.unlocks, 2); // same day: untouched
  touchDaily(save, '2026-07-03');
  assert.equal(save.daily.unlocks, 0);
  assert.equal(save.daily.watches, 0);
});

test('daysBetween handles gaps and empties', () => {
  assert.equal(daysBetween('2026-07-01', '2026-07-04'), 3);
  assert.equal(daysBetween('', '2026-07-04'), 0);
});
