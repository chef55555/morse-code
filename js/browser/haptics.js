// Vibration is texture, not truth: fired best-effort, never corrected
// mid-pattern. Safely a no-op where unsupported (iOS Safari, desktop).
import { toVibratePattern } from '../core/timing.js';

export function createHaptics(isEnabled) {
  const supported = typeof navigator !== 'undefined' && 'vibrate' in navigator;

  return {
    supported,
    tick() {
      if (supported && isEnabled()) navigator.vibrate(8);
    },
    play(timeline) {
      if (supported && isEnabled()) navigator.vibrate(toVibratePattern(timeline));
    },
    stop() {
      if (supported) navigator.vibrate(0);
    },
  };
}
