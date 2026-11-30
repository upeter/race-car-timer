// Lightness counts less than colour in a distance, so a shadow changes it
// little.
export const L_WEIGHT = 0.3;

// The round stickers, as printed. The camera sees them a little differently;
// the palette only finds the sticker when a car is added.
export const STICKER_PALETTE = [
  { name: 'pink', rgb: [0xee, 0xc8, 0xc8] },
  { name: 'blue', rgb: [0x45, 0x58, 0xa5] },
  { name: 'yellow', rgb: [0xed, 0xdc, 0x50] },
  { name: 'purple', rgb: [0xae, 0x78, 0xac] },
  { name: 'orange', rgb: [0xd5, 0x84, 0x33] },
  { name: 'green', rgb: [0x52, 0xa0, 0x52] },
  { name: 'red', rgb: [0xd0, 0x35, 0x3c] },
];

// sRGB channel (0–255) to linear light.
const LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function labF(t) {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

// Writes the CIELAB (D65) value of an sRGB colour to out[offset..offset+2].
export function writeLab(r, g, b, out, offset) {
  const lr = LINEAR[r];
  const lg = LINEAR[g];
  const lb = LINEAR[b];
  const fx = labF((0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047);
  const fy = labF(0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb);
  const fz = labF((0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883);
  out[offset] = 116 * fy - 16;
  out[offset + 1] = 500 * (fx - fy);
  out[offset + 2] = 200 * (fy - fz);
}

export function rgbToLab(r, g, b) {
  const out = [0, 0, 0];
  writeLab(r, g, b, out, 0);
  return out;
}

// The Lab values of an RGBA buffer, three numbers per pixel. `out` is used
// again when it has the right length.
export function labImage(data, out = null) {
  const pixels = data.length / 4;
  const lab =
    out !== null && out.length === pixels * 3 ? out : new Float32Array(pixels * 3);
  for (let p = 0; p < pixels; p++) {
    writeLab(data[p * 4], data[p * 4 + 1], data[p * 4 + 2], lab, p * 3);
  }
  return lab;
}

// Distance between the colours at a[i..i+2] and b[j..j+2].
export function labDistanceAt(a, i, b, j) {
  const dl = (a[i] - b[j]) * L_WEIGHT;
  const da = a[i + 1] - b[j + 1];
  const db = a[i + 2] - b[j + 2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

export function labDistance(p, q) {
  return labDistanceAt(p, 0, q, 0);
}
