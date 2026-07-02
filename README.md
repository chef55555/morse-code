# The Lightkeeper's Letters

A gift, and a game. She keeps a lighthouse; a ship on the horizon blinks
Morse code with light, sound, and vibration. Every letter she learns to
hear unlocks more of real letters written by you, sealed in wax until her
skill breaks the seal.

Built as an installable web app (PWA): vanilla JavaScript, no build step,
no dependencies, fully offline after the first visit.

## For the gift giver (read this first)

1. Open the deployed game in Chrome, on the title screen **tap the moon
   five times** to open the hidden author screen.
2. Set her name and replace the placeholder letters with your own words
   (letters and spaces only). The screen shows when each letter will
   unlock; short words with early letters (E, S, U, A, T) open sooner.
3. Use **Copy export** to move your letters between devices (open the
   author screen on the other device and paste into Import).
4. Send her the link. She opens it once in Chrome, taps the three-dot menu,
   then **Add to Home screen**. From then on it works with no internet,
   like a normal app.

The letters live in her phone's storage. "Start over" in settings resets
progress but never deletes your letters.

## How she learns (invisible to her)

- Koch method: two letters at full character speed from night one; a new
  letter arrives only at 90 percent accuracy over the last 25 signals.
- Farnsworth pacing: the silence between signals shrinks as she improves;
  the rhythm of a letter itself never slows.
- Every round trains both skills: hearing (tap the buoy for the letter she
  heard) and sending (key the reply, tap for dot, hold for dash, judged
  against her own calibrated hand).
- Weak letters quietly reappear more often; a mercy rule unlocks anyway
  after steady effort. No jargon, no percentages, no streak debt.

## Development

```
node tools/serve.mjs          # dev server on http://localhost:8123
                              # use /?nosw&debug=1 while developing
node --test                   # 59 unit + integration tests
node tools/e2e.mjs            # headless Chrome plays the game end to end
node tools/swtest.mjs install # then stop the server and run:
node tools/swtest.mjs offline # proves the game boots with no server
node tools/make-icons.mjs     # regenerates PNG icons (zero-dep encoder)
```

Releases: bump `js/version.js` AND the `CACHE` constant in `sw.js`
(test/precache.test.mjs enforces they match, and that every runtime file
is precached).

Layout: `js/core/` is pure logic (no DOM, tested in Node), `js/browser/`
is presentation, `js/data/messages.js` holds the shipped placeholder
letters, `sw.js` is the offline cache, `tools/` are dev scripts.
