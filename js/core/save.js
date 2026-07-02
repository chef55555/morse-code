// Persisted save: schema, defaults, migration chain. Storage is injected so
// tests can pass a fake. Author content lives under its own key so a
// progress reset never destroys Thomas's letters.
import { initLearning } from './learning.js';
import { defaultKeyerModel } from './keyer.js';

export const SCHEMA_VERSION = 1;
export const SAVE_KEY = 'lk.save';
export const AUTHOR_KEY = 'lk.author';

export function defaultSave() {
  return {
    version: SCHEMA_VERSION,
    watchesPlayed: 0,
    onboarded: false,
    learning: initLearning(),
    daily: { date: '', unlocks: 0, envelopes: 0, watches: 0, dawnPost: false },
    lastPlayedDate: '',
    envelopes: {}, // id -> { unlockedAtWatch, revealed, read }
    activeMessageId: null,
    pendingIntro: null, // letter announced at dawn, introduced next watch
    pendingReading: null, // fully revealed message awaiting its ceremony
    nextModifier: 'clear',
    keyer: defaultKeyerModel(),
    calibrated: false,
    records: { bestStreak: 0, whaleSeenAtWatch: 0 },
    settings: {
      volume: 0.8,
      toneHz: 600,
      haptics: true,
      light: 'standard', // soft | standard | bright
      comfort: 'steady', // calm | steady | brisk
      leftHand: false,
      highContrast: false,
      reducedMotion: false, // user override on top of the media query
      numbers: false, // Harbor Numbers chapter, offered post-alphabet
    },
  };
}

export function defaultAuthor() {
  return { version: 1, herName: '', overrides: {}, added: [], deleted: [] };
}

// Ordered migration chain: index i upgrades version i+1 to i+2.
const MIGRATIONS = [];

export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.version !== 'number') {
    return defaultSave();
  }
  let save = raw;
  try {
    for (let v = save.version; v < SCHEMA_VERSION; v++) {
      save = MIGRATIONS[v - 1](save);
      save.version = v + 1;
    }
  } catch {
    return defaultSave();
  }
  // Backfill any newly added top-level fields defensively.
  const base = defaultSave();
  for (const key of Object.keys(base)) {
    if (save[key] === undefined) save[key] = base[key];
  }
  for (const key of Object.keys(base.settings)) {
    if (save.settings[key] === undefined) save.settings[key] = base.settings[key];
  }
  return save;
}

export function loadSave(storage) {
  return migrate(storage.get(SAVE_KEY, null));
}

export function persistSave(storage, save) {
  storage.set(SAVE_KEY, save);
}

// Roll daily counters when the calendar day changes.
export function touchDaily(save, dateStr) {
  if (save.daily.date !== dateStr) {
    save.daily = { date: dateStr, unlocks: 0, envelopes: 0, watches: 0, dawnPost: false };
  }
}

export function daysBetween(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return 0;
  const from = new Date(`${fromDateStr}T00:00:00`);
  const to = new Date(`${toDateStr}T00:00:00`);
  return Math.round((to - from) / 86400000);
}
