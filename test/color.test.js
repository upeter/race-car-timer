import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STICKER_PALETTE,
  labDistance,
  labImage,
  rgbToLab,
} from '../src/color.js';
import { MIN_SEPARATION } from '../src/calibrate.js';
import { RED, PAPER, mix, near } from './helpers.js';

test('rgbToLab converts white, black and red', () => {
  const white = rgbToLab(255, 255, 255);
  near(white[0], 100, 0.01);
  near(white[1], 0, 0.01);
  near(white[2], 0, 0.01);
  assert.deepEqual(rgbToLab(0, 0, 0), [0, 0, 0]);
  const red = rgbToLab(255, 0, 0);
  near(red[0], 53.24, 0.05);
  near(red[1], 80.09, 0.05);
  near(red[2], 67.2, 0.05);
});

test('labDistance weights lightness low', () => {
  near(labDistance([50, 0, 0], [60, 0, 0]), 3, 1e-9);
  near(labDistance([50, 0, 0], [50, 3, 4]), 5, 1e-9);
});

test('labImage gives three numbers per pixel and uses a buffer again', () => {
  const data = mix([[1, RED], [1, PAPER]]);
  const lab = labImage(data);
  assert.equal(lab.length, 6);
  near(lab[0], rgbToLab(...RED)[0], 1e-4);
  near(lab[4], rgbToLab(...PAPER)[1], 1e-4);
  assert.equal(labImage(data, lab), lab);
  assert.notEqual(labImage(mix([[3, RED]]), lab), lab);
});

test('every two sticker colours are further apart than cars must be', () => {
  for (const a of STICKER_PALETTE) {
    for (const b of STICKER_PALETTE) {
      if (a === b) continue;
      const distance = labDistance(rgbToLab(...a.rgb), rgbToLab(...b.rgb));
      assert.ok(
        distance > MIN_SEPARATION,
        `${a.name} and ${b.name} are ${distance.toFixed(1)} apart`,
      );
    }
  }
});
