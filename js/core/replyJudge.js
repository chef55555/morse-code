// Judge a keyed reply against a known target pattern. Shape over speed:
// she may key slowly, but dashes should be about 3x her dots. Pure module.
import { classifyPress } from './keyer.js';

// Tolerance tiers: 1 = classification only, 2 adds gap sanity, 3 full rhythm.
const TIERS = {
  2: { dot: [0.5, 1.7], dash: [2.2, 4.5], gap: [0.4, 2.5], rhythm: 0.6 },
  3: { dot: [0.6, 1.5], dash: [2.4, 3.8], gap: [0.5, 2.0], rhythm: 0.75 },
};

export function judgeReply(presses, target, { tier = 1, model } = {}) {
  const durations = presses.map((p) => p.up - p.down);
  const symbols = String(target).split('');

  if (durations.length !== symbols.length) {
    return {
      pass: false,
      keyed: null,
      advice: durations.length > symbols.length ? 'extraPress' : 'missingPress',
    };
  }

  const keyed = model
    ? durations.map((d) => classifyPress(d, model).element).join('')
    : null;

  if (tier <= 1) {
    if (!model) throw new Error('tier 1 judging needs a keyer model');
    const pass = keyed === target;
    return { pass, keyed, advice: pass ? null : mismatchAdvice(keyed, target) };
  }

  const bands = TIERS[Math.min(tier, 3)];
  const expectedUnits = symbols.map((s) => (s === '-' ? 3 : 1));

  // Least-squares fit of her personal unit length against the target shape.
  let num = 0;
  let den = 0;
  durations.forEach((d, i) => {
    num += d * expectedUnits[i];
    den += expectedUnits[i] * expectedUnits[i];
  });
  const uHatMs = num / den;

  const perElement = durations.map((d, i) => {
    const measuredUnits = d / uHatMs;
    const band = symbols[i] === '-' ? bands.dash : bands.dot;
    return {
      expected: symbols[i],
      measuredUnits,
      ok: measuredUnits >= band[0] && measuredUnits <= band[1],
    };
  });

  const gaps = [];
  for (let i = 0; i < presses.length - 1; i++) {
    const measuredUnits = (presses[i + 1].down - presses[i].up) / uHatMs;
    gaps.push({
      measuredUnits,
      ok: measuredUnits >= bands.gap[0] && measuredUnits <= bands.gap[1],
    });
  }

  let sumSq = 0;
  durations.forEach((d, i) => {
    const ratio = Math.max(d / uHatMs / expectedUnits[i], 1e-6);
    const err = Math.log2(ratio);
    sumSq += err * err;
  });
  const rms = Math.sqrt(sumSq / durations.length);
  const rhythmScore = 1 - Math.max(0, Math.min(1, rms));

  const elementsOk = perElement.every((e) => e.ok);
  const gapsOk = gaps.every((g) => g.ok);
  const rhythmOk = rhythmScore >= bands.rhythm;
  const pass = elementsOk && gapsOk && rhythmOk;

  return {
    pass,
    keyed,
    uHatMs,
    rhythmScore,
    perElement,
    gaps,
    advice: pass ? null : dominantAdvice(perElement, gaps, rhythmOk),
  };
}

function mismatchAdvice(keyed, target) {
  let shortDash = 0;
  let longDot = 0;
  for (let i = 0; i < target.length; i++) {
    if (target[i] === '-' && keyed[i] === '.') shortDash += 1;
    if (target[i] === '.' && keyed[i] === '-') longDot += 1;
  }
  if (shortDash > longDot) return 'dashesTooShort';
  if (longDot > shortDash) return 'dotsTooLong';
  return 'gapsUneven';
}

function dominantAdvice(perElement, gaps, rhythmOk) {
  let shortDash = 0;
  let longDot = 0;
  for (const e of perElement) {
    if (e.ok) continue;
    if (e.expected === '-' && e.measuredUnits < 2.2) shortDash += 1;
    else if (e.expected === '.' && e.measuredUnits > 1.7) longDot += 1;
  }
  if (shortDash > 0 && shortDash >= longDot) return 'dashesTooShort';
  if (longDot > 0) return 'dotsTooLong';

  // Rhythm failures: the least-squares fit hides a squashed dash-to-dot
  // ratio inside the rhythm score, so check the ratio directly.
  const dots = perElement.filter((e) => e.expected === '.');
  const dashes = perElement.filter((e) => e.expected === '-');
  if (!rhythmOk && dots.length && dashes.length) {
    const mean = (xs) => xs.reduce((a, e) => a + e.measuredUnits, 0) / xs.length;
    const ratio = mean(dashes) / mean(dots);
    if (ratio < 2.5) return 'dashesTooShort';
    if (ratio > 3.6) return 'dotsTooLong';
  }
  return 'gapsUneven';
}

// One gentle coach line per advice code; the scene renders these.
export const ADVICE_LINES = {
  dashesTooShort: 'Hold the long ones a little longer, keeper.',
  dotsTooLong: 'Let the short ones go quickly, like a spark.',
  gapsUneven: 'Give each spark its own breath.',
  extraPress: 'One press too many. Listen once more.',
  missingPress: 'The signal had one more spark. Listen again.',
};
