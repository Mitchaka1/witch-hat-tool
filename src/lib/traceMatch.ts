// Compare visible ink in the same coordinate frame as the guide. The small
// grid fixes the tolerance in page units, independent of device pixel ratio.
export const gridSize = 160;
const tolerance = 5;

export function inkMask(pixels: Uint8ClampedArray) {
  const mask = new Uint8Array(gridSize * gridSize);
  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] >= 80 ? 1 : 0;
  return mask;
}

function expand(ink: Uint8Array) {
  const area = new Uint8Array(ink.length);
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    const x = i % gridSize;
    for (let dy = -tolerance; dy <= tolerance; dy++) {
      const row = i - x + dy * gridSize;
      if (row < 0 || row >= area.length) continue;
      const dx = Math.floor(Math.sqrt(tolerance ** 2 - dy ** 2));
      area.fill(1, row + Math.max(0, x - dx), row + Math.min(gridSize, x + dx + 1));
    }
  }
  return area;
}

function fractionNear(ink: Uint8Array, area: Uint8Array) {
  let total = 0, hits = 0;
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    total++;
    hits += area[i];
  }
  return total ? hits / total : 0;
}

export function makeTraceJudge(guide: Uint8Array) {
  const target = expand(guide);
  return (ink: Uint8Array) => {
    const coverage = fractionNear(guide, expand(ink));
    const precision = fractionNear(ink, target);
    return { coverage, precision, acceptable: coverage >= 0.83 && precision >= 0.82 };
  };
}

export type TraceMatch = ReturnType<ReturnType<typeof makeTraceJudge>>;
