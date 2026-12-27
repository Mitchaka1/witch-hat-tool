import { expect, it } from "vitest";
import { inkDistance } from "./inkDistance";
import { compareSignatures, prepareSignature } from "./sparseScoring";

// Independent copy of the original Workshop calculation, including its caps and weights.
function denseScore(drawing: Uint8Array, reference: Uint8Array) {
  const drawingMap = inkDistance(drawing, 64, 16);
  const referenceMap = inkDistance(reference, 64, 16);
  let drawn = 0;
  let stored = 0;
  let overlap = 0;
  let union = 0;
  let drawingDistance = 0;
  let referenceDistance = 0;
  for (let i = 0; i < drawing.length; i++) {
    if (drawing[i] && reference[i]) overlap++;
    if (drawing[i] || reference[i]) union++;
    if (drawing[i]) {
      drawn++;
      drawingDistance += Math.min(referenceMap[i], 16);
    }
    if (reference[i]) {
      stored++;
      referenceDistance += Math.min(drawingMap[i], 16);
    }
  }
  const overlapScore = union === 0 ? 0 : overlap / union;
  const drawingFit = drawn === 0 ? 0 : 1 - drawingDistance / (drawn * 16);
  const referenceFit = stored === 0 ? 0 : 1 - referenceDistance / (stored * 16);
  const sizeRatio = Math.min(drawn, stored) / Math.max(drawn, stored);
  return Math.max(
    0,
    drawingFit * 0.36 + referenceFit * 0.36 + overlapScore * 0.18 + sizeRatio * 0.1,
  );
}

it("matches dense scores exactly for sparse, overlapping, distant and solid ink", () => {
  const blank = new Uint8Array(64 * 64);
  const masks = [
    blank.map((_, i) => Number(i < 64)),
    blank.map((_, i) => Number(i >= 63 * 64)),
    blank.map((_, i) => Number(i % 65 === 0)),
    blank.map((_, i) => Number((i * 137 + 31) % 997 < 214)),
    blank.map(() => 1),
  ];
  for (const drawing of masks) {
    const prepared = prepareSignature(drawing);
    for (const reference of [blank, ...masks]) {
      expect(compareSignatures(prepared, prepareSignature(reference)))
        .toBe(denseScore(drawing, reference));
    }
  }
});
