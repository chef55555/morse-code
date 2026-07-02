# Manual test checklist (on a real phone)

Automated coverage: `node --test` (logic), `tools/e2e.mjs` (full gameplay),
`tools/swtest.mjs` (offline boot). The following need human senses.

## Sound and feel
- [ ] Title seal tap plays the wax crack/ignition swell and lights the lamp.
- [ ] Ship lamp blinks exactly in rhythm with the tone (no drift over K, O, H).
- [ ] With Bluetooth headphones, light still matches what you hear.
- [ ] Vibration mirrors the rhythm (dash noticeably longer than dot).
- [ ] Sidetone while pressing the telegraph key is immediate, no clicks.
- [ ] Muted (volume 0): game fully playable by light and vibration; fog
      nights are replaced by moonless nights.

## Play feel
- [ ] First 30 seconds: seal, letter, first K signal, single buoy, win,
      lantern lights, tile flips. No instructions needed.
- [ ] Miss a signal: gentle foghorn, slower brighter replay, no punishment.
- [ ] Miss twice: buoys narrow to two. Three times: the answer glows.
- [ ] Calibration: taps and holds feel natural; afterwards your dots and
      dashes classify correctly on the sparks row.
- [ ] Reply success: beam sweeps, ship blinks a heart.
- [ ] 20-chain: whale breaches with a deep call.

## PWA
- [ ] Chrome menu shows "Add to Home screen" / install prompt.
- [ ] Installed icon looks right (lighthouse, correct name).
- [ ] Airplane mode: app opens and plays from the home screen icon.
- [ ] After a redeploy: "A new tide has come in" toast appears; tapping it
      reloads into the new version; ignoring it never interrupts play.

## Screens
- [ ] Journal: learned letters play their sound and show light-spark
      notation; locked letters are dim waves.
- [ ] Drawer: sealed envelopes show progress rings; opened letters reread
      and replay as light from the ship.
- [ ] Author screen: moon x5 opens it; name and letters persist; export
      then import on a second device round-trips.
- [ ] Settings: every toggle applies immediately; reset preserves author
      letters; plaque reads "Built for you, one dot at a time."

## Accessibility
- [ ] Reduced motion (system or toggle): no bobbing buoys, no whale, no
      beam sweep; lamp blink (the game itself) still works.
- [ ] High contrast: buoy letters clearly readable.
- [ ] Small phone (~360 px wide): strip scrolls, max 4 buoys, key reachable.
