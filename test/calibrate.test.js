import test from 'node:test';
import assert from 'node:assert/strict';
import {
  averageFrames,
  findSticker,
  labAround,
  calibrateCar,
} from '../src/calibrate.js';
import { labDistance, labImage, rgbToLab } from '../src/color.js';
import { matchLevels, presence } from '../src/detector.js';
import {
  PAPER,
  WOOD,
  GREY,
  TYRE,
  SHADOW,
  RED,
  PINK,
  ORANGE,
  YELLOW,
  GREEN,
  STICKERS,
  shifted,
  mix,
  fill,
  near,
} from './helpers.js';

const baseline = fill(1000, PAPER);
// A grey car with black tyres and its shadow on the paper; 10 % of the zone
// is sticker.
const carWith = (sticker) =>
  mix([[600, PAPER], [150, GREY], [50, TYRE], [100, SHADOW], [100, sticker]]);

test('averageFrames averages each channel', () => {
  const result = averageFrames([fill(2, [0, 0, 0]), fill(2, [100, 50, 200])]);
  assert.deepEqual(Array.from(result), [50, 25, 100, 255, 50, 25, 100, 255]);
});

test('findSticker finds the sticker and ignores body, tyres and shadow', () => {
  for (const [name, rgb] of Object.entries(STICKERS)) {
    const sticker = findSticker(labImage(baseline), labImage(carWith(rgb)));
    assert.equal(sticker.name, name.toLowerCase());
    near(sticker.noteFraction, 0.1, 1e-9);
    near(labDistance(sticker.lab, rgbToLab(...rgb)), 0, 0.01);
  }
});

test('findSticker returns null when nothing changed or nothing has colour', () => {
  const base = labImage(baseline);
  assert.equal(findSticker(base, base), null);
  assert.equal(findSticker(base, labImage(mix([[800, PAPER], [200, GREY]]))), null);
});

test('labAround is the mean colour around a point', () => {
  near(labDistance(labAround(fill(16, RED), 4, 4, 1, 1, 1), rgbToLab(...RED)), 0, 0.01);
  assert.equal(labAround(fill(16, RED), 4, 4, 9, 9, 1), null);
});

test('calibrateCar learns the colour the camera saw', () => {
  const seen = shifted(RED);
  const result = calibrateCar({ baseline, frame: carWith(seen), existingCars: [] });
  assert.equal(result.ok, true);
  near(labDistance(result.car.lab, rgbToLab(...seen)), 0, 0.05);
  assert.equal(result.car.radius, 30);
  near(result.car.threshold, 0.03, 1e-9);
  assert.equal(
    result.car.color,
    `#${seen.map((c) => c.toString(16).padStart(2, '0')).join('')}`,
  );
});

test('every sticker colour gives a car on white paper, also with a colour cast', () => {
  for (const [name, rgb] of Object.entries(STICKERS)) {
    for (const seen of [rgb, shifted(rgb)]) {
      const result = calibrateCar({ baseline, frame: carWith(seen), existingCars: [] });
      assert.equal(result.ok, true, `${name}: ${result.reason}`);
      near(result.car.threshold, 0.03, 1e-9);
    }
  }
});

test('all seven sticker colours can be added in turn and are told apart', () => {
  const cars = [];
  for (const [name, rgb] of Object.entries(STICKERS)) {
    const result = calibrateCar({
      baseline,
      frame: carWith(shifted(rgb)),
      existingCars: cars,
    });
    assert.equal(result.ok, true, `${name}: ${result.reason}`);
    cars.push(result.car);
  }
  const base = labImage(baseline);
  Object.values(STICKERS).forEach((rgb, index) => {
    const levels = matchLevels(carWith(shifted(rgb)), base, cars);
    assert.deepEqual(
      presence(levels, cars),
      cars.map((_, k) => k === index),
    );
  });
});

test('a sticker blurred a third into the paper still counts', () => {
  const { car } = calibrateCar({ baseline, frame: carWith(RED), existingCars: [] });
  const blurred = RED.map((c, i) => Math.round(c * 0.67 + PAPER[i] * 0.33));
  const levels = matchLevels(carWith(blurred), labImage(baseline), [car]);
  assert.deepEqual(presence(levels, [car]), [true]);
});

test('calibrateCar rejects a frame without a sticker', () => {
  assert.deepEqual(
    calibrateCar({ baseline, frame: baseline, existingCars: [] }),
    { ok: false, reason: 'no-note' },
  );
});

test('calibrateCar rejects a sticker smaller than 2 % of the zone', () => {
  const result = calibrateCar({
    baseline,
    frame: mix([[990, PAPER], [10, RED]]),
    existingCars: [],
  });
  assert.deepEqual(result, { ok: false, reason: 'no-note' });
});

test('calibrateCar rejects the colour of another car', () => {
  const green = calibrateCar({ baseline, frame: carWith(GREEN), existingCars: [] }).car;
  const red = calibrateCar({ baseline, frame: carWith(RED), existingCars: [green] }).car;
  const result = calibrateCar({
    baseline,
    frame: carWith(shifted(RED)),
    existingCars: [green, red],
  });
  assert.deepEqual(result, { ok: false, reason: 'too-close-to-car', carIndex: 1 });
});

test('a sticker with the colour of the floor is not found, and a tap on it is refused', () => {
  const wood = fill(1000, WOOD);
  const likeWood = [0xd9, 0xa0, 0x66];
  const frame = mix([[800, WOOD], [100, GREY], [100, likeWood]]);
  assert.deepEqual(calibrateCar({ baseline: wood, frame, existingCars: [] }), {
    ok: false,
    reason: 'no-note',
  });
  assert.deepEqual(
    calibrateCar({ baseline: wood, frame, existingCars: [], lab: rgbToLab(...likeWood) }),
    { ok: false, reason: 'too-close-to-floor' },
  );
});

test('orange and yellow work on a wood floor with a smaller radius', () => {
  const wood = fill(1000, WOOD);
  const frame = (rgb) => mix([[800, WOOD], [100, GREY], [100, rgb]]);
  const yellow = calibrateCar({ baseline: wood, frame: frame(YELLOW), existingCars: [] });
  assert.equal(yellow.ok, true, yellow.reason);
  assert.ok(yellow.car.radius < 30);
  const orange = calibrateCar({
    baseline: wood,
    frame: frame(ORANGE),
    existingCars: [yellow.car],
  });
  assert.equal(orange.ok, true, orange.reason);
});

test('calibrateCar uses a given colour in place of the automatic one', () => {
  // The body is green and larger than the pink sticker.
  const frame = mix([[600, PAPER], [300, GREEN], [100, PINK]]);
  const auto = calibrateCar({ baseline, frame, existingCars: [] });
  near(labDistance(auto.car.lab, rgbToLab(...GREEN)), 0, 0.05);
  const tapped = calibrateCar({
    baseline,
    frame,
    existingCars: [],
    lab: rgbToLab(...PINK),
  });
  assert.equal(tapped.ok, true);
  near(labDistance(tapped.car.lab, rgbToLab(...PINK)), 0, 0.05);
});

test('calibrateCar rejects a given colour that is not in the frame', () => {
  const result = calibrateCar({
    baseline,
    frame: carWith(RED),
    existingCars: [],
    lab: rgbToLab(...GREEN),
  });
  assert.deepEqual(result, { ok: false, reason: 'no-note' });
});
