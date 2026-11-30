import { labDistanceAt, labImage } from './color.js';

// A pixel nearer than this to the empty track is the empty track.
export const CHANGE_MIN = 12;

// The car that the pixel at lab[i..i+2] belongs to, or -1. The pixel must
// differ from the empty track, be within the radius of the nearest car's
// colour, and be nearer to that colour than to the empty track.
export function matchIndex(lab, baselineLab, i, cars) {
  const change = labDistanceAt(lab, i, baselineLab, i);
  if (change <= CHANGE_MIN) return -1;
  let best = -1;
  let bestDistance = Infinity;
  for (let k = 0; k < cars.length; k++) {
    const distance = labDistanceAt(lab, i, cars[k].lab, 0);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = k;
    }
  }
  if (best === -1) return -1;
  if (bestDistance > cars[best].radius || bestDistance >= change) return -1;
  return best;
}

// Fraction of the pixels of a Lab image that belong to each car.
export function labLevels(lab, baselineLab, cars) {
  const counts = new Array(cars.length).fill(0);
  if (cars.length === 0) return counts;
  const pixels = lab.length / 3;
  for (let i = 0; i < lab.length; i += 3) {
    const index = matchIndex(lab, baselineLab, i, cars);
    if (index !== -1) counts[index]++;
  }
  return counts.map((count) => count / pixels);
}

let scratch = null;

// Fraction of the zone pixels (RGBA) that belong to each car.
export function matchLevels(data, baselineLab, cars) {
  if (cars.length === 0) return [];
  scratch = labImage(data, scratch);
  return labLevels(scratch, baselineLab, cars);
}

// A car is present when its level is above its own threshold.
export function presence(levels, cars) {
  return levels.map((level, index) => level > cars[index].threshold);
}
