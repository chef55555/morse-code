// Game tuning. Element speed is sacred: dits and dahs never slow down
// (Koch principle); only the silence around them changes.
export const GAME = {
  UNIT_MS: 80,                  // dit; dah is 3 units, intra-char gap 1 unit
  SLOW_REPLAY_INTRA_MS: 140,    // widened intra-char gap on the kind replay
  PACING_BASE_MS: 2000,         // between signals; the Farnsworth lever
  PACING_STEP_MS: 100,          // shrink per streak point
  PACING_FLOOR_MS: 1100,
  STORM_PACING_FACTOR: 0.6,
  RESPONSE_WINDOW_MS: 5000,     // then auto-replay; miss counted after first replay
  WATCH_SIGNALS: 12,
  FIRST_WATCH_SIGNALS: 8,       // watches 1 to 3 keep early wins dense
  FIRST_WATCHES: 3,
  MAX_UNLOCKS_PER_DAY: 2,
  MAX_ENVELOPES_PER_DAY: 2,
  WHALE_STREAK: 20,
  INTRO_REPS: 3,                // unscored freebies when a letter is introduced
  SPOTLIGHT_EXPOSURES: 12,      // newest letter keeps extra weight this long
  STARVATION_GAP: 30,           // any letter unseen this many signals is forced
};

export const COMFORT = { calm: 1.25, steady: 1.0, brisk: 0.85 };

// Reply length by watch number; 'word' picks from the latest revealed message.
export function replyLengthFor(watchNumber) {
  if (watchNumber >= 16) return 'word';
  if (watchNumber >= 9) return 3;
  if (watchNumber >= 4) return 2;
  return 1;
}

// Accuracy expressed as lamp glow, never as a percentage.
export function lampGlow(accuracy) {
  if (accuracy >= 0.95) return 'brilliant';
  if (accuracy >= 0.85) return 'bright';
  if (accuracy >= 0.7) return 'steady';
  return 'flickering';
}

export function pacingGapMs(streak, comfortKey = 'steady', storm = false) {
  const comfort = COMFORT[comfortKey] ?? 1.0;
  let gap = Math.max(GAME.PACING_FLOOR_MS, GAME.PACING_BASE_MS - streak * GAME.PACING_STEP_MS);
  gap *= comfort;
  if (storm) gap *= GAME.STORM_PACING_FACTOR;
  return Math.round(gap);
}
