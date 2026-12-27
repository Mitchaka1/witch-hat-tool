import { inkDistance } from "./inkDistance";

export const SIGNATURE_SIZE = 64;
const MAX_DISTANCE = 16;

export type InkSignature = {
  signature: Uint8Array;
  inkIndices: Uint16Array;
  distanceMap: Uint8Array;
};

export function prepareSignature(signature: Uint8Array): InkSignature {
  // Keep the binary mask for placement, but store only occupied offsets for scoring.
  let count = 0;
  for (let i = 0; i < signature.length; i++) count += signature[i];
  const inkIndices = new Uint16Array(count);
  for (let i = 0, next = 0; i < signature.length; i++) {
    if (signature[i]) inkIndices[next++] = i;
  }
  return {
    signature,
    inkIndices,
    distanceMap: inkDistance(signature, SIGNATURE_SIZE, MAX_DISTANCE),
  };
}

export function compareSignatures(drawing: InkSignature, reference: InkSignature) {
  const drawn = drawing.inkIndices;
  const stored = reference.inkIndices;
  let overlap = 0;
  let drawingDistance = 0;
  let referenceDistance = 0;

  // inkDistance already caps every entry at MAX_DISTANCE.
  for (let i = 0; i < drawn.length; i++) {
    const index = drawn[i];
    overlap += reference.signature[index];
    drawingDistance += reference.distanceMap[index];
  }
  for (let i = 0; i < stored.length; i++) {
    referenceDistance += drawing.distanceMap[stored[i]];
  }

  const union = drawn.length + stored.length - overlap;
  const overlapScore = union === 0 ? 0 : overlap / union;
  const drawingFit = drawn.length === 0 ? 0 : 1 - drawingDistance / (drawn.length * MAX_DISTANCE);
  const referenceFit = stored.length === 0 ? 0 : 1 - referenceDistance / (stored.length * MAX_DISTANCE);
  const sizeRatio = Math.min(drawn.length, stored.length) / Math.max(drawn.length, stored.length);
  return Math.max(
    0,
    drawingFit * 0.36 + referenceFit * 0.36 + overlapScore * 0.18 + sizeRatio * 0.1,
  );
}
