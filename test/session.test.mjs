import test from 'node:test';
import assert from 'node:assert/strict';
import { createWatch } from '../js/core/session.js';
import { defaultSave, touchDaily } from '../js/core/save.js';
import { mergeMessages } from '../js/core/envelopes.js';
import { SHIPPED_MESSAGES } from '../js/data/messages.js';
import { mulberry32 } from '../js/core/rng.js';
import { GAME } from '../js/core/constants.js';

const MESSAGES = mergeMessages(SHIPPED_MESSAGES, null);

function playPerfectWatch(save, rng) {
  const watch = createWatch({ save, messages: MESSAGES, rng });
  while (watch.hasNext()) {
    const signal = watch.nextSignal();
    for (let i = 0; i < signal.chars.length; i++) {
      const result = watch.attempt(watch.target(), 1200);
      assert.equal(result.correct, true);
    }
  }
  return watch.finish({ replyPassed: true });
}

test('first watch: 8 signals, guided buoys, clear night', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  const watch = createWatch({ save, messages: MESSAGES, rng: mulberry32(1) });
  assert.equal(watch.plan.signalsTotal, GAME.FIRST_WATCH_SIGNALS);
  assert.equal(watch.plan.modifier, 'clear');

  const s1 = watch.nextSignal();
  assert.equal(s1.buoys[0].length, 1); // cannot fail
  watch.attempt(watch.target(), 900);
  const s2 = watch.nextSignal();
  assert.equal(s2.buoys[0].length, 1);
  watch.attempt(watch.target(), 900);
  const s3 = watch.nextSignal();
  assert.equal(s3.buoys[0].length, 2);
});

test('miss ladder: replay, narrow, glow; only first attempt scored', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  const watch = createWatch({ save, messages: MESSAGES, rng: mulberry32(2) });
  watch.nextSignal();
  const target = watch.target();
  const wrong = target === 'K' ? 'M' : 'K';

  const miss1 = watch.attempt(wrong, 1500);
  assert.equal(miss1.correct, false);
  assert.equal(miss1.assist, 'replay');
  const miss2 = watch.attempt(wrong, 1500);
  assert.equal(miss2.assist, 'narrow');
  const miss3 = watch.attempt(wrong, 1500);
  assert.equal(miss3.assist, 'glow');
  const win = watch.attempt(target, 4000);
  assert.equal(win.correct, true);

  // Stats recorded once, as a miss.
  assert.equal(save.learning.letters[target].exposures, 1);
  assert.equal(save.learning.letters[target].misses, 1);
});

test('timeout gives one free replay, then joins the miss ladder', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  const watch = createWatch({ save, messages: MESSAGES, rng: mulberry32(3) });
  watch.nextSignal();
  assert.deepEqual(watch.timeout(), { action: 'replay' });
  const second = watch.timeout();
  assert.equal(second.action, 'assist');
  assert.equal(second.assist, 'replay');
  const target = watch.target();
  assert.equal(save.learning.letters[target].misses, 1);
});

test('a perfect first watch: dawn glows brilliant, no unlock yet', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  const dawn = playPerfectWatch(save, mulberry32(4));
  assert.equal(dawn.lanterns, GAME.FIRST_WATCH_SIGNALS);
  assert.equal(dawn.glow, 'brilliant');
  assert.equal(dawn.unlockChar, null); // exposures still too few
  assert.equal(save.watchesPlayed, 1);
});

test('long-run simulation: letters unlock, envelopes open, caps hold', () => {
  const save = defaultSave();
  const rng = mulberry32(5);
  let day = 0;
  const unlockDays = new Map();

  for (let w = 1; w <= 60; w++) {
    if (w % 3 === 1) day += 1; // three watches per simulated day
    const date = `2026-08-${String(day).padStart(2, '0')}`;
    touchDaily(save, date);
    const before = save.daily.unlocks;
    const dawn = playPerfectWatch(save, rng);
    if (dawn.unlockChar) {
      unlockDays.set(dawn.unlockChar, date);
      assert.ok(save.daily.unlocks <= GAME.MAX_UNLOCKS_PER_DAY, 'daily unlock cap');
      assert.equal(save.daily.unlocks, before + 1);
    }
    assert.ok(save.daily.envelopes <= GAME.MAX_ENVELOPES_PER_DAY, 'daily envelope cap');
  }

  // After 60 perfect watches the pool has grown well past U R E S.
  assert.ok(save.learning.pool.length >= 8, `pool ${save.learning.pool.join('')}`);
  // First envelope (US, gated on S) must be open and revealing or revealed.
  assert.ok(save.envelopes.m01, 'm01 unlocked');
  assert.ok(save.envelopes.m01.revealed >= 1, 'm01 revealing');
  // Envelope order respected: m02 cannot open before m01.
  if (save.envelopes.m02) {
    assert.ok(
      save.envelopes.m02.unlockedAtWatch >= save.envelopes.m01.unlockedAtWatch
    );
  }
});

test('storm nights send pairs and draw only solid letters', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  // Grow a solid six-letter pool by simulation.
  const rng = mulberry32(6);
  let day = 0;
  for (let w = 1; w <= 40 && save.learning.pool.length < 6; w++) {
    if (w % 3 === 1) day += 1;
    touchDaily(save, `2026-09-${String(day).padStart(2, '0')}`);
    playPerfectWatch(save, rng);
  }
  assert.ok(save.learning.pool.length >= 6);

  save.nextModifier = 'storm';
  save.pendingIntro = null;
  const watch = createWatch({ save, messages: MESSAGES, rng });
  assert.equal(watch.plan.modifier, 'storm');
  const signal = watch.nextSignal();
  assert.equal(signal.chars.length, 2);
});

test('fog falls back to moonless when audio is unavailable', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  save.nextModifier = 'fog';
  const watch = createWatch({
    save, messages: MESSAGES, rng: mulberry32(7), audioAvailable: false,
  });
  assert.equal(watch.plan.modifier, 'moonless');
});

test('reply target scales with watch number', () => {
  const save = defaultSave();
  touchDaily(save, '2026-07-02');
  const watch = createWatch({ save, messages: MESSAGES, rng: mulberry32(8) });
  assert.equal(watch.replyTarget().length, 1);

  save.watchesPlayed = 9;
  const later = createWatch({ save, messages: MESSAGES, rng: mulberry32(9) });
  assert.equal(later.replyTarget().length, 3);
});
