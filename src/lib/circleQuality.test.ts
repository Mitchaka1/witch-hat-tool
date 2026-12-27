import { describe, expect, it } from "vitest";
import { qualityLabel, scoreCircleQuality, type TracePoint } from "@/lib/circleQuality";

function circlePoints({
  radius = 100,
  count = 96,
  start = 0,
  end = Math.PI * 2,
  wobble = 0,
}: {
  radius?: number;
  count?: number;
  start?: number;
  end?: number;
  wobble?: number;
} = {}): TracePoint[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = start + ((end - start) * index) / (count - 1);
    const adjustedRadius = radius + Math.sin(angle * 5) * wobble;
    return {
      x: 140 + Math.cos(angle) * adjustedRadius,
      y: 140 + Math.sin(angle) * adjustedRadius,
    };
  });
}

describe("scoreCircleQuality", () => {
  it("rates a closed, even ring as excellent", () => {
    const result = scoreCircleQuality(circlePoints());

    expect(result.acceptable).toBe(true);
    expect(result.score).toBeGreaterThan(0.9);
    expect(result.coverage).toBeGreaterThan(0.95);
  });

  it("allows a visibly hand-drawn but complete ring", () => {
    const result = scoreCircleQuality(circlePoints({ wobble: 12 }));

    expect(result.acceptable).toBe(true);
    expect(result.score).toBeGreaterThan(0.58);
    expect(result.score).toBeLessThan(0.95);
  });

  it("rejects an open arc even when its radius is consistent", () => {
    const result = scoreCircleQuality(
      circlePoints({ start: 0, end: Math.PI * 1.35 }),
    );

    expect(result.acceptable).toBe(false);
    expect(result.closure).toBeLessThan(0.5);
  });

  it("rejects a straight line", () => {
    const points = Array.from({ length: 60 }, (_, index) => ({
      x: 20 + index * 4,
      y: 120,
    }));

    const result = scoreCircleQuality(points);

    expect(result.acceptable).toBe(false);
    expect(result.score).toBeLessThan(0.4);
  });

  it("rejects traces with too few points", () => {
    const result = scoreCircleQuality([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);

    expect(result).toMatchObject({
      acceptable: false,
      score: 0,
    });
  });

  const guide = { x: 140, y: 140, radius: 100 };

  it("scores the same path consistently at uneven event densities", () => {
    const points = circlePoints({ count: 24, wobble: 9 });
    const uneven = points.flatMap((point, i) => {
      const next = points[i + 1];
      if (!next || i > 14) return [point];
      return Array.from({ length: 40 }, (_, j) => ({
        x: point.x + (next.x - point.x) * j / 40,
        y: point.y + (next.y - point.y) * j / 40,
      }));
    });
    expect(scoreCircleQuality(uneven, guide).score)
      .toBeCloseTo(scoreCircleQuality(points, guide).score, 3);
  });

  it("allows touch wobble, a small correction and a slightly open finish", () => {
    const points = circlePoints({ count: 64, wobble: 12, end: Math.PI * 1.94 });
    points.splice(21, 0, points[19], points[20]);
    const touch = points.map(({ x, y }) => ({
      x: Math.round(x * 0.8) + 4, y: Math.round(y * 0.8) - 3,
    }));
    expect(scoreCircleQuality(touch, { x: 112, y: 112, radius: 80 }).acceptable).toBe(true);
    expect(scoreCircleQuality(circlePoints({ end: 2.05 * Math.PI }), guide).acceptable).toBe(true);
  });

  it("never awards usable scores for extra laps, retracing, skips or spirals", () => {
    const ring = circlePoints();
    const back = ring.slice(30, 45);
    const spiral = ring.map(({ x, y }, i) => {
      const scale = 0.85 + 0.3 * i / (ring.length - 1);
      return { x: 140 + (x - 140) * scale, y: 140 + (y - 140) * scale };
    });
    for (const path of [
      [...ring, ...ring],
      [...ring.slice(0, 45), ...back.slice().reverse(), ...ring.slice(30)],
      [...ring.slice(0, 75), ring[0]],
      ring.slice(0, 85),
      spiral,
      [...spiral, spiral[0]],
    ]) {
      for (const target of [guide, undefined]) {
        const result = scoreCircleQuality(path, target);
        expect(result.acceptable).toBe(false);
        expect(qualityLabel(result.score)).toBe("Unstable");
      }
    }
  });

  it("scores the actual ring, not a circle elsewhere on the page", () => {
    for (const points of [
      circlePoints({ radius: 28 }),
      circlePoints({ radius: 70 }),
      circlePoints().map(({ x, y }) => ({ x: x + 48, y })),
    ]) {
      expect(scoreCircleQuality(points, guide).acceptable).toBe(false);
    }
  });

  it("tolerates pauses, sparse samples and either direction", () => {
    const points = circlePoints({ count: 20 }).reverse();
    const paused = [...Array(80).fill(points[0]), ...points];
    const quality = scoreCircleQuality(paused, guide);
    expect(quality.acceptable).toBe(true);
    expect(quality.score).toBeGreaterThan(0.95);
    expect(quality.score).toBeCloseTo(scoreCircleQuality(points, guide).score);
  });

  it("rejects retracing a partial ring and jumping across the missing arc", () => {
    const arc = circlePoints({ end: Math.PI * 1.5 });
    expect(scoreCircleQuality([...arc, ...arc.slice().reverse()], guide).acceptable).toBe(false);
    expect(scoreCircleQuality([...arc, arc[0]], guide).acceptable).toBe(false);
  });

  it("fails closed on stationary or invalid samples", () => {
    for (const points of [
      Array(20).fill({ x: 240, y: 140 }),
      [...circlePoints(), { x: NaN, y: 0 }],
    ]) {
      expect(scoreCircleQuality(points, guide)).toMatchObject({
        score: 0,
        acceptable: false,
      });
    }
  });
});
