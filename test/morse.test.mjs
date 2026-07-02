import test from 'node:test';
import assert from 'node:assert/strict';
import { MORSE, KOCH_LETTERS, KOCH_ORDER, patternFor, encode, lettersIn, unsupportedIn } from '../js/core/morse.js';

test('table covers all letters and digits with valid patterns', () => {
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    assert.match(MORSE[ch], /^[.-]+$/, `letter ${ch}`);
  }
  for (let d = 0; d <= 9; d++) {
    assert.match(MORSE[String(d)], /^[.-]{5}$/, `digit ${d}`);
  }
});

test('koch order covers the full alphabet exactly once', () => {
  assert.equal(KOCH_LETTERS.length, 26);
  assert.equal(new Set(KOCH_LETTERS).size, 26);
  assert.equal(KOCH_ORDER.length, 36);
  assert.equal(KOCH_LETTERS[0], 'K');
  assert.equal(KOCH_LETTERS[1], 'M');
});

test('patternFor is case-insensitive and null for unknown', () => {
  assert.equal(patternFor('k'), '-.-');
  assert.equal(patternFor('K'), '-.-');
  assert.equal(patternFor('#'), null);
});

test('encode produces char and space tokens', () => {
  const tokens = encode('hi you');
  assert.deepEqual(tokens.map((t) => t.type), ['char', 'char', 'space', 'char', 'char', 'char']);
  assert.equal(tokens[0].char, 'H');
  assert.equal(tokens[0].pattern, '....');
});

test('encode collapses whitespace, skips unknowns, trims edge spaces', () => {
  const tokens = encode('  A  # B ');
  assert.deepEqual(tokens.map((t) => t.type), ['char', 'space', 'char']);
  assert.equal(tokens[2].char, 'B');
});

test('lettersIn returns unique teachable characters', () => {
  assert.deepEqual([...lettersIn('I LOVE YOU')].sort(), ['E', 'I', 'L', 'O', 'U', 'V', 'Y']);
});

test('unsupportedIn flags what Morse cannot say', () => {
  assert.deepEqual([...unsupportedIn('HI & BYE')], ['&']);
  assert.equal(unsupportedIn("SEE U @ 9, OK?").size, 0);
});
