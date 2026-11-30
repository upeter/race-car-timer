const KEY = 'race-car-timer-setup';

export const DEFAULT_SETTINGS = {
  cooldown: 5, // seconds after a crossing in which the car does not count again
  mode: 'practice',
  lapTarget: 10,
  winBy: 'finish',
  zoom: null, // null: the camera's widest view
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const isCar = (car) =>
  Boolean(car) &&
  Array.isArray(car.lab) &&
  car.lab.length === 3 &&
  car.lab.every(isNumber) &&
  isNumber(car.radius) &&
  isNumber(car.threshold);

export function serializeSetup(setup) {
  const { baseline } = setup;
  return JSON.stringify({
    ...setup,
    baseline: baseline
      ? { ...baseline, data: Array.from(baseline.data) }
      : null,
  });
}

export function deserializeSetup(text) {
  try {
    const raw = JSON.parse(text);
    if (
      raw === null ||
      typeof raw !== 'object' ||
      !Array.isArray(raw.cars) ||
      typeof raw.settings !== 'object' ||
      raw.settings === null
    ) {
      return null;
    }
    const baseline =
      raw.baseline && isNumber(raw.baseline.width) && isNumber(raw.baseline.height)
        ? { ...raw.baseline, data: Uint8ClampedArray.from(raw.baseline.data) }
        : null;
    // Cars saved before the colour was learned as Lab have no `lab`.
    const cars = baseline ? raw.cars.filter(isCar) : [];
    const settings = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (key in raw.settings) settings[key] = raw.settings[key];
    }
    return { zone: raw.zone ?? null, baseline, cars, settings };
  } catch {
    return null;
  }
}

export function saveSetup(setup) {
  try {
    localStorage.setItem(KEY, serializeSetup(setup));
  } catch {
    // Storage is not available (private mode, quota). The app works without.
  }
}

export function loadSetup() {
  try {
    const text = localStorage.getItem(KEY);
    return text === null ? null : deserializeSetup(text);
  } catch {
    return null;
  }
}

export function clearSetup() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
