import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeReply } from '../js/core/replyJudge.js';
import { defaultKeyerModel } from '../js/core/keyer.js';

const press = (down, up) => ({ down, up });
const model = defaultKeyerModel();

test('tier 1 passes on correct sequence regardless of sloppy timing', () => {
  const presses = [press(0, 80), press(300, 900)]; // dot then long dash
  const r = judgeReply(presses, '.-', { tier: 1, model });
  assert.equal(r.pass, true);
  assert.equal(r.keyed, '.-');
});

test('press count mismatch gives clear advice', () => {
  assert.equal(
    judgeReply([press(0, 80)], '.-', { tier: 1, model }).advice,
    'missingPress'
  );
  assert.equal(
    judgeReply([press(0, 80), press(200, 280), press(400, 480)], '.-', { tier: 1, model }).advice,
    'extraPress'
  );
});

test('tier 1 diagnoses a dash keyed too short', () => {
  const r = judgeReply([press(0, 100)], '-', { tier: 1, model });
  assert.equal(r.pass, false);
  assert.equal(r.advice, 'dashesTooShort');
});

test('tier 3 passes a beautiful A at any speed', () => {
  const fast = judgeReply([press(0, 100), press(200, 500)], '.-', { tier: 3, model });
  assert.equal(fast.pass, true);
  assert.ok(fast.rhythmScore > 0.95);

  // Same shape 2.5x slower: ratio scoring is speed-blind by design.
  const slow = judgeReply([press(0, 250), press(500, 1250)], '.-', { tier: 3, model });
  assert.equal(slow.pass, true);
});

test('tier 3 fails rushed dashes with the right advice', () => {
  const r = judgeReply([press(0, 100), press(200, 410)], '.-', { tier: 3, model });
  assert.equal(r.pass, false);
  assert.equal(r.advice, 'dashesTooShort');
});

test('tier 2 flags wildly uneven gaps', () => {
  const presses = [press(0, 100), press(140, 240), press(500, 600)];
  const r = judgeReply(presses, '...', { tier: 2, model });
  assert.equal(r.pass, false);
  assert.equal(r.advice, 'gapsUneven');
});

test('mush fails higher tiers but tier 1 forgives it', () => {
  const mush = [press(0, 150), press(300, 490)];
  assert.equal(judgeReply(mush, '.-', { tier: 1, model }).pass, true);
  assert.equal(judgeReply(mush, '.-', { tier: 2, model }).pass, false);
});
