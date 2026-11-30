import test from 'node:test';
import assert from 'node:assert/strict';
import { matchLevels, presence } from '../src/detector.js';
import { labImage, rgbToLab } from '../src/color.js';
import {
  PAPER,
  GREY,
  TYRE,
  SHADOW,
  RED,
  GREEN,
  PINK,
  mix,
  fill,
  near,
} from './helpers.js';

const car = (rgb, radius = 30) => ({ lab: rgbToLab(...rgb), radius, threshold: 0.03 });
const cars = [car(RED), car(GREEN)];
const paper = labImage(fill(1000, PAPER));

test('an empty zone has no car present', () => {
  const levels = matchLevels(fill(1000, PAPER), paper, cars);
  assert.deepEqual(levels, [0, 0]);
  assert.deepEqual(presence(levels, cars), [false, false]);
});

test('no cars gives no levels', () => {
  assert.deepEqual(matchLevels(fill(1000, RED), paper, []), []);
});

test('one car in the zone is present, the other is not', () => {
  const data = mix([[800, PAPER], [100, GREY], [100, RED]]);
  const levels = matchLevels(data, paper, cars);
  near(levels[0], 0.1, 1e-9);
  assert.equal(levels[1], 0);
  assert.deepEqual(presence(levels, cars), [true, false]);
});

test('two cars in the zone in the same frame are both present', () => {
  const data = mix([[800, PAPER], [100, RED], [100, GREEN]]);
  assert.deepEqual(presence(matchLevels(data, paper, cars), cars), [true, true]);
});

test('a pixel counts for the nearest car only', () => {
  const pinkAndRed = [car(PINK, 8), car(RED)];
  const data = mix([[800, PAPER], [100, PINK], [100, RED]]);
  const levels = matchLevels(data, paper, pinkAndRed);
  near(levels[0], 0.1, 1e-9);
  near(levels[1], 0.1, 1e-9);
});

test('car body, tyres and shadow do not count, also for pink', () => {
  const pink = [car(PINK, 8)];
  const data = mix([[400, PAPER], [200, GREY], [200, TYRE], [200, SHADOW]]);
  assert.deepEqual(matchLevels(data, paper, pink), [0]);
});

test('a sticker colour that is part of the empty track does not count', () => {
  // A red finish line on the paper, seen again with a little noise.
  const baseline = labImage(mix([[900, PAPER], [100, RED]]));
  const data = mix([[900, PAPER], [100, [RED[0] - 6, RED[1] + 5, RED[2] + 4]]]);
  assert.deepEqual(matchLevels(data, baseline, cars), [0, 0]);
});

test('a colour outside the radius does not count', () => {
  const data = mix([[900, PAPER], [100, RED]]);
  assert.deepEqual(matchLevels(data, paper, [car(RED, 30), car(GREEN)]).map((l) => l > 0), [true, false]);
  const orange = [0xd5, 0x84, 0x33];
  assert.deepEqual(matchLevels(mix([[900, PAPER], [100, orange]]), paper, [car(RED, 30)]), [0]);
});

test('a level equal to the threshold is not present', () => {
  assert.deepEqual(presence([0.03, 0.031], cars), [false, true]);
});
