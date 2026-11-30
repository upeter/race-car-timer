import {
  STICKER_PALETTE,
  labDistance,
  labDistanceAt,
  labImage,
  rgbToLab,
} from './color.js';
import { CHANGE_MIN, matchIndex } from './detector.js';

export const MIN_NOTE_FRACTION = 0.02;
export const PALETTE_RADIUS = 35;
export const MAX_RADIUS = 30;
export const MIN_RADIUS = 6;
export const FLOOR_FACTOR = 0.6;
export const MIN_SEPARATION = 20;
export const AREA_FACTOR = 0.3;
export const NOISE_MARGIN = 0.01;

const PALETTE_LABS = STICKER_PALETTE.map(({ rgb }) => rgbToLab(...rgb));
// White, greys and black: a pixel nearest to one of these is car body, tyre
// or shadow, not a sticker.
const NEUTRAL_LABS = [0, 25, 50, 75, 100].map((l) => [l, 0, 0]);

// Average of several RGBA buffers of the same length.
export function averageFrames(frames) {
  const length = frames[0].length;
  const sum = new Float64Array(length);
  for (const frame of frames) {
    for (let i = 0; i < length; i++) sum[i] += frame[i];
  }
  const result = new Uint8ClampedArray(length);
  for (let i = 0; i < length; i++) result[i] = sum[i] / frames.length;
  return result;
}

// Mean of the Lab pixels at the given offsets. Null without offsets.
function meanLab(lab, offsets) {
  if (offsets.length === 0) return null;
  const sum = [0, 0, 0];
  for (const i of offsets) {
    sum[0] += lab[i];
    sum[1] += lab[i + 1];
    sum[2] += lab[i + 2];
  }
  return sum.map((value) => value / offsets.length);
}

function nearest(lab, i, references) {
  let index = -1;
  let distance = Infinity;
  for (let k = 0; k < references.length; k++) {
    const d = labDistanceAt(lab, i, references[k], 0);
    if (d < distance) {
      distance = d;
      index = k;
    }
  }
  return { index, distance };
}

// Finds the sticker among the pixels that differ from the empty track: the
// palette colour with the largest area. Returns the mean colour the camera
// saw as { lab, name, noteFraction }, or null when no pixel has a sticker
// colour.
export function findSticker(baselineLab, frameLab) {
  const groups = PALETTE_LABS.map(() => []);
  for (let i = 0; i < frameLab.length; i += 3) {
    if (labDistanceAt(frameLab, i, baselineLab, i) <= CHANGE_MIN) continue;
    const sticker = nearest(frameLab, i, PALETTE_LABS);
    if (sticker.distance > PALETTE_RADIUS) continue;
    if (nearest(frameLab, i, NEUTRAL_LABS).distance <= sticker.distance) continue;
    groups[sticker.index].push(i);
  }
  let best = 0;
  for (let k = 1; k < groups.length; k++) {
    if (groups[k].length > groups[best].length) best = k;
  }
  if (groups[best].length === 0) return null;
  return {
    lab: meanLab(frameLab, groups[best]),
    name: STICKER_PALETTE[best].name,
    noteFraction: groups[best].length / (frameLab.length / 3),
  };
}

// Mean Lab colour of the pixels in a square around (x, y) of a
// width × height RGBA image. Null when the square is outside the image.
export function labAround(frame, width, height, x, y, radius) {
  const lab = labImage(frame);
  const offsets = [];
  for (let py = y - radius; py <= y + radius; py++) {
    for (let px = x - radius; px <= x + radius; px++) {
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      offsets.push((py * width + px) * 3);
    }
  }
  return meanLab(lab, offsets);
}

// A colour near the floor gets a small radius, so the floor does not match.
function radiusFor(reference, floor) {
  return Math.min(MAX_RADIUS, FLOOR_FACTOR * labDistance(reference, floor));
}

// Learns a car from a frame with the car on the finish line. When `lab` is
// given (the user tapped the sticker), the automatic search is skipped.
export function calibrateCar({ baseline, frame, existingCars, lab = null }) {
  const baselineLab = labImage(baseline);
  const frameLab = labImage(frame);
  const pixels = frameLab.length / 3;

  let reference = lab;
  if (reference === null) {
    const sticker = findSticker(baselineLab, frameLab);
    if (sticker === null || sticker.noteFraction < MIN_NOTE_FRACTION) {
      return { ok: false, reason: 'no-note' };
    }
    reference = sticker.lab;
  }

  const floor = meanLab(
    baselineLab,
    Array.from({ length: pixels }, (_, p) => p * 3),
  );
  let radius = radiusFor(reference, floor);
  if (radius < MIN_RADIUS) return { ok: false, reason: 'too-close-to-floor' };

  // Once more around the first estimate, on the changed pixels only.
  const around = [];
  for (let i = 0; i < frameLab.length; i += 3) {
    if (labDistanceAt(frameLab, i, baselineLab, i) <= CHANGE_MIN) continue;
    if (labDistanceAt(frameLab, i, reference, 0) <= radius) around.push(i);
  }
  if (around.length < MIN_NOTE_FRACTION * pixels) {
    return { ok: false, reason: 'no-note' };
  }
  reference = meanLab(frameLab, around);
  radius = radiusFor(reference, floor);
  if (radius < MIN_RADIUS) return { ok: false, reason: 'too-close-to-floor' };

  const carIndex = existingCars.findIndex(
    (car) => labDistance(car.lab, reference) < MIN_SEPARATION,
  );
  if (carIndex !== -1) {
    return { ok: false, reason: 'too-close-to-car', carIndex };
  }

  // The car's area in this frame, by the rules that count it in a race.
  const cars = [...existingCars, { lab: reference, radius }];
  const own = cars.length - 1;
  const rgb = [0, 0, 0];
  let count = 0;
  let floorCount = 0;
  for (let p = 0; p < pixels; p++) {
    if (labDistanceAt(baselineLab, p * 3, reference, 0) <= radius) floorCount++;
    if (matchIndex(frameLab, baselineLab, p * 3, cars) !== own) continue;
    rgb[0] += frame[p * 4];
    rgb[1] += frame[p * 4 + 1];
    rgb[2] += frame[p * 4 + 2];
    count++;
  }
  const area = count / pixels;
  if (area < MIN_NOTE_FRACTION) return { ok: false, reason: 'no-note' };
  if (floorCount / pixels > area / 2) {
    return { ok: false, reason: 'too-close-to-floor' };
  }

  const hex = (sum) => Math.round(sum / count).toString(16).padStart(2, '0');
  return {
    ok: true,
    car: {
      lab: reference.map((value) => Number(value.toFixed(2))),
      radius: Number(radius.toFixed(2)),
      color: `#${hex(rgb[0])}${hex(rgb[1])}${hex(rgb[2])}`,
      threshold: Math.max(AREA_FACTOR * area, NOISE_MARGIN),
    },
  };
}
