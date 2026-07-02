import test from 'node:test';
import assert from 'node:assert/strict';
import {
  unitMs, farnsworthUnitMs, timingFor, patternToTimeline, textToTimeline,
  toVibratePattern, makeCursor,
} from '../js/core/timing.js';

const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

test('unit math follows the PARIS convention', () => {
  close(unitMs(15), 80);
  close(unitMs(18), 66.6667);
  close(unitMs(20), 60);
});

test('farnsworth degenerates to standard timing at equal speeds', () => {
  close(farnsworthUnitMs(18, 18), unitMs(18));
});

test('farnsworth stretches gaps at low effective speed', () => {
  close(farnsworthUnitMs(18, 6), 417.5438, 0.01);
  const t = timingFor({ charWpm: 18, effWpm: 6 });
  close(t.interCharMs, 3 * 417.5438, 0.05);
  close(t.wordGapMs, 7 * 417.5438, 0.1);
});

test('pattern timeline for A at 60ms unit', () => {
  const tl = patternToTimeline('.-', { unitMs: 60 });
  assert.deepEqual(tl.segments, [
    { on: true, start: 0, end: 60 },
    { on: false, start: 60, end: 120 },
    { on: true, start: 120, end: 300 },
  ]);
  assert.equal(tl.durationMs, 300);
});

test('vibrate pattern mirrors the timeline as integers', () => {
  const tl = patternToTimeline('.-', { unitMs: 60 });
  assert.deepEqual(toVibratePattern(tl), [60, 60, 180]);
  const k = patternToTimeline('-.-', { unitMs: 80 });
  assert.deepEqual(toVibratePattern(k), [240, 80, 80, 80, 240]);
});

test('text timeline separates letters and words correctly', () => {
  const timing = { unitMs: 60, interCharMs: 180, wordGapMs: 420 };
  const mm = textToTimeline('MM', timing);
  // M = dah dah = 3+1+3 units = 420ms; M M with 180ms letter gap
  assert.equal(mm.durationMs, 420 + 180 + 420);
  assert.equal(mm.chars.length, 2);
  assert.equal(mm.chars[1].startMs, 600);

  const spaced = textToTimeline('M M', timing);
  assert.equal(spaced.durationMs, 420 + 420 + 420);
});

test('cursor samples on/off correctly and survives time jumps', () => {
  const tl = patternToTimeline('.-', { unitMs: 60 });
  const cursor = makeCursor(tl);
  assert.equal(cursor.isOn(-5), false);
  assert.equal(cursor.isOn(30), true);
  assert.equal(cursor.isOn(90), false);
  assert.equal(cursor.isOn(150), true);
  assert.equal(cursor.isOn(299), true);
  assert.equal(cursor.isOn(300), false);
  // backward jump re-seeks
  assert.equal(cursor.isOn(30), true);
  // far-forward and back again
  assert.equal(cursor.isOn(1000), false);
  assert.equal(cursor.isOn(130), true);
});
