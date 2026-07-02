// One game clock in ms. Audio clock is truth while audible; otherwise
// performance.now(). Playback code captures the backend at schedule time
// and never switches mid-pattern.
export function createClock(audio) {
  return {
    now() {
      return audio.isAudible() ? audio.currentTimeMs() : performance.now();
    },
    audioBased() {
      return audio.isAudible();
    },
  };
}
