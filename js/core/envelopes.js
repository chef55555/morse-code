// Envelope gating: each message needs its unique letters learned before the
// wax seal cracks. Author edits overlay the shipped messages. Pure module.
import { KOCH_LETTERS, lettersIn } from './morse.js';

const DIGIT_ORDER = '5923847160'.split('');

export function gateInfo(text) {
  const required = lettersIn(text);
  let gateIndex = -1;
  let gateChar = null;
  for (const ch of required) {
    let idx = KOCH_LETTERS.indexOf(ch);
    if (idx === -1) {
      const dIdx = DIGIT_ORDER.indexOf(ch);
      idx = dIdx === -1 ? Number.POSITIVE_INFINITY : KOCH_LETTERS.length + dIdx;
    }
    if (idx > gateIndex) {
      gateIndex = idx;
      gateChar = ch;
    }
  }
  return { required, gateIndex, gateChar, position: gateIndex + 1 };
}

// Merge shipped messages with the author overlay
// ({ herName, overrides, added, deleted }), sorted by gate position.
export function mergeMessages(shipped, author) {
  const deleted = new Set(author?.deleted ?? []);
  const overrides = author?.overrides ?? {};
  const items = [];
  shipped.forEach((m, i) => {
    if (deleted.has(m.id)) return;
    items.push({ id: m.id, text: overrides[m.id] ?? m.text, custom: false, order: i });
  });
  (author?.added ?? []).forEach((m, i) => {
    items.push({ id: m.id, text: m.text, custom: true, order: shipped.length + i });
  });
  const withGate = items
    .filter((m) => m.text && m.text.trim().length)
    .map((m) => ({ ...m, gate: gateInfo(m.text) }));
  withGate.sort((a, b) => a.gate.gateIndex - b.gate.gateIndex || a.order - b.order);
  return withGate;
}

export function missingLetters(msg, pool) {
  return [...msg.gate.required].filter((c) => !pool.includes(c));
}

export function isUnlockable(msg, pool) {
  return missingLetters(msg, pool).length === 0;
}

// Strip tokens for rendering: brass tiles for characters, gaps for spaces.
export function tilesFor(text) {
  return [...String(text).toUpperCase()].map((ch) =>
    /\s/.test(ch) ? { type: 'gap' } : { type: 'tile', char: ch }
  );
}

export function tileCount(text) {
  return [...String(text)].filter((ch) => !/\s/.test(ch)).length;
}

// The n-th through (n+count)-th unrevealed characters of a message.
export function nextTiles(text, revealed, count) {
  const chars = [...String(text).toUpperCase()].filter((ch) => !/\s/.test(ch));
  return chars.slice(revealed, revealed + count);
}

export function nextSealed(messages, save, pool) {
  for (const m of messages) {
    if (save.envelopes[m.id]) continue;
    return { msg: m, missing: missingLetters(m, pool).length };
  }
  return null;
}

// Fully revealed words across opened messages, newest message first.
// Reveal order is sequential over non-space characters.
export function revealedWords(messages, save) {
  const opened = messages.filter((m) => save.envelopes[m.id]);
  opened.sort(
    (a, b) => save.envelopes[b.id].unlockedAtWatch - save.envelopes[a.id].unlockedAtWatch
  );
  const words = [];
  for (const m of opened) {
    let budget = save.envelopes[m.id].revealed;
    for (const word of m.text.trim().split(/\s+/)) {
      if (budget >= word.length) {
        words.push(word);
        budget -= word.length;
      } else break;
    }
  }
  return words;
}
