export type TracePoint = { x: number; y: number };
type Ring = TracePoint & { radius: number };

export type CircleQualityResult = {
  score: number;
  acceptable: boolean;
  roundness: number;
  closure: number;
  coverage: number;
};

const ACCEPTABLE_SCORE = 0.58;
export const ASSISTED_RING: CircleQualityResult = {
  score: 0.6, acceptable: true, closure: 1, coverage: 1, roundness: 1,
};
const TURN = Math.PI * 2;
const INTERVALS = 128;
const empty = { score: 0, acceptable: false, roundness: 0, closure: 0, coverage: 0 };

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function boundsRing(points: readonly TracePoint[]): Ring {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    radius: (right - left + bottom - top) / 4,
  };
}

// Interpolate along the polyline, keeping both real endpoints. Check for
// missing input before interpolation can disguise a jump as many short moves.
function resample(points: readonly TracePoint[]) {
  const distances = [0];
  let longest = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    longest = Math.max(longest, segment);
    distances.push(distances[i - 1] + segment);
  }
  const length = distances[distances.length - 1];
  if (!Number.isFinite(length) || length <= 0) return null;

  const samples = [points[0]];
  let end = 1;
  for (let i = 1; i < INTERVALS; i++) {
    const distance = (i / INTERVALS) * length;
    while (distances[end] < distance) end++;
    const t = (distance - distances[end - 1]) / (distances[end] - distances[end - 1]);
    const a = points[end - 1], b = points[end];
    samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  samples.push(points[points.length - 1]);
  return { samples, longest };
}

export function scoreCircleQuality(
  points: readonly TracePoint[],
  guide?: Ring,
): CircleQualityResult {
  if (points.length < 3) return empty;
  const { x, y, radius } = guide ?? boundsRing(points);
  if (![x, y, radius].every(Number.isFinite) || radius < 8) return empty;
  const path = resample(points);
  if (!path) return empty;

  const { samples, longest } = path;
  const first = samples[0], last = samples[INTERVALS];
  let previous = Math.atan2(first.y - y, first.x - x);
  let sweep = 0, travel = 0, length = 0, error = 0;
  let inner = Infinity, outer = 0;
  for (const [i, point] of samples.entries()) {
    const angle = Math.atan2(point.y - y, point.x - x);
    const delta = Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous));
    sweep += delta;
    travel += Math.abs(delta);
    previous = angle;
    if (i > 0) {
      const a = samples[i - 1];
      length += Math.hypot(point.x - a.x, point.y - a.y);
    }
    const r = Math.hypot(point.x - x, point.y - y) / radius;
    error += (r - 1) ** 2 * (i === 0 || i === INTERVALS ? 0.5 : 1);
    // Compare both passes near the starting ray, even if a spiral ends
    // with a radial line back to its starting point.
    if (Math.cos(sweep) > 0.995) {
      inner = Math.min(inner, r);
      outer = Math.max(outer, r);
    }
  }
  if (!Number.isFinite(error + length + sweep)) return empty;

  const turns = Math.abs(sweep) / TURN;
  const reverse = (travel / TURN - turns) / 2;
  const gap = Math.hypot(last.x - first.x, last.y - first.y);
  const closure = clamp(1 - gap / (radius * 0.7));
  const roundness = clamp(1 - Math.sqrt(error / INTERVALS) / 0.24);
  const coverage = clamp(turns);
  const singlePass = turns <= 1.08 && reverse <= 0.06 && length <= radius * TURN * 1.45;
  const followsRing = singlePass && longest < radius * 0.8 && outer - inner <= 0.22 &&
    closure >= 0.42 && coverage >= 0.9 && roundness >= 0.4;
  const quality = roundness * 0.55 + closure * 0.25 + coverage * 0.2;
  // A rejected stroke must not earn a usable grade, even after rounding.
  const score = followsRing ? quality : Math.min(quality, ACCEPTABLE_SCORE - 0.01);

  return {
    score,
    acceptable: score >= ACCEPTABLE_SCORE,
    roundness,
    closure,
    coverage,
  };
}

export function qualityLabel(score: number) {
  if (score >= 0.9) return "Masterwork";
  if (score >= 0.78) return "Precise";
  if (score >= 0.68) return "Steady";
  if (score >= ACCEPTABLE_SCORE) return "Usable";
  return "Unstable";
}
