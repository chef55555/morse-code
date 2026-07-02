import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultKeyerModel, classifyPress, updateModel, seedCalibration, letterGapMs,
} from '../js/core/keyer.js';

test('classification boundary sits at the threshold', () => {
  const model = defaultKeyerModel();
  assert.equal(classifyPress(80, model).element, '.');
  assert.equal(classifyPress(400, model).element, '-');
  assert.equal(classifyPress(165, model).element, '-'); // boundary is <
  assert.equal(classifyPress(80, model).confident, true);
  assert.equal(classifyPress(140, model).confident, false);
});

test('confident fast dots pull the threshold down', () => {
  let model = defaultKeyerModel();
  for (let i = 0; i < 12; i++) model = updateModel(model, 60);
  assert.equal(model.dotMedianMs, 60);
  assert.equal(model.thresholdMs, 120);
});

test('slow tapper converges via reply-mode expected dots', () => {
  // Calibration seeded a wide threshold; her 170ms dots then adapt it upward.
  let model = { thresholdMs: 250, dotMedianMs: 125, dotSamples: [] };
  for (let i = 0; i < 8; i++) model = updateModel(model, 170, { expected: '.' });
  assert.equal(model.dotMedianMs, 170);
  assert.equal(model.thresholdMs, 340);
});

test('outliers and out-of-range presses never poison the model', () => {
  let model = { thresholdMs: 250, dotMedianMs: 150, dotSamples: [150, 150, 150] };
  const before = model.thresholdMs;
  model = updateModel(model, 300, { expected: '.' }); // classified dash: distrusted
  model = updateModel(model, 10); // below MIN_PRESS
  model = updateModel(model, 3000); // above MAX_PRESS
  assert.equal(model.thresholdMs, before);
});

test('calibration seeds from natural taps and holds', () => {
  const m1 = seedCalibration([90, 100, 110], [500, 600]);
  assert.equal(m1.dotMedianMs, 100);
  assert.equal(m1.thresholdMs, 200);

  // Holds barely longer than taps: split the difference.
  const m2 = seedCalibration([100, 100, 100], [200, 210]);
  assert.equal(m2.thresholdMs, Math.max(120, Math.min(250, (100 + 205) / 2)));
});

test('letter gap scales with her dot but stays within bounds', () => {
  assert.equal(letterGapMs({ dotMedianMs: 60 }), 250);
  assert.equal(letterGapMs({ dotMedianMs: 100 }), 300);
  assert.equal(letterGapMs({ dotMedianMs: 400 }), 900);
});
