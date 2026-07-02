import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initLearning, newLetterState, recordOutcome, recentAccuracy, isSolid,
  pickNextSignal, buoyCountFor, pickDistractors, checkUnlock, introduceLetter,
} from '../js/core/learning.js';
import { mulberry32 } from '../js/core/rng.js';

function learningWith(letters) {
  const learning = initLearning();
  learning.pool = Object.keys(letters);
  learning.letters = {};
  for (const [char, patch] of Object.entries(letters)) {
    learning.letters[char] = { ...newLetterState(char), ...patch };
  }
  return learning;
}

const manyTrue = (n) => Array.from({ length: n }, () => true);
const solidState = { exposures: 20, hits: 19, recent: manyTrue(25) };

test('recordOutcome tracks streaks, windows, and response EMA', () => {
  const learning = initLearning();
  recordOutcome(learning, 'K', true, 1000);
  recordOutcome(learning, 'K', true, 2000);
  recordOutcome(learning, 'M', false, 0);
  assert.equal(learning.letters.K.exposures, 2);
  assert.equal(learning.letters.K.hits, 2);
  assert.equal(learning.streak, 0); // reset by the M miss
  assert.equal(learning.globalSignalIndex, 3);
  assert.ok(learning.letters.K.emaResponseMs > 1000);
  recordOutcome(learning, 'M', true, 500);
  assert.equal(learning.streak, 1);
});

test('weak letters are picked about three times as often', () => {
  const learning = learningWith({
    K: { exposures: 25, recent: [...manyTrue(10), ...Array(15).fill(false)] }, // weak
    M: solidState,
  });
  const rng = mulberry32(7);
  let k = 0;
  const draws = 6000;
  for (let i = 0; i < draws; i++) {
    if (pickNextSignal(learning, null, rng) === 'K') k += 1;
  }
  const share = k / draws;
  assert.ok(share > 0.68 && share < 0.82, `K share ${share} not near 0.75`);
});

test('the last signal is damped to avoid echo repeats', () => {
  const learning = learningWith({ K: solidState, M: solidState, U: solidState });
  const rng = mulberry32(11);
  let k = 0;
  const draws = 6000;
  for (let i = 0; i < draws; i++) {
    if (pickNextSignal(learning, 'K', rng) === 'K') k += 1;
  }
  const share = k / draws;
  assert.ok(share < 0.16, `damped K share ${share} should be near 0.11`);
});

test('a starving letter is forced back in', () => {
  const learning = learningWith({
    K: { ...solidState, lastSeenSignalIndex: 0 },
    M: { ...solidState, lastSeenSignalIndex: 40 },
  });
  learning.globalSignalIndex = 40;
  assert.equal(pickNextSignal(learning, null, mulberry32(1)), 'K');
});

test('unlock gate opens at 90 percent over a full window', () => {
  const learning = learningWith({
    K: { ...solidState, exposures: 15 },
    M: { ...solidState, exposures: 15 },
  });
  learning.poolRecent = [...manyTrue(23), false, false]; // 23/25 = 92%
  assert.equal(checkUnlock(learning), 'U');

  learning.poolRecent = [...manyTrue(22), false, false, false]; // 88%
  learning.sinceUnlock = { exposures: 30, hits: 26 };
  assert.equal(checkUnlock(learning), null);
});

test('mercy rule vouches for steady effort', () => {
  const learning = learningWith({
    K: { ...solidState, exposures: 30 },
    M: { ...solidState, exposures: 30 },
  });
  learning.poolRecent = [...manyTrue(21), false, false, false, false]; // 84%
  learning.sinceUnlock = { exposures: 60, hits: 51 }; // 85% over 60
  assert.equal(checkUnlock(learning), 'U');
  learning.sinceUnlock = { exposures: 100, hits: 80 }; // 80% over 100
  assert.equal(checkUnlock(learning), 'U');
  learning.sinceUnlock = { exposures: 59, hits: 51 };
  assert.equal(checkUnlock(learning), null);
});

test('introduceLetter grows the pool and resets the mercy window', () => {
  const learning = initLearning();
  learning.sinceUnlock = { exposures: 40, hits: 30 };
  introduceLetter(learning, 'U');
  assert.deepEqual(learning.pool, ['K', 'M', 'U']);
  assert.equal(learning.sinceUnlock.exposures, 0);
  assert.ok(learning.letters.U);
});

test('buoy count follows pool size and screen height', () => {
  assert.equal(buoyCountFor(2), 2);
  assert.equal(buoyCountFor(4), 3);
  assert.equal(buoyCountFor(7), 4);
  assert.equal(buoyCountFor(12, true), 5);
  assert.equal(buoyCountFor(12, false), 4);
});

test('confusable distractors wait until both letters are solid', () => {
  const rng = mulberry32(3);
  const fresh = learningWith({
    K: { exposures: 5 }, M: solidState, U: solidState, R: { exposures: 5 },
  });
  let rCount = 0;
  for (let i = 0; i < 300; i++) {
    if (pickDistractors(fresh, 'K', 2, rng).includes('R')) rCount += 1;
  }
  assert.ok(rCount < 20, `R picked ${rCount}/300 while not solid`);

  const solid = learningWith({ K: solidState, M: solidState, U: solidState, R: solidState });
  rCount = 0;
  for (let i = 0; i < 300; i++) {
    if (pickDistractors(solid, 'K', 2, rng).includes('R')) rCount += 1;
  }
  assert.ok(rCount > 150, `R picked only ${rCount}/300 while solid and favored`);
});
