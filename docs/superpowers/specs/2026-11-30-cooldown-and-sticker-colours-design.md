# Cooldown setting and sticker colours — design

## Goal

1. A car that stays in the gate longer than 2 s gets a false, very fast lap.
   The time after a crossing in which no new crossing counts (the cooldown)
   becomes a visible setting with a default of 5 s.
2. Crossings are missed, and a third or fourth car is often refused as "too
   close". The colour matching changes from hue windows to learned sticker
   colours, so that the round stickers in use (pink, blue, yellow, purple,
   orange, green, red) can all be told apart.

## Scope

- Each car has one sticker colour (one or more stickers of that colour).
- Black is not a sticker colour.
- The limit stays at 4 cars.
- The lap rules, the tracker in `src/laps.js` and the race logic do not
  change.

## 1. Cooldown

- `DEFAULT_SETTINGS` in `src/storage.js` gains `cooldown: 5` and loses
  `minLapTime`. A saved `minLapTime` is ignored, so a stored 2 s does not
  override the new default.
- `newSession()` in `src/main.js` passes `settings.cooldown` to
  `createSession` as `minLapTime`. `src/race.js` and `src/laps.js` keep the
  name `minLapTime`.
- The cooldown counts from the counted crossing, as today.
- Session step (step 4): a row below the Practice and Race cards, above
  **Next**, for both modes:
  - Label "Cooldown after a crossing".
  - A stepper like the lap stepper: **−**, a number field, **+**, and the
    unit "s". Range 1 to 30 s, step 0.5 s.
  - One line of help text: "A car that stays in the gate does not count
    again for this time."
- The "Minimum lap" slider leaves the Settings panel. The panel is then
  empty, so it and its **Settings** link are removed.
- The Ready screen summary does not show the cooldown.

## 2. Sticker colours

### Colour distance

New in `src/color.js`:

- `rgbToLab(r, g, b)`: sRGB to CIELAB (D65), returned as `[L, a, b]`.
- `labDistance(p, q)`: `sqrt((0.3·ΔL)² + Δa² + Δb²)`. Lightness has a low
  weight, so a shadow changes the distance little.
- `STICKER_PALETTE`: the seven sticker colours as names and sRGB values:
  pink `#EEC8C8`, blue `#4558A5`, yellow `#EDDC50`, purple `#AE78AC`,
  orange `#D58433`, green `#52A052`, red `#D0353C`.

The hue functions that nothing uses any more are removed.

### A car

A car is `{ name, lab, radius, color, threshold }`:

- `lab`: the sticker colour the camera saw, `[L, a, b]`.
- `radius`: the largest `labDistance` from `lab` at which a pixel matches.
- `color`: `"#rrggbb"` for the display, as today.
- `threshold`: the fraction of zone pixels above which the car is present.

`hue` and `noiseFloor` go.

### Matching a frame (`src/detector.js`)

`matchLevels(data, baselineLab, cars)` returns one fraction per car. A pixel
counts for car *k* when all of these are true:

1. It differs from the empty track: its distance to the same pixel of the
   baseline is more than `CHANGE_MIN` (12).
2. Car *k* has the nearest `lab` of all cars.
3. Its distance to that `lab` is at most the car's `radius`.
4. It is nearer to that `lab` than to its own baseline pixel.

`baselineLab` is the baseline converted once to Lab (a `Float32Array`),
made when the baseline is captured or loaded. `presence` does not change.

### Adding a car (`src/calibrate.js`)

`calibrateCar({ baseline, frame, existingCars, lab = null })`:

1. Take the changed pixels (rule 1 above).
2. Without `lab` (the automatic way): give each changed pixel to the nearest
   palette colour within `PALETTE_RADIUS` (35). A pixel that is nearer to a
   neutral colour (white, a grey or black) than to its palette colour is
   car body, tyre or shadow and is left out. The palette colour with the
   most pixels wins. Its pixels must be at least `MIN_NOTE_FRACTION` (0.02)
   of the zone, or the result is `no-note`. The reference is the mean Lab of
   the winning pixels.
3. With `lab` (the user tapped the sticker): that value is the reference.
   `labAround` replaces `hueAround` and returns the mean Lab of the pixels
   around the tap.
4. `radius` = `min(MAX_RADIUS, FLOOR_FACTOR × distance(reference, floor))`
   with `MAX_RADIUS` 30, `FLOOR_FACTOR` 0.6 and floor = the mean Lab of the
   baseline. A radius below `MIN_RADIUS` (6) gives `too-close-to-floor`.
   Only a tapped colour can get there: the automatic way does not find a
   sticker with the floor's colour and gives `no-note`.
5. Refine once: the reference becomes the mean Lab of the changed pixels
   within `radius` of it.
6. A reference nearer than `MIN_SEPARATION` (20) to another car's `lab` gives
   `too-close-to-car` with that car's index.
7. `area` = the car's level in this frame by the matching rules, with the
   existing cars present in the comparison. Below `MIN_NOTE_FRACTION` gives
   `no-note`.
8. If more than `area / 2` of the baseline pixels are within `radius` of the
   reference, the result is `too-close-to-floor`.
9. `threshold` = `max(0.3 × area, 0.01)`.

The messages for the three failures stay as they are.

### Settings and storage

- The "Colour tolerance" slider and `settings.tolerance` are removed, with
  the `TOLERANCE_CHANGED` message.
- `deserializeSetup` keeps a car only when it has a `lab` of three numbers, a
  numeric `radius` and a numeric `threshold`. Cars saved by the old version
  are dropped once; the zone and the empty-track picture stay.

## Risks

- The constants (12, 35, 30, 0.6, 6, 20, 0.3) are estimates from the nominal
  sticker colours. They are tested with synthetic pixels only and may need
  one tuning round on the real track.
- Pink is near white paper, so its radius is small, and a blurred red
  sticker looks pinkish. The README advises against pink and red in the same
  race.

## Tests

- `test/color.test.js`: `rgbToLab` for white, black and one colour;
  `labDistance` weights lightness low; every pair of palette colours is
  more than `MIN_SEPARATION` apart.
- `test/detector.test.js`: a sticker pixel counts for the nearest car only;
  an unchanged pixel does not count; a shadow on white does not count; a
  pixel outside the radius does not count.
- `test/calibrate.test.js`: each palette colour on a white baseline gives a
  car; four palette colours can be added in turn (including orange with
  yellow and pink with red); the same colour twice gives `too-close-to-car`;
  a tapped sticker of the floor's colour gives `too-close-to-floor`; an empty zone
  gives `no-note`; a tapped `lab` is used.
- `test/storage.test.js`: `cooldown` defaults to 5 when only `minLapTime` is
  saved; cars without `lab` are dropped.

## Documents

`README.md`: the cooldown on the session step, the sticker colours, the
advice on pink with red, and no colour tolerance.
