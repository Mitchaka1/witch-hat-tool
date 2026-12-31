import { expect, test } from "vitest";
import { axisAngles, sketchVariants } from "./sketchVariants";
import type { Mark } from "./workshopDraft";

function wave(amplitude: number): Mark {
  return {
    tool: "pen",
    points: Array.from({ length: 21 }, (_, x) => ({ x, y: amplitude * Math.sin(x * Math.PI / 20) })),
  };
}

test("tries two straightness levels independently without moving pen lifts or editing ink", () => {
  const stroke = wave(2.5);
  const dot: Mark = { tool: "pen", points: [{ x: 25, y: 10 }] };
  const ink = [stroke, dot, wave(0.4)];
  const before = structuredClone(ink);
  const variants = sketchVariants(ink);
  expect(variants.map(marks => marks.map(mark => mark.points.length))).toEqual([[2, 1, 2], [3, 1, 2]]);
  for (const marks of variants) {
    expect(marks[0].points[0]).toEqual(stroke.points[0]);
    expect(marks[0].points.at(-1)).toEqual(stroke.points.at(-1));
    expect(marks[1]).toEqual(dot);
  }
  expect(ink).toEqual(before);
});

test("skips duplicates, sparse marks, erasures and very long strokes", () => {
  const line = wave(0.25);
  expect(sketchVariants([line])).toHaveLength(1);
  expect(sketchVariants([
    { ...line, points: line.points.slice(0, 3) },
    { ...line, tool: "eraser" },
    { ...line, points: Array(100).fill(line.points).flat() },
  ])).toEqual([]);
});

test("does not collapse a loop into a line or discard a backtrack", () => {
  const loop: Mark = {
    tool: "pen",
    points: Array.from({ length: 41 }, (_, i) => ({
      x: Math.cos(i * Math.PI / 20), y: Math.sin(i * Math.PI / 20) / 4,
    })),
  };
  const backtrack: Mark = {
    tool: "pen",
    points: Array.from({ length: 31 }, (_, i) => ({ x: i <= 20 ? i : 40 - i, y: 0 })),
  };
  const sketches = sketchVariants([loop, backtrack]);
  expect(sketches.length).toBeGreaterThan(0);
  for (const [ring, turn] of sketches) {
    expect(ring.points.length).toBeGreaterThanOrEqual(4);
    expect(ring.points.at(-1)).toEqual(loop.points.at(-1));
    expect(Math.max(...turn.points.map(p => p.x))).toBeGreaterThan(18);
  }
});

test("edges agree on the same axis despite a turn, scaling and translation", () => {
  const a = Math.PI / 6;
  const corner: Mark = {
    tool: "pen",
    points: [[0, 0], [10, 0], [10, -7]].map(([x, y]) => ({
      x: 230 + 14 * (x * Math.cos(a) - y * Math.sin(a)),
      y: 80 + 14 * (x * Math.sin(a) + y * Math.cos(a)),
    })),
  };
  expect(axisAngles([corner])).toEqual([30, 120, 210, 300]);
  const moved = wave(2.5).points.map(({ x, y }) => ({ x: 230 + y / 5, y: 80 - x / 5 }));
  expect(sketchVariants([{ tool: "pen", points: moved }]).map(([mark]) => mark.points.length)).toEqual([2, 3]);
});
