import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gateInfo, mergeMessages, missingLetters, isUnlockable,
  tilesFor, tileCount, nextTiles, nextSealed, revealedWords,
} from '../js/core/envelopes.js';
import { SHIPPED_MESSAGES } from '../js/data/messages.js';

test('gate positions match the designed unlock cadence', () => {
  const expected = {
    m01: ['S', 6], m02: ['N', 7], m03: ['A', 8], m04: ['T', 10],
    m05: ['W', 12], m06: ['I', 13], m07: ['F', 16], m08: ['O', 17],
    m09: ['V', 19], m10: ['H', 22], m11: ['B', 23], m12: ['X', 26],
  };
  for (const m of SHIPPED_MESSAGES) {
    const gate = gateInfo(m.text);
    assert.equal(gate.gateChar, expected[m.id][0], `${m.id} gate char`);
    assert.equal(gate.position, expected[m.id][1], `${m.id} gate position`);
  }
});

test('shipped messages sort into a strictly rising unlock ladder', () => {
  const merged = mergeMessages(SHIPPED_MESSAGES, null);
  assert.equal(merged.length, 12);
  for (let i = 1; i < merged.length; i++) {
    assert.ok(merged[i].gate.gateIndex >= merged[i - 1].gate.gateIndex);
  }
  assert.deepEqual(merged.map((m) => m.id), SHIPPED_MESSAGES.map((m) => m.id));
});

test('author overlay overrides, deletes, and adds', () => {
  const author = {
    overrides: { m01: 'ME N U' },
    deleted: ['m12'],
    added: [{ id: 'c01', text: 'HI SWEET K' }],
  };
  const merged = mergeMessages(SHIPPED_MESSAGES, author);
  assert.ok(!merged.find((m) => m.id === 'm12'));
  assert.equal(merged.find((m) => m.id === 'm01').text, 'ME N U');
  const custom = merged.find((m) => m.id === 'c01');
  assert.ok(custom.custom);
  // HI SWEET K gates on H (position 22)
  assert.equal(custom.gate.gateChar, 'H');
});

test('unlockability tracks the learned pool', () => {
  const merged = mergeMessages(SHIPPED_MESSAGES, null);
  const m01 = merged.find((m) => m.id === 'm01');
  assert.deepEqual(missingLetters(m01, ['K', 'M', 'U', 'R', 'E']), ['S']);
  assert.equal(isUnlockable(m01, ['K', 'M', 'U', 'R', 'E', 'S']), true);
});

test('tiles, spaces, and sequential reveals', () => {
  assert.equal(tileCount('I MISS U'), 6);
  const tiles = tilesFor('I MISS U');
  assert.equal(tiles[1].type, 'gap');
  assert.deepEqual(nextTiles('I MISS U', 0, 3), ['I', 'M', 'I']);
  assert.deepEqual(nextTiles('I MISS U', 5, 5), ['U']);
});

test('nextSealed and revealedWords', () => {
  const merged = mergeMessages(SHIPPED_MESSAGES, null);
  const save = { envelopes: { m01: { unlockedAtWatch: 5, revealed: 2, read: false } } };
  const sealed = nextSealed(merged, save, ['K', 'M', 'U', 'R', 'E', 'S']);
  assert.equal(sealed.msg.id, 'm02');
  assert.equal(sealed.missing, 1); // N
  assert.deepEqual(revealedWords(merged, save), ['US']);

  save.envelopes.m02 = { unlockedAtWatch: 7, revealed: 2, read: false };
  // m02 'U N ME' with 2 revealed: words U and N complete, ME not yet.
  assert.deepEqual(revealedWords(merged, save), ['U', 'N', 'US']);
});
