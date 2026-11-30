import test from 'node:test';
import assert from 'node:assert/strict';
import {
  serializeSetup,
  deserializeSetup,
  DEFAULT_SETTINGS,
} from '../src/storage.js';

const setup = {
  zone: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 },
  baseline: {
    data: Uint8ClampedArray.from([1, 2, 3, 255, 4, 5, 6, 255]),
    width: 2,
    height: 1,
  },
  cars: [{ name: 'Car 1', lab: [47, 60, 35], radius: 30, color: '#d0353c', threshold: 0.03 }],
  settings: { cooldown: 4.5, mode: 'race', lapTarget: 10, zoom: 2, winBy: 'finish' },
};

test('a setup survives a round trip', () => {
  const result = deserializeSetup(serializeSetup(setup));
  assert.deepEqual(result, setup);
  assert.ok(result.baseline.data instanceof Uint8ClampedArray);
});

test('a setup without a baseline survives a round trip', () => {
  const empty = { ...setup, zone: null, baseline: null, cars: [] };
  assert.deepEqual(deserializeSetup(serializeSetup(empty)), empty);
});

test('invalid text gives null', () => {
  assert.equal(deserializeSetup('not json'), null);
  assert.equal(deserializeSetup('null'), null);
  assert.equal(deserializeSetup('42'), null);
  assert.equal(deserializeSetup('{"zone":null}'), null);
});

test('missing settings fall back to the defaults', () => {
  const text = JSON.stringify({ zone: null, cars: [], settings: { lapTarget: 20 } });
  assert.deepEqual(deserializeSetup(text).settings, {
    ...DEFAULT_SETTINGS,
    lapTarget: 20,
  });
});

test('a setup saved with a minimum lap gets the default cooldown', () => {
  const text = JSON.stringify({
    zone: null,
    cars: [],
    settings: { tolerance: 15, minLapTime: 2, mode: 'race' },
  });
  const { settings } = deserializeSetup(text);
  assert.equal(settings.cooldown, 5);
  assert.equal('minLapTime' in settings, false);
  assert.equal('tolerance' in settings, false);
});

test('cars without a Lab colour, radius or threshold are dropped', () => {
  const text = JSON.stringify({
    zone: null,
    baseline: { data: [1, 2, 3, 255], width: 1, height: 1 },
    cars: [
      { name: 'a', lab: [50, 10, 10], radius: 20, threshold: 0.1 },
      { name: 'b', hue: 10, threshold: 0.1, noiseFloor: 0 },
      { name: 'c', lab: [50, 10], radius: 20, threshold: 0.1 },
      { name: 'd', lab: [50, 10, 10], threshold: 0.1 },
      { name: 'e', lab: [50, 10, 10], radius: 20 },
      null,
    ],
    settings: {},
  });
  assert.deepEqual(
    deserializeSetup(text).cars.map((car) => car.name),
    ['a'],
  );
});

test('a baseline without a numeric size is dropped, and so are the cars', () => {
  const text = JSON.stringify({
    zone: null,
    baseline: { data: [1, 2, 3, 255], width: 1 },
    cars: [{ name: 'a', lab: [50, 10, 10], radius: 20, threshold: 0.1 }],
    settings: {},
  });
  const result = deserializeSetup(text);
  assert.equal(result.baseline, null);
  assert.deepEqual(result.cars, []);
});

test('a setup saved before the winner setting races to the finish', () => {
  const text = JSON.stringify({
    zone: null,
    cars: [],
    settings: { tolerance: 15, minLapTime: 2, mode: 'race', lapTarget: 10, zoom: null },
  });
  assert.equal(deserializeSetup(text).settings.winBy, 'finish');
});

test('a saved fastest-lap setting is kept', () => {
  const saved = { ...setup, settings: { ...setup.settings, winBy: 'fastestLap' } };
  assert.equal(deserializeSetup(serializeSetup(saved)).settings.winBy, 'fastestLap');
});
