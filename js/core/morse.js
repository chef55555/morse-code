// International Morse code table and Koch teaching order. Pure module.

export const MORSE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.',
  H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.',
  O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-',
  V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-',
  5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.',
  '/': '-..-.', '@': '.--.-.', '-': '-....-',
};

// Koch sequence, letters first (prosigns and rare punctuation dropped),
// then digits in their traditional Koch positions.
export const KOCH_LETTERS = 'KMURESNAPTLWIJZFOYVGQHBCDX'.split('');
export const KOCH_DIGITS = '5923847160'.split('');
export const KOCH_ORDER = [...KOCH_LETTERS, ...KOCH_DIGITS];

export function patternFor(char) {
  return MORSE[String(char).toUpperCase()] ?? null;
}

// text -> tokens: {type:'char', char, pattern} and {type:'space'}.
// Unknown characters are skipped; runs of whitespace collapse to one space.
export function encode(text) {
  const tokens = [];
  for (const raw of String(text).toUpperCase()) {
    if (/\s/.test(raw)) {
      if (tokens.length && tokens[tokens.length - 1].type !== 'space') {
        tokens.push({ type: 'space' });
      }
      continue;
    }
    const pattern = MORSE[raw];
    if (pattern) tokens.push({ type: 'char', char: raw, pattern });
  }
  while (tokens.length && tokens[tokens.length - 1].type === 'space') tokens.pop();
  return tokens;
}

// Unique teachable characters a text needs (letters and digits only).
export function lettersIn(text) {
  const set = new Set();
  for (const ch of String(text).toUpperCase()) {
    if (/[A-Z0-9]/.test(ch)) set.add(ch);
  }
  return set;
}

// Characters in a text that Morse cannot express (for author validation).
export function unsupportedIn(text) {
  const set = new Set();
  for (const ch of String(text).toUpperCase()) {
    if (/\s/.test(ch)) continue;
    if (!MORSE[ch]) set.add(ch);
  }
  return set;
}
