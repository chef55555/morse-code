// One transmission = one timeline driving tone, lamp light, and vibration.
// The audio clock is truth when audible; performance.now() otherwise.
import { patternToTimeline, textToTimeline, makeCursor } from '../core/timing.js';
import { patternFor } from '../core/morse.js';
import { GAME } from '../core/constants.js';

export function createTransmitter({ audio, haptics }) {
  function buildTimeline(text, { slow = false, interCharMs = null } = {}) {
    const intraGapMs = slow ? GAME.SLOW_REPLAY_INTRA_MS : GAME.UNIT_MS;
    const chars = [...String(text)].filter((c) => !/\s/.test(c));
    if (chars.length === 1) {
      return patternToTimeline(patternFor(chars[0]), {
        unitMs: GAME.UNIT_MS,
        intraGapMs,
      });
    }
    return textToTimeline(text, {
      unitMs: GAME.UNIT_MS,
      intraGapMs,
      interCharMs: interCharMs ?? 4 * GAME.UNIT_MS * (slow ? 2 : 1.5),
      wordGapMs: 9 * GAME.UNIT_MS,
    });
  }

  // Options: audioOn/lightOn mirror the night modifiers, slow is the kind
  // replay, vibrate can be forced off (already-heard repeats).
  function transmit(text, { audioOn = true, lightOn = true, slow = false, vibrate = true, interCharMs = null } = {}) {
    const timeline = buildTimeline(text, { slow, interCharMs });
    const audible = audioOn && audio.isAudible();
    let startMs;
    let nowFn;
    let offsetMs = 0;
    let playback = null;

    if (audible) {
      playback = audio.playTimeline(timeline);
      startMs = playback.startTime * 1000;
      nowFn = () => audio.currentTimeMs();
      offsetMs = audio.getOutputLatencyMs();
    } else {
      startMs = performance.now() + 160;
      nowFn = () => performance.now();
    }

    if (vibrate) {
      const delay = Math.max(0, startMs + offsetMs - nowFn());
      setTimeout(() => haptics.play(timeline), delay);
    }

    const cursor = makeCursor(timeline);
    return {
      timeline,
      startMs,
      nowFn,
      offsetMs,
      lightOn,
      isOn() {
        if (!lightOn) return false;
        return cursor.isOn(nowFn() - startMs - offsetMs);
      },
      progressMs() {
        return nowFn() - startMs - offsetMs;
      },
      isDone() {
        return nowFn() - startMs - offsetMs >= timeline.durationMs;
      },
      remainingMs() {
        return Math.max(0, timeline.durationMs - (nowFn() - startMs - offsetMs));
      },
      cancel() {
        playback?.cancel();
        haptics.stop();
      },
    };
  }

  return { transmit, buildTimeline };
}
