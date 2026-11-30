import assert from 'node:assert/strict';

// The white paper strip, a wood floor, and what is not a sticker: a grey car
// body, a black tyre and a shadow on the paper.
export const PAPER = [240, 240, 238];
export const WOOD = [200, 160, 110];
export const GREY = [130, 130, 135];
export const TYRE = [25, 25, 28];
export const SHADOW = [170, 170, 170];

// The stickers as printed.
export const PINK = [0xee, 0xc8, 0xc8];
export const BLUE = [0x45, 0x58, 0xa5];
export const YELLOW = [0xed, 0xdc, 0x50];
export const PURPLE = [0xae, 0x78, 0xac];
export const ORANGE = [0xd5, 0x84, 0x33];
export const GREEN = [0x52, 0xa0, 0x52];
export const RED = [0xd0, 0x35, 0x3c];
export const STICKERS = { PINK, BLUE, YELLOW, PURPLE, ORANGE, GREEN, RED };

// A sticker as a camera with a colour cast and other exposure might see it.
export function shifted([r, g, b]) {
  const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)));
  return [clamp(r * 0.92 + 6), clamp(g * 0.9), clamp(b * 0.85 + 4)];
}

// mix([[800, FLOOR], [200, PINK]]) → RGBA buffer of 1000 pixels.
export function mix(parts) {
  const total = parts.reduce((sum, [count]) => sum + count, 0);
  const data = new Uint8ClampedArray(total * 4);
  let i = 0;
  for (const [count, [r, g, b]] of parts) {
    for (let k = 0; k < count; k++) {
      data[i++] = r;
      data[i++] = g;
      data[i++] = b;
      data[i++] = 255;
    }
  }
  return data;
}

export function fill(count, rgb) {
  return mix([[count, rgb]]);
}

export function near(actual, expected, eps = 0.5) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `expected ${actual} to be within ${eps} of ${expected}`,
  );
}
