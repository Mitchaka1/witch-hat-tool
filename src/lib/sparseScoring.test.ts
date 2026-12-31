import { expect, it } from "vitest";
import { compareSignatures, prepareSignature, SIGNATURE_SIZE } from "./sparseScoring";

const size = SIGNATURE_SIZE;
function mask(ink: (x: number, y: number) => boolean) {
  return Uint8Array.from({ length: size ** 2 }, (_, i) => +ink(i % size, Math.floor(i / size)));
}

function cross(radius: number, offset = 0) {
  return mask((x, y) => x >= 8 && x <= 56 && y >= 8 && y <= 56 &&
    (Math.abs(x - 32 - offset) <= radius || Math.abs(y - 32) <= radius));
}

it("recognizes the same paths at different weights without damaging the placement mask", () => {
  const source = cross(3);
  const copy = source.slice();
  const bold = prepareSignature(source);
  const fine = prepareSignature(cross(1));
  expect(bold.signature).toEqual(copy);
  expect(bold.inkIndices.length).toBeLessThan(110);
  expect(compareSignatures(bold, bold)).toBe(1);
  expect(compareSignatures(bold, fine)).toBeGreaterThan(0.95);
});

it("penalizes missing and extra ink equally, tolerates small shifts, and handles empty masks", () => {
  const blank = prepareSignature(mask(() => false));
  const full = prepareSignature(cross(1));
  const half = prepareSignature(mask((x, y) => Math.abs(y - 32) <= 1 && x >= 8 && x <= 56));
  const score = compareSignatures(half, full);
  expect(score).toBe(compareSignatures(full, half));
  expect(score).toBeLessThan(compareSignatures(full, prepareSignature(cross(1, 2))));
  expect(compareSignatures(blank, full)).toBe(0);
  expect(compareSignatures(blank, blank)).toBe(0);
});

it("measures the loop and outgoing strokes independently of their length", () => {
  const loop = (x: number, y: number) => Math.abs(Math.max(Math.abs(x - 32), Math.abs(y - 32)) - 12) <= 1;
  const frame = (end: number) => prepareSignature(mask((x, y) =>
    loop(x, y) || (Math.abs(y - 32) <= 1 && (x <= 20 || x >= 44) && Math.abs(x - 32) <= end)
      || (Math.abs(x - 32) <= 1 && y >= 32 - end && y <= 20)));
  const short = frame(22);
  const long = frame(26);
  expect(short.layout.loops).toBe(1);
  expect(short.layout.arms).toHaveLength(3);
  expect(compareSignatures(short, long)).toBeGreaterThan(compareSignatures(short, prepareSignature(mask(loop))));
  expect(compareSignatures(short, long)).toBe(compareSignatures(long, short));
  expect(compareSignatures(short, long)).toBeLessThanOrEqual(1);
});

it("allows modest proportion changes but still prefers the natural aspect ratio", () => {
  const box = (width: number) => prepareSignature(mask((x, y) =>
    Math.abs(Math.max(Math.abs(x - 32) / width, Math.abs(y - 32) / 22) - 1) < 0.08));
  const target = box(20), narrow = box(16), thin = box(8);
  const score = compareSignatures(target, narrow);
  expect(score).toBeCloseTo(compareSignatures(narrow, target));
  expect(score).toBeGreaterThan(0.85);
  expect(score).toBeLessThan(compareSignatures(target, target));
  expect(score).toBeGreaterThan(compareSignatures(target, thin));
});
