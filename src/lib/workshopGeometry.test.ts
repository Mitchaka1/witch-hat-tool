import { describe, expect, it } from "vitest";
import { fitWorkshopRing, inkBelongsToRing, insideRing, replacementInk, ringRecovery } from "./workshopGeometry";

function ring(steps = 80, end = Math.PI * 2) {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = end * index / steps;
    return { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) };
  });
}

describe("Workshop rings", () => {
  it("fits sparse, reversed and unevenly sampled versions of the same stroke", () => {
    const sparse = ring(10);
    const uneven = sparse.flatMap((p, i) => {
      const q = sparse[i + 1];
      if (!q || i > 4) return [p];
      return Array.from({ length: 30 }, (_, j) => ({
        x: p.x + (q.x - p.x) * j / 30,
        y: p.y + (q.y - p.y) * j / 30,
      }));
    });
    const fit = fitWorkshopRing(sparse, 16);
    expect(fit).toMatchObject({ closed: true, sealed: true });
    const slow = fitWorkshopRing([...Array(50).fill(uneven[0]), ...uneven].reverse(), 16);
    expect(slow).toMatchObject({ closed: true, radius: fit?.radius });
    expect(slow?.perfection).toBeCloseTo(fit!.perfection, 4);
  });

  it("keeps an open preview when the round end caps no longer meet", () => {
    expect(fitWorkshopRing(ring(80, 2 * Math.PI - 0.1), 16)?.closed).toBe(true);
    const preview = fitWorkshopRing(ring(80, 2 * Math.PI - 0.25), 16);
    expect(preview).toMatchObject({ closed: false, sealed: false });
    expect(preview?.radius).toBeCloseTo(100, 1);
  });

  it("recognizes a near-ring and either direction of a gap patch without sealing them", () => {
    const points = ring(70, Math.PI * 350 / 180);
    const arc = { tool: "pen" as const, points };
    const gap = [points[0], points.at(-1)!];
    expect(ringRecovery([arc], 16, 28)).toBe("open");
    expect(ringRecovery([arc, { ...arc, points: gap }], 16, 28)).toBe("patched");
    expect(ringRecovery([arc, { ...arc, points: gap.toReversed() }], 16, 28)).toBe("patched");
    expect(ringRecovery([arc, { ...arc, points: [{ x: 0, y: 0 }] }], 16, 28)).toBeNull();
    expect(ringRecovery([arc], 16, 110)).toBeNull();
    expect(ringRecovery([{ ...arc, points: ring() }], 16, 28)).toBeNull();
    expect(ringRecovery([{ ...arc, points: ring(20, Math.PI) }], 16, 28)).toBeNull();
    expect(ringRecovery([{ ...arc, tool: "eraser" }], 16, 28)).toBeNull();
  });

  it("rejects jumps, retraced arcs, extra laps and stationary input", () => {
    const loop = ring();
    const arc = loop.slice(0, 61);
    for (const stroke of [
      [...arc, loop[0]],
      [...arc, ...arc.slice().reverse()],
      [...loop, ...loop],
      [...loop.slice(0, 30), ...loop.slice(49)],
    ]) {
      expect(fitWorkshopRing(stroke, 16)).toMatchObject({ closed: false, sealed: false });
    }
    expect(fitWorkshopRing(Array(50).fill(loop[0]), 16)).toBeNull();
    expect(fitWorkshopRing([...loop, { x: NaN, y: 2 }], 16)).toBeNull();
  });
});

const pen = (...points: [number, number][]) => ({
  tool: "pen" as const, points: points.map(([x, y]) => ({ x, y })),
});

describe("Workshop ink membership", () => {
  const boundary = ring();
  it("counts enclosed ink, crossing segments and just-touching round caps", () => {
    expect(inkBelongsToRing([pen([0, 0]), pen([40, 20])], boundary, 18, 16)).toBe(true);
    expect(inkBelongsToRing([pen([200, 0], [-140, 0])], boundary, 18, 16)).toBe(true);
    expect(inkBelongsToRing([pen([117, 0])], boundary, 18, 16)).toBe(true);
    expect(inkBelongsToRing([pen([117.1, 0])], boundary, 18, 16)).toBe(false);
    expect(inkBelongsToRing([pen([110, 0])], boundary, 5, 5)).toBe(false);
  });

  it("uses the drawn outline, including dents and segment interiors", () => {
    const outline = pen([-100, -100], [100, -100], [40, 0], [100, 100], [-100, 100], [-100, -100]).points;
    expect(insideRing({ x: 75, y: 0 }, outline)).toBe(false);
    expect(inkBelongsToRing([pen([75, 0])], outline, 18, 16)).toBe(false);
    expect(inkBelongsToRing([pen([-116, -30], [-116, 20])], outline, 18, 16)).toBe(true);
  });

  it("does not connect disconnected marks through their center or an eraser", () => {
    const left = pen([-140, 0]), right = pen([140, 0]);
    expect(inkBelongsToRing([left, right], boundary, 18, 16)).toBe(false);
    const eraser = { ...pen([0, 0], [140, 0]), tool: "eraser" as const };
    expect(inkBelongsToRing([pen([0, 0]), eraser, right], boundary, 18, 16)).toBe(false);
    expect(inkBelongsToRing([pen(), eraser], boundary, 18, 16)).toBe(false);
  });

  it("follows a chain of touching strokes in either drawing order", () => {
    const marks = [pen([180, 0]), pen([140, 0], [170, 0]), pen([105, 0], [130, 0])];
    expect(inkBelongsToRing(marks, boundary, 18, 16)).toBe(true);
    expect(inkBelongsToRing(marks.reverse(), boundary, 18, 16)).toBe(true);
  });

  it("uses rotated, scaled replacement ink, not the blank part of its box", () => {
    const mask = new Uint8Array(25);
    mask.fill(1, 10, 15);
    function belongs(size: number, rotation: number) {
      const { marks, penWidth } = replacementInk(mask, { x: 135, y: 0 }, size, rotation);
      return inkBelongsToRing(marks, boundary, penWidth, 16);
    }
    expect(belongs(70, 0)).toBe(true);
    expect(belongs(70, 90)).toBe(false);
    expect(belongs(35, 0)).toBe(false);
  });
});
