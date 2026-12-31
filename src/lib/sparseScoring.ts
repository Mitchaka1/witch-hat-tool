import { inkDistance } from "./inkDistance";

export const SIGNATURE_SIZE = 64;
const MAX_DISTANCE = 16;
const size = SIGNATURE_SIZE;
const neighbors = [-size - 1, -size, -size + 1, -1, 1, size - 1, size, size + 1];
const adjacent = [-size, -1, 1, size];
const weights = Array.from({ length: MAX_DISTANCE + 1 }, (_, d) => 1 / (1 + (d / 3.2) ** 2));

export type InkSignature = {
  signature: Uint8Array;
  width: number;
  height: number;
  inkIndices: Uint16Array;
  distanceMap: Uint8Array;
  layout: ReturnType<typeof strokeLayout>;
};

// Zhang-Suen thinning. Remove a layer at a time, preserving endpoints and
// junctions. Both the SVG and freehand masks have a five-pixel blank border.
function centerline(mask: Uint8Array) {
  const pixels = mask.slice();
  const remove: number[] = [];
  let changed;
  do {
    changed = false;
    for (const pass of [0, 1]) {
      for (let i = size + 1; i < pixels.length - size - 1; i++) {
        if (!pixels[i]) continue;
        const n = pixels[i - size], ne = pixels[i - size + 1], e = pixels[i + 1], se = pixels[i + size + 1];
        const s = pixels[i + size], sw = pixels[i + size - 1], w = pixels[i - 1], nw = pixels[i - size - 1];
        const count = n + ne + e + se + s + sw + w + nw;
        if (count < 2 || count > 6) continue;
        if (pass ? n && w && (e || s) : e && s && (n || w)) continue;
        const transitions = (1 - n) * ne + (1 - ne) * e + (1 - e) * se + (1 - se) * s
          + (1 - s) * sw + (1 - sw) * w + (1 - w) * nw + (1 - nw) * n;
        if (transitions === 1) remove.push(i);
      }
      if (remove.length) changed = true;
      for (const i of remove) pixels[i] = 0;
      remove.length = 0;
    }
  } while (changed);
  return pixels;
}

function strokeLayout(mask: Uint8Array, thin: Uint8Array, ink: Uint16Array) {
  // Flood the paper, not the ink. The first region is the blank border;
  // pinholes between overlapping strokes aren't meaningful loops.
  const seen = mask.slice();
  const queue = new Uint16Array(mask.length);
  let largest = 0, loops = 0, x = 0, y = 0;
  for (let i = 0; i < mask.length; i++) {
    if (seen[i]) continue;
    let count = 1, sx = 0, sy = 0;
    queue[0] = i;
    seen[i] = 1;
    for (let j = 0; j < count; j++) {
      const p = queue[j];
      sx += p % size;
      sy += Math.floor(p / size);
      for (const offset of adjacent) {
        const q = p + offset;
        if (seen[q] === 0) {
          queue[count++] = q;
          seen[q] = 1;
        }
      }
    }
    if (i === 0 || count < 12) continue;
    loops++;
    if (count > largest) {
      largest = count;
      x = sx / count;
      y = sy / count;
    }
  }

  // Measure plain strokes radiating from a substantial loop. A filled
  // ornament (e.g. Unburning Flames) is not a plain pen tip.
  const arms: number[] = [];
  if (largest > 80) {
    const outer = Math.sqrt(largest / Math.PI) * 1.4 + 2;
    for (const i of ink) {
      const dx = i % size - x, dy = Math.floor(i / size) - y;
      if (dx * dx + dy * dy <= outer * outer) continue;
      let degree = 0;
      for (const offset of neighbors) degree += thin[i + offset];
      if (degree > 1) continue;
      let filled = 0;
      for (let row = -3; row <= 3; row++) {
        for (let col = -3; col <= 3; col++) filled += mask[i + col + row * size];
      }
      if (filled < 40) arms.push(Math.atan2(dy, dx));
    }
  }
  return { loops, largest, arms };
}

