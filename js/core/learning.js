// The learning engine: per-letter mastery, Koch unlock gate with mercy rule,
// weighted signal selection, buoy and distractor logic. Pure module.
import { KOCH_LETTERS } from './morse.js';
import { GAME } from './constants.js';

export const RECENT_WINDOW = 25;
export const EMA_ALPHA = 0.3;
export const SOLID_ACCURACY = 0.9;
export const SOLID_EXPOSURES = 15;
export const UNLOCK_MIN_EXPOSURES = 10;

// Rhythm mirrors and near-mirrors, plus the length families.
export const CONFUSABLE = {
  K: ['R'], R: ['K'], A: ['N'], N: ['A'], D: ['U'], U: ['D'],
  G: ['W'], W: ['G'], B: ['V'], V: ['B'], F: ['L'], L: ['F'],
  Q: ['Y'], Y: ['Q'], X: ['P'], P: ['X'],
  E: ['I', 'S', 'H'], I: ['E', 'S', 'H'], S: ['E', 'I', 'H'], H: ['E', 'I', 'S'],
  T: ['M', 'O'], M: ['T', 'O'], O: ['T', 'M'],
};

export function newLetterState(char, signalIndex = 0) {
  return {
    char,
    exposures: 0,
    hits: 0,
    misses: 0,
    recent: [],
    emaResponseMs: 0,
    lastSeenSignalIndex: signalIndex,
    unlockedAtIndex: signalIndex,
  };
}

export function initLearning() {
  const learning = {
    letters: {},
    pool: ['K', 'M'],
    globalSignalIndex: 0,
    poolRecent: [],
    sinceUnlock: { exposures: 0, hits: 0 },
    streak: 0,
  };
  for (const char of learning.pool) {
    learning.letters[char] = newLetterState(char);
  }
  return learning;
}

export function recentAccuracy(ls) {
  if (ls.recent.length < 5) return 1.0; // optimistic prior
  return ls.recent.reduce((a, b) => a + (b ? 1 : 0), 0) / ls.recent.length;
}

export function poolAccuracy(learning) {
  if (learning.poolRecent.length < 5) return 1.0;
  return (
    learning.poolRecent.reduce((a, b) => a + (b ? 1 : 0), 0) /
    learning.poolRecent.length
  );
}

export function isSolid(ls) {
  return recentAccuracy(ls) >= SOLID_ACCURACY && ls.exposures >= SOLID_EXPOSURES;
}

// Record the FIRST-TRY outcome of a scored signal (assist retries never count).
export function recordOutcome(learning, char, correct, responseMs) {
  const ls = learning.letters[char];
  if (!ls) return;
  learning.globalSignalIndex += 1;
  ls.lastSeenSignalIndex = learning.globalSignalIndex;
  ls.exposures += 1;
  if (correct) ls.hits += 1;
  else ls.misses += 1;
  ls.recent.push(!!correct);
  if (ls.recent.length > RECENT_WINDOW) ls.recent.shift();
  if (correct && responseMs > 0) {
    ls.emaResponseMs =
      ls.emaResponseMs === 0
        ? responseMs
        : EMA_ALPHA * responseMs + (1 - EMA_ALPHA) * ls.emaResponseMs;
  }
  learning.poolRecent.push(!!correct);
  if (learning.poolRecent.length > RECENT_WINDOW) learning.poolRecent.shift();
  learning.sinceUnlock.exposures += 1;
  if (correct) learning.sinceUnlock.hits += 1;
  learning.streak = correct ? learning.streak + 1 : 0;
}

function newestChar(learning) {
  let best = null;
  for (const char of learning.pool) {
    const ls = learning.letters[char];
    if (!best || ls.unlockedAtIndex > learning.letters[best].unlockedAtIndex) {
      best = char;
    }
  }
  return best;
}

