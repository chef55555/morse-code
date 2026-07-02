// Web Audio engine: persistent oscillators keyed by gain ramps, whole
// patterns scheduled ahead on the audio clock, synthesized SFX, unlock dance.
import { patternToTimeline } from '../core/timing.js';

const ATTACK_S = 0.005;
const RELEASE_S = 0.005;
const LOOKAHEAD_S = 0.08;
const SIDETONE_PEAK = 0.25;
const SFX_PEAK = 0.2;

export function createAudio(initial = {}) {
  let ctx = null;
  let master = null;
  let sidetoneBus = null;
  let sfxBus = null;
  let gSched = null;
  let gKey = null;
  let oscSched = null;
  let oscKey = null;

  let started = false;
  let muted = false;
  let volume = initial.volume ?? 0.8;
  let toneHz = initial.toneHz ?? 600;
  const stateListeners = new Set();

  function applyVolume() {
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : volume * volume, ctx.currentTime, 0.02);
    }
  }

  function ensureContext() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume * volume;
    master.connect(ctx.destination);

    sidetoneBus = ctx.createGain();
    sidetoneBus.gain.value = 1;
    sidetoneBus.connect(master);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(master);

    gSched = ctx.createGain();
    gSched.gain.value = 0;
    gSched.connect(sidetoneBus);
    oscSched = ctx.createOscillator();
    oscSched.type = 'sine';
    oscSched.frequency.value = toneHz;
    oscSched.connect(gSched);
    oscSched.start();

    gKey = ctx.createGain();
    gKey.gain.value = 0;
    gKey.connect(sidetoneBus);
    oscKey = ctx.createOscillator();
    oscKey.type = 'sine';
    oscKey.frequency.value = toneHz;
    oscKey.connect(gKey);
    oscKey.start();

    ctx.onstatechange = () => {
      for (const cb of stateListeners) cb(ctx.state);
    };
  }

  // resume() can stay pending forever under autoplay policy; never let the
  // unlock block gameplay. Sound is a gift, not a dependency.
  const raceResume = () =>
    Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 600))]).catch(() => {});

  async function unlock() {
    ensureContext();
    if (!ctx) return false;
    await raceResume();
    const running = ctx.state === 'running';
    if (running && !started) {
      started = true;
      playIgnition();
    }
    return running;
  }

  async function ensureResumed() {
    if (!ctx) return false;
    if (ctx.state !== 'running') await raceResume();
    return ctx.state === 'running';
  }

  function scheduleOn(gain, tOn, tOff, peak) {
    const g = gain.gain;
    g.setValueAtTime(0, tOn);
    g.linearRampToValueAtTime(peak, tOn + ATTACK_S);
    g.setValueAtTime(peak, Math.max(tOn + ATTACK_S, tOff - RELEASE_S));
    g.linearRampToValueAtTime(0, tOff);
  }

  // Schedule any timeline's on-segments ahead of time on the audio clock;
  // rhythm survives main-thread jank.
  function playTimeline(timeline, { startTime, gain = 1 } = {}) {
    if (!ctx || ctx.state !== 'running') return null;
    const t0 = startTime ?? ctx.currentTime + LOOKAHEAD_S;
    for (const seg of timeline.segments) {
      if (seg.on) {
        scheduleOn(gSched, t0 + seg.start / 1000, t0 + seg.end / 1000, SIDETONE_PEAK * gain);
      }
    }
    return {
      startTime: t0,
      endTime: t0 + timeline.durationMs / 1000,
      timeline,
      cancel() {
        if (!ctx) return;
        gSched.gain.cancelScheduledValues(ctx.currentTime);
        gSched.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
      },
    };
  }

  function playPattern(pattern, { unitMs, startTime, gain = 1 } = {}) {
    return playTimeline(patternToTimeline(pattern, { unitMs }), { startTime, gain });
  }

  function keyDown() {
    if (!ctx || ctx.state !== 'running') return;
    const g = gKey.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(g.value, ctx.currentTime);
    g.linearRampToValueAtTime(SIDETONE_PEAK, ctx.currentTime + ATTACK_S);
  }

  function keyUp() {
    if (!ctx || ctx.state !== 'running') return;
    const g = gKey.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(g.value, ctx.currentTime);
    g.linearRampToValueAtTime(0, ctx.currentTime + RELEASE_S);
  }

  function blip(freq, tStart, { peak = SFX_PEAK, decay = 0.25, type = 'sine' } = {}) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, tStart);
    g.gain.linearRampToValueAtTime(peak, tStart + 0.004);
    g.gain.setTargetAtTime(0, tStart + 0.004, decay);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(tStart);
    osc.stop(tStart + decay * 5 + 0.1);
  }

  // Melancholy two-tone beat through a lowpass: the miss foghorn.
  function playMiss(t) {
    if (!ctx || ctx.state !== 'running') return;
    const t0 = t ?? ctx.currentTime + LOOKAHEAD_S;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    lp.connect(sfxBus);
    for (const f of [90, 92.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(SFX_PEAK * 0.75, t0 + 0.08);
      g.gain.setValueAtTime(SFX_PEAK * 0.75, t0 + 0.35);
      g.gain.linearRampToValueAtTime(0, t0 + 0.6);
      osc.connect(g);
      g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + 0.7);
    }
  }

  // Bell with inharmonic partials: the success sound.
  function playSuccess(t) {
    if (!ctx || ctx.state !== 'running') return;
    const t0 = t ?? ctx.currentTime + LOOKAHEAD_S;
    const partials = [
      [880, 1],
      [1794, 0.4],
      [2610, 0.2],
    ];
    for (const [freq, rel] of partials) {
      blip(freq, t0, { peak: SFX_PEAK * rel, decay: 0.25 });
    }
  }

  // Pentatonic arpeggio in C, grows with the streak, harmonizes with the bell.
  const PENTA = [523.25, 659.25, 784.0, 880.0, 1046.5];

  function playStreak(n, t) {
    if (!ctx || ctx.state !== 'running') return;
    const t0 = t ?? ctx.currentTime + LOOKAHEAD_S;
    const count = Math.max(1, Math.min(n, PENTA.length));
    for (let i = 0; i < count; i++) {
      blip(PENTA[i], t0 + i * 0.07, { peak: SFX_PEAK * 0.6, decay: 0.3 });
    }
  }

  // Deep, slow call from beyond the buoys (the 20-chain whale).
  function playWhale(t) {
    if (!ctx || ctx.state !== 'running') return;
    const t0 = t ?? ctx.currentTime + LOOKAHEAD_S;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, t0);
    osc.frequency.exponentialRampToValueAtTime(55, t0 + 1.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(SFX_PEAK * 0.9, t0 + 0.5);
    g.gain.linearRampToValueAtTime(0, t0 + 2.0);
    osc.connect(lp);
    lp.connect(g);
    g.connect(sfxBus);
    osc.start(t0);
    osc.stop(t0 + 2.1);
  }

  // Distant thunder: filtered noise, rolled in slowly. Storm nights only.
  let noiseBuffer = null;
  function playThunder(t) {
    if (!ctx || ctx.state !== 'running') return;
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const t0 = t ?? ctx.currentTime + LOOKAHEAD_S;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, t0);
    lp.frequency.exponentialRampToValueAtTime(60, t0 + 1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(SFX_PEAK * 0.7, t0 + 0.25);
    g.gain.setTargetAtTime(0, t0 + 0.4, 0.5);
    src.connect(lp);
    lp.connect(g);
    g.connect(sfxBus);
    src.start(t0);
    src.stop(t0 + 2);
  }

  // Soft rising swell used when the lamp first lights.
  function playIgnition() {
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.02;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, t0);
    osc.frequency.exponentialRampToValueAtTime(600, t0 + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(SFX_PEAK * 0.8, t0 + 0.1);
    g.gain.linearRampToValueAtTime(0, t0 + 0.4);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t0);
    osc.stop(t0 + 0.5);
  }

  return {
    unlock,
    ensureResumed,
    playTimeline,
    playPattern,
    keyDown,
    keyUp,
    playMiss,
    playSuccess,
    playStreak,
    playIgnition,
    playWhale,
    playThunder,
    onState(cb) {
      stateListeners.add(cb);
      return () => stateListeners.delete(cb);
    },
    state() {
      return ctx ? ctx.state : 'unavailable';
    },
    isAudible() {
      return !!ctx && ctx.state === 'running' && !muted && volume > 0;
    },
    now() {
      return ctx ? ctx.currentTime : performance.now() / 1000;
    },
    currentTimeMs() {
      return ctx ? ctx.currentTime * 1000 : performance.now();
    },
    lookaheadS: LOOKAHEAD_S,
    getOutputLatencyMs() {
      if (!ctx) return 0;
      return (ctx.outputLatency ?? ctx.baseLatency ?? 0) * 1000;
    },
    setVolume(v) {
      volume = Math.max(0, Math.min(1, v));
      applyVolume();
    },
    getVolume() {
      return volume;
    },
    setMuted(m) {
      muted = !!m;
      applyVolume();
    },
    isMuted() {
      return muted;
    },
    setToneHz(hz) {
      toneHz = hz;
      if (ctx) {
        oscSched.frequency.setTargetAtTime(hz, ctx.currentTime, 0.02);
        oscKey.frequency.setTargetAtTime(hz, ctx.currentTime, 0.02);
      }
    },
  };
}