export function prepareSignature(signature: Uint8Array): InkSignature {
  // Preserve the original mask for placement and erasing, never the thinned version.
  const thin = centerline(signature);
  let count = 0, left = size, right = -1, top = size, bottom = -1;
  for (let i = 0; i < thin.length; i++) {
    count += thin[i];
    if (!signature[i]) continue;
    const x = i % size, y = Math.floor(i / size);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = y;
  }
  const inkIndices = new Uint16Array(count);
  for (let i = 0, next = 0; i < thin.length; i++) {
    if (thin[i]) inkIndices[next++] = i;
  }
  return {
    signature,
    width: Math.max(0, right - left + 1),
    height: Math.max(0, bottom - top + 1),
    inkIndices,
    distanceMap: inkDistance(thin, size, MAX_DISTANCE),
    layout: strokeLayout(signature, thin, inkIndices),
  };
}

function agreement(a: number[], b: number[]) {
  let total = 0;
  for (const direction of a) {
    let nearest = Math.PI;
    for (const other of b) {
      const delta = Math.abs(direction - other);
      nearest = Math.min(nearest, delta, Math.PI * 2 - delta);
    }
    total += Math.max(0, 1 - (nearest / 0.65) ** 2);
  }
  return total;
}

function coverage(ink: Uint16Array, distance: Uint8Array) {
  let total = 0;
  for (let i = 0; i < ink.length; i++) total += weights[distance[ink[i]]];
  return total / ink.length;
}

function fittedCoverage(a: InkSignature, b: InkSignature) {
  const sx = b.width / a.width, sy = b.height / a.height;
  const mid = (size - 1) / 2;
  let total = 0;
  for (const i of a.inkIndices) {
    const x = Math.round(mid + (i % size - mid) * sx);
    const y = Math.round(mid + (Math.floor(i / size) - mid) * sy);
    if (x >= 0 && y >= 0 && x < size && y < size) total += weights[b.distanceMap[y * size + x]];
  }
  return total / a.inkIndices.length;
}

export function compareSignatures(drawing: InkSignature, reference: InkSignature) {
  const drawn = drawing.inkIndices, stored = reference.inkIndices;
  if (!drawn.length || !stored.length) return 0;
  const precision = coverage(drawn, reference.distanceMap);
  const recall = coverage(stored, drawing.distanceMap);
  const ratio = Math.min(drawn.length, stored.length) / Math.max(drawn.length, stored.length);
  let fit = (precision + recall) * 0.45 + ratio * 0.1;

  // Retry plausible near misses at the reference proportions. Charge for
  // distortion so a stretched fit cannot beat an equally good natural one.
  if (fit > 0.48 && fit < 0.94) {
    const aspect = (reference.width * drawing.height) / (drawing.width * reference.height);
    const stretch = Math.abs(Math.log(aspect));
    if (stretch > 0.05 && stretch < 0.37) {
      const sum = fittedCoverage(drawing, reference) + fittedCoverage(reference, drawing);
      fit = Math.max(fit, sum * 0.45 + ratio * 0.1 - 0.19 * stretch);
    }
  }

  const a = drawing.layout, b = reference.layout;
  if ((a.largest > 80) !== (b.largest > 80)) return Math.max(0, fit - 0.05);
  if (a.largest <= 80) return fit;

  // Trust matching tip directions even when a long tail skews the bounds.
  // On intricate designs tip counts alone are too easy to match by accident.
  const areaRatio = Math.min(a.largest, b.largest) / Math.max(a.largest, b.largest);
  const count = a.arms.length;
  const similarCore = areaRatio > 0.75 || (count <= 6 && a.loops === b.loops);
  if (similarCore && count === b.arms.length && count >= 3 && count <= 16 && fit >= 0.45) {
    const ends = (agreement(a.arms, b.arms) + agreement(b.arms, a.arms)) / (2 * count);
    return fit + Math.max(0, ends - fit) * Math.min(0.65, 4 / count);
  }
  const penalty = (a.loops !== b.loops ? 0.018 : 0) + 0.05 * Math.min(1, -Math.log(areaRatio));
  return Math.max(0, fit - penalty);
}
