// Morse timing math and timelines. Pure module: the single schedule that
// audio, lamp light, vibration, and the reply trail all derive from.
import { encode } from './morse.js';

export const DEFAULT_TIMING_CFG = {
  charWpm: 18,
  effWpm: 6,
  minEffWpm: 6,
  maxEffWpm: 18,
};

export const STORM_CHAR_WPM = 20;

// PARIS convention: 50 units per word, so one unit is 1200/wpm ms.
export function unitMs(charWpm) {
  return 1200 / charWpm;
}

// ARRL Farnsworth: characters at charWpm, stretched gaps so overall pace
// is effWpm. PARIS spends 31 units on characters and 19 on gaps.
export function farnsworthUnitMs(charWpm, effWpm) {
  const s = Math.min(effWpm, charWpm);
  return (60000 / s - 37200 / charWpm) / 19;
}

export function timingFor(cfg = DEFAULT_TIMING_CFG) {
  const u = unitMs(cfg.charWpm);
  const uF = farnsworthUnitMs(cfg.charWpm, cfg.effWpm ?? cfg.charWpm);
  return {
    unitMs: u,
    gapUnitMs: uF,
    interCharMs: 3 * uF,
    wordGapMs: 7 * uF,
  };
}

// pattern ('.-') -> { segments: [{on, start, end}], durationMs }
// Dots are 1 unit on, dashes 3 units on, 1 unit off between elements.
// intraGapMs widens only the silence (the kind slow replay keeps the
// rhythm shape intact because elements never stretch).
export function patternToTimeline(pattern, { unitMs, intraGapMs = unitMs }) {
  const segments = [];
  let t = 0;
  const symbols = String(pattern).split('');
  symbols.forEach((sym, i) => {
    const on = sym === '-' ? 3 * unitMs : unitMs;
    segments.push({ on: true, start: t, end: t + on });
    t += on;
    if (i < symbols.length - 1) {
      segments.push({ on: false, start: t, end: t + intraGapMs });
      t += intraGapMs;
    }
  });
  return { segments, durationMs: t };
}

// Multi-character text -> one timeline with letter and word gaps.
// Also reports each character's span for reveal effects.
export function textToTimeline(text, timing) {
  const tokens = encode(text);
  const segments = [];
  const chars = [];
  let t = 0;
  let pendingGap = 0;
  for (const token of tokens) {
    if (token.type === 'space') {
      pendingGap = timing.wordGapMs;
      continue;
    }
    if (chars.length > 0) {
      const gap = pendingGap || timing.interCharMs;
      segments.push({ on: false, start: t, end: t + gap });
      t += gap;
    }
    pendingGap = 0;
    const charTl = patternToTimeline(token.pattern, {
      unitMs: timing.unitMs,
      intraGapMs: timing.intraGapMs ?? timing.unitMs,
    });
    const startMs = t;
    for (const seg of charTl.segments) {
      segments.push({ on: seg.on, start: seg.start + t, end: seg.end + t });
    }
    t += charTl.durationMs;
    chars.push({ char: token.char, startMs, endMs: t });
  }
  return { segments, durationMs: t, chars };
}

// Timeline -> navigator.vibrate() pattern: [on, off, on, ...] integer ms.
export function toVibratePattern(timeline) {
  const out = [];
  for (const seg of timeline.segments) {
    out.push(Math.max(1, Math.round(seg.end - seg.start)));
  }
  while (out.length && out.length % 2 === 0) out.pop();
  return out;
}

// O(1) monotonic sampler for per-frame lamp lookups; re-seeks on time jumps.
export function makeCursor(timeline) {
  const segs = timeline.segments;
  let i = 0;
  return {
    isOn(tMs) {
      if (tMs < 0 || tMs >= timeline.durationMs || segs.length === 0) return false;
      if (i >= segs.length || tMs < segs[i].start) {
        let lo = 0;
        let hi = segs.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (segs[mid].end <= tMs) lo = mid + 1;
          else hi = mid;
        }
        i = lo;
      }
      while (i < segs.length && segs[i].end <= tMs) i += 1;
      if (i >= segs.length) return false;
      return segs[i].on && tMs >= segs[i].start;
    },
  };
}
