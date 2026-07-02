// Adaptive dot/dash classification. A dot is 1 unit and a dash is 3, so the
// natural boundary sits at 2x the player's own dot length. Pure module.

export const KEYER = {
  THRESHOLD_START_MS: 165,
  THRESHOLD_MIN_MS: 100,
  THRESHOLD_MAX_MS: 350,
  DOT_WINDOW: 12,
  MIN_PRESS_MS: 25,
  MAX_PRESS_MS: 2000,
  LETTER_GAP_FACTOR: 3,
  LETTER_GAP_MIN_MS: 250,
  LETTER_GAP_MAX_MS: 900,
  REPLY_GRACE_MS: 150,
};

export function defaultKeyerModel() {
  return {
    thresholdMs: KEYER.THRESHOLD_START_MS,
    dotMedianMs: Math.round(KEYER.THRESHOLD_START_MS / 2),
    dotSamples: [],
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function classifyPress(durMs, model) {
  const element = durMs < model.thresholdMs ? '.' : '-';
  const confident =
    element === '.' ? durMs < 0.6 * model.thresholdMs : durMs > 1.6 * model.thresholdMs;
  return { element, confident };
}

// Learn only from presses we can trust: confident dots, or presses the
// target says should be dots (reply mode) that at least classified short.
export function updateModel(model, durMs, { expected } = {}) {
  if (durMs < KEYER.MIN_PRESS_MS || durMs > KEYER.MAX_PRESS_MS) return model;
  const { element, confident } = classifyPress(durMs, model);
  const trustAsDot =
    (element === '.' && confident) || (expected === '.' && element === '.');
  if (!trustAsDot) return model;
  const dotSamples = [...model.dotSamples, durMs].slice(-KEYER.DOT_WINDOW);
  const dotMedianMs = median(dotSamples);
  return {
    thresholdMs: clamp(2 * dotMedianMs, KEYER.THRESHOLD_MIN_MS, KEYER.THRESHOLD_MAX_MS),
    dotMedianMs,
    dotSamples,
  };
}

// Seed from the calibration moment: a few natural taps and a few holds.
export function seedCalibration(taps, holds) {
  const usable = taps.filter((t) => t >= KEYER.MIN_PRESS_MS && t <= 400);
  const dotSeed = clamp(usable.length ? median(usable) : 82, 50, 200);
  let thresholdMs = clamp(2 * dotSeed, 120, 250);
  if (holds.length) {
    const dashSeed = median(holds);
    if (dashSeed < 2.5 * dotSeed) {
      thresholdMs = clamp((dotSeed + dashSeed) / 2, 120, 250);
    }
  }
  return {
    thresholdMs,
    dotMedianMs: dotSeed,
    dotSamples: usable.slice(-KEYER.DOT_WINDOW),
  };
}

export function letterGapMs(model) {
  return clamp(
    KEYER.LETTER_GAP_FACTOR * model.dotMedianMs,
    KEYER.LETTER_GAP_MIN_MS,
    KEYER.LETTER_GAP_MAX_MS
  );
}