// Weighted pick. warmup biases toward solid letters for a gentle comeback.
export function pickNextSignal(learning, lastChar, rng, { warmup = false } = {}) {
  const pool = learning.pool;
  if (pool.length === 0) return null;

  const gapOf = (char) =>
    learning.globalSignalIndex - learning.letters[char].lastSeenSignalIndex;

  const starving = pool.filter((c) => gapOf(c) > GAME.STARVATION_GAP);
  if (starving.length) {
    return starving.reduce((a, b) => (gapOf(a) >= gapOf(b) ? a : b));
  }

  const newest = newestChar(learning);
  const weights = pool.map((char) => {
    const ls = learning.letters[char];
    let w = 1.0;
    const acc = recentAccuracy(ls);
    if (acc < 0.75 || (ls.emaResponseMs > 3500 && ls.exposures >= 5)) w *= 3.0;
    else if (acc < 0.9) w *= 1.75;
    if (char === newest && ls.exposures < GAME.SPOTLIGHT_EXPOSURES) w *= 2.5;
    if (gapOf(char) > 4 * pool.length) w = Math.max(w, 4.0);
    if (char === lastChar && pool.length > 2) w *= 0.25;
    if (warmup) w *= isSolid(ls) ? 2.0 : 0.75;
    return w;
  });

  return weightedSample(pool, weights, rng);
}

function weightedSample(items, weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function buoyCountFor(poolSize, tallScreen = true) {
  if (poolSize <= 3) return 2;
  if (poolSize <= 5) return 3;
  if (poolSize <= 9) return 4;
  return tallScreen ? 5 : 4;
}

// Distractors from the pool. Confusable partners only once both are solid
// (then favored 2x); at most one confusable of the target until the whole
// pool is comfortably accurate.
export function pickDistractors(learning, target, count, rng) {
  const candidates = learning.pool.filter((c) => c !== target);
  if (candidates.length <= count) return [...candidates];

  const confusables = new Set(CONFUSABLE[target] ?? []);
  const targetSolid = isSolid(learning.letters[target]);
  const maxConfusables = poolAccuracy(learning) > 0.92 ? 2 : 1;

  const picked = [];
  let confusablesPicked = 0;
  const remaining = [...candidates];
  while (picked.length < count && remaining.length) {
    const weights = remaining.map((char) => {
      if (confusables.has(char)) {
        const bothSolid = targetSolid && isSolid(learning.letters[char]);
        if (!bothSolid || confusablesPicked >= maxConfusables) return 0.0001;
        return 2.0;
      }
      return 1.0;
    });
    const char = weightedSample(remaining, weights, rng);
    picked.push(char);
    if (confusables.has(char)) confusablesPicked += 1;
    remaining.splice(remaining.indexOf(char), 1);
  }
  return picked;
}

// Unlock gate, checked at watch end. Returns the next Koch letter or null.
export function checkUnlock(learning, { includeDigits = false } = {}) {
  const order = includeDigits
    ? [...KOCH_LETTERS, ...'5923847160'.split('')]
    : KOCH_LETTERS;
  const next = order.find((c) => !learning.pool.includes(c));
  if (!next) return null;

  const everyLetterSeen = learning.pool.every(
    (c) => learning.letters[c].exposures >= UNLOCK_MIN_EXPOSURES
  );
  const windowFull = learning.poolRecent.length >= RECENT_WINDOW;
  const acc = poolAccuracy(learning);
  if (everyLetterSeen && windowFull && acc >= 0.9) return next;

  // Mercy rule: steady effort unlocks too ("the harbor master vouches for you").
  const su = learning.sinceUnlock;
  if (su.exposures >= 60 && su.hits / su.exposures >= 0.85) return next;
  if (su.exposures >= 100 && su.hits / su.exposures >= 0.8) return next;

  return null;
}

export function introduceLetter(learning, char) {
  if (learning.pool.includes(char)) return;
  learning.pool.push(char);
  learning.letters[char] = newLetterState(char, learning.globalSignalIndex);
  learning.sinceUnlock = { exposures: 0, hits: 0 };
}
