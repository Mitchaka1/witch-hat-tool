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

export function scoreCircleQuality(
  points: readonly TracePoint[],
  guide?: Ring,
): CircleQualityResult {
  if (points.length < 12) return empty;
  const { x, y, radius } = guide ?? boundsRing(points);
  if (radius < 8) return empty;

  let length = 0;
  let error = 0;
  let sweep = 0;
  let longest = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    longest = Math.max(longest, segment);
    length += segment;
    // Weight by distance, not event count: pausing must not improve the score.
    const midpointRadius = Math.hypot((a.x + b.x) / 2 - x, (a.y + b.y) / 2 - y);
    error += segment * (midpointRadius / radius - 1) ** 2;

    // Signed travel cancels backtracking, including across the +/- pi boundary.
    const angle = Math.atan2(b.y - y, b.x - x) - Math.atan2(a.y - y, a.x - x);
    sweep += Math.atan2(Math.sin(angle), Math.cos(angle));
  }
  if (!length || !Number.isFinite(error + length + sweep)) return empty;

  const first = points[0];
  const last = points[points.length - 1];
  const gap = Math.hypot(last.x - first.x, last.y - first.y);
  const closure = clamp(1 - gap / (radius * 0.7));
  const roundness = clamp(1 - Math.sqrt(error / length) / 0.24);
  const coverage = clamp(Math.abs(sweep) / (Math.PI * 2));
  const score = clamp(roundness * 0.55 + closure * 0.25 + coverage * 0.2);

  return {
    score,
    acceptable:
      score >= ACCEPTABLE_SCORE && closure >= 0.42 && coverage >= 0.9 &&
      roundness >= 0.4 && longest < radius * 0.8 && length < radius * Math.PI * 3,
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
