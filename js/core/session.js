// One watch (a night of play): signal sequencing, assist ladder, tile flips,
// the reply target, and the dawn summary. Pure module; the scene drives
// timing and rendering, this decides what happens.
import { GAME, replyLengthFor, lampGlow } from './constants.js';
import {
  recordOutcome, pickNextSignal, buoyCountFor, pickDistractors,
  checkUnlock, introduceLetter, isSolid,
} from './learning.js';
import { isUnlockable, tileCount, nextTiles, revealedWords } from './envelopes.js';

const FORECASTS = {
  clear: 'Calm seas tomorrow. A good night for new signals.',
  fog: 'Fog rolls in tomorrow night. You will need your ears.',
  moonless: 'The wind steals every sound tomorrow night. Watch the light.',
  storm: 'Storm expected tomorrow night. Signals come in pairs.',
};

export function createWatch({
  save, messages, rng,
  tallScreen = true,
  audioAvailable = true,
  comeback = false,
}) {
  const learning = save.learning;
  const watchNumber = save.watchesPlayed + 1;
  const quiet = save.daily.watches >= 5;

  let modifier = save.nextModifier ?? 'clear';
  const introChar = save.pendingIntro ?? null;
  if (introChar) modifier = 'clear';
  if (modifier === 'fog' && !audioAvailable) modifier = 'moonless';
  const storm = modifier === 'storm';

  if (introChar) {
    introduceLetter(learning, introChar);
    save.pendingIntro = null;
  }

  // Adopt an unlocked, unfinished message if none is active.
  if (!save.activeMessageId) {
    for (const m of messages) {
      const env = save.envelopes[m.id];
      if (env && env.revealed < tileCount(m.text)) {
        save.activeMessageId = m.id;
        break;
      }
    }
  }

  const signalsTotal =
    watchNumber <= GAME.FIRST_WATCHES ? GAME.FIRST_WATCH_SIGNALS : GAME.WATCH_SIGNALS;

  let signalsUsed = 0;
  let scoredCount = 0;
  let lanterns = 0;
  let chainBest = 0;
  let current = null;
  let lastChar = null;
  let whaleShown = false;

  function solidRestrictedLearning() {
    if (modifier === 'clear') return learning;
    const solid = learning.pool.filter((c) => isSolid(learning.letters[c]));
    if (solid.length < 2) return learning;
    return { ...learning, pool: solid };
  }

  function activeMessage() {
    if (!save.activeMessageId) return null;
    const msg = messages.find((m) => m.id === save.activeMessageId);
    if (!msg) return null;
    return { msg, env: save.envelopes[msg.id] };
  }

  function doFlips(count, caughtChar) {
    const active = activeMessage();
    if (!active) {
      return { driftwood: true, tiles: [caughtChar] };
    }
    const { msg, env } = active;
    const total = tileCount(msg.text);
    const tiles = nextTiles(msg.text, env.revealed, count);
    env.revealed = Math.min(env.revealed + tiles.length, total);
    if (env.revealed >= total) {
      save.pendingReading = msg.id;
      save.activeMessageId = null;
    }
    return { driftwood: false, tiles, messageId: msg.id, revealed: env.revealed, total };
  }

  function buoysFor(target) {
    // Wordless onboarding: signal 1 and 2 are single-buoy, signal 3 has two.
    if (watchNumber === 1) {
      if (signalsUsed <= 2) return [target];
      if (signalsUsed === 3) {
        const other = learning.pool.find((c) => c !== target);
        return shuffle([target, other], rng);
      }
    }
    const count = buoyCountFor(learning.pool.length, tallScreen);
    const distractors = pickDistractors(learning, target, count - 1, rng);
    return shuffle([target, ...distractors], rng);
  }

  const api = {
    plan: {
      watchNumber,
      signalsTotal,
      modifier,
      introChar,
      quiet,
      warmup: comeback,
      isFirstWatch: watchNumber === 1,
    },

    stripState() {
      const active = activeMessage();
      if (!active) return { driftwood: true };
      return {
        driftwood: false,
        messageId: active.msg.id,
        text: active.msg.text,
        revealed: active.env.revealed,
      };
    },

    hasNext() {
      return signalsUsed < signalsTotal;
    },

    nextSignal() {
      if (!api.hasNext()) return null;
      const pickSource = solidRestrictedLearning();
      const chars = [];
      const count = storm ? 2 : 1;
      for (let i = 0; i < count && signalsUsed < signalsTotal; i++) {
        signalsUsed += 1;
        const char = pickNextSignal(pickSource, lastChar, rng, { warmup: comeback });
        lastChar = char;
        chars.push(char);
      }
      current = {
        chars,
        charIndex: 0,
        scoredFirst: chars.map(() => false),
        misses: 0,
        replays: 0,
      };
      return {
        chars,
        buoys: chars.map((c) => buoysFor(c)),
      };
    },

    target() {
      return current ? current.chars[current.charIndex] : null;
    },

    // A guess for the current character. Only the first attempt is scored.
    attempt(guess, responseMs = 0) {
      const sig = current;
      const target = sig.chars[sig.charIndex];
      const correct = guess === target;
      let flips = null;

      if (!sig.scoredFirst[sig.charIndex]) {
        sig.scoredFirst[sig.charIndex] = true;
        scoredCount += 1;
        recordOutcome(learning, target, correct, responseMs);
        if (correct) {
          lanterns += 1;
          chainBest = Math.max(chainBest, learning.streak);
          flips = doFlips(storm ? 2 : 1, target);
        }
      }

      if (correct) {
        sig.charIndex += 1;
        sig.misses = 0;
        const signalDone = sig.charIndex >= sig.chars.length;
        const whale =
          !whaleShown && learning.streak >= GAME.WHALE_STREAK ? (whaleShown = true) : false;
        return {
          correct: true, signalDone, flips,
          streak: learning.streak, lanterns, whale,
        };
      }

      sig.misses += 1;
      return {
        correct: false,
        signalDone: false,
        assist: assistFor(sig.misses),
        streak: learning.streak,
        lanterns,
      };
    },

    // Response window expired. First time: free replay. After that it is a
    // scored miss and the assist ladder starts.
    timeout() {
      const sig = current;
      if (sig.replays === 0) {
        sig.replays = 1;
        return { action: 'replay' };
      }
      const target = sig.chars[sig.charIndex];
      if (!sig.scoredFirst[sig.charIndex]) {
        sig.scoredFirst[sig.charIndex] = true;
        scoredCount += 1;
        recordOutcome(learning, target, false, 0);
      }
      sig.misses += 1;
      return { action: 'assist', assist: assistFor(sig.misses) };
    },

    // What she keys back at the end of the watch.
    replyTarget() {
      const len = replyLengthFor(watchNumber);
      if (len === 'word') {
        const words = revealedWords(messages, save).filter((w) => w.length <= 6);
        if (words.length) return words[0];
      }
      const n = len === 'word' ? 3 : len;
      let pool = [...learning.pool];
      const chars = [];
      for (let i = 0; i < n; i++) {
        if (!pool.length) pool = [...learning.pool]; // small pools may repeat
        const idx = Math.floor(rng() * pool.length);
        chars.push(pool.splice(idx, 1)[0]);
      }
      return chars.join('');
    },

    finish({ replyPassed = true } = {}) {
      save.watchesPlayed = watchNumber;
      save.daily.watches += 1;
      save.onboarded = true;

      const accuracy = scoredCount ? lanterns / scoredCount : 1;
      save.records.bestStreak = Math.max(save.records.bestStreak, chainBest);
      if (chainBest >= GAME.WHALE_STREAK && !save.records.whaleSeenAtWatch) {
        save.records.whaleSeenAtWatch = watchNumber;
      }

      // Dawn Post: the first finished watch of a day flips one bonus tile.
      let dawnPost = null;
      if (!save.daily.dawnPost) {
        save.daily.dawnPost = true;
        if (activeMessage()) dawnPost = doFlips(1, null);
      }

      let unlockChar = null;
      if (!quiet && save.daily.unlocks < GAME.MAX_UNLOCKS_PER_DAY) {
        const next = checkUnlock(learning, { includeDigits: save.settings.numbers });
        if (next) {
          unlockChar = next;
          save.pendingIntro = next;
          save.daily.unlocks += 1;
        }
      }

      // Envelopes may open the same dawn their gate letter is announced.
      const poolPlus = save.pendingIntro
        ? [...learning.pool, save.pendingIntro]
        : learning.pool;
      const envelopeUnlocks = [];
      for (const m of messages) {
        if (save.envelopes[m.id]) continue;
        if (save.daily.envelopes >= GAME.MAX_ENVELOPES_PER_DAY) break;
        if (isUnlockable(m, poolPlus)) {
          save.envelopes[m.id] = { unlockedAtWatch: watchNumber, revealed: 0, read: false };
          save.daily.envelopes += 1;
          envelopeUnlocks.push(m);
          if (!save.activeMessageId && !save.pendingReading) {
            save.activeMessageId = m.id;
          }
        }
      }

      const readingCeremony = save.pendingReading;
      if (readingCeremony) {
        save.envelopes[readingCeremony].read = true;
        save.pendingReading = null;
      }

      save.nextModifier = computeNextModifier();

      return {
        watchNumber, lanterns, scored: scoredCount, accuracy,
        glow: lampGlow(accuracy), chainBest, replyPassed,
        unlockChar, envelopeUnlocks, readingCeremony, dawnPost,
        forecast: FORECASTS[save.nextModifier],
        nextModifier: save.nextModifier,
      };
    },
  };

  function computeNextModifier() {
    const next = watchNumber + 1;
    if (save.pendingIntro) return 'clear';
    if (next < 6 || next % 3 !== 0) return 'clear';
    const solidCount = learning.pool.filter((c) => isSolid(learning.letters[c])).length;
    if (solidCount < 2) return 'clear';
    const rotation = ['fog', 'moonless', 'storm'];
    let mod = rotation[(next / 3 - 2) % 3];
    if (mod === 'storm' && learning.pool.length < 6) mod = 'fog';
    return mod;
  }

  return api;
}

// The kindness ladder: slow replay, then fewer buoys, then a glowing answer.
function assistFor(misses) {
  if (misses <= 1) return 'replay';
  if (misses === 2) return 'narrow';
  return 'glow';
}

function shuffle(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
