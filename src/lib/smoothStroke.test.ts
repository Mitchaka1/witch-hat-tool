import { expect, test } from "vitest";
import { smoothStroke } from "./smoothStroke";

test("empty ink, repeated taps and short lines keep their endpoints", () => {
  const a = { x: 1, y: 2 };
  const b = { x: 2, y: 3 };
  expect(smoothStroke([])).toEqual([]);
  expect(smoothStroke([a, a, a])).toEqual([a]);
  expect(smoothStroke([a, b, b])).toEqual([a, b]);
});

test("corners, reversals and a closing endpoint survive smoothing", () => {
  const stroke = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 },
    { x: 5, y: 0 }, { x: 0, y: 0 }];
  expect(smoothStroke(stroke)).toEqual(stroke);
});

test("sparse samples on a tall diamond do not collapse its width", () => {
  const points = [{ x: 0, y: -90 }, { x: 40, y: 0 }, { x: 0, y: 90 },
    { x: -40, y: 0 }, { x: 0, y: -90 }];
  const stroke = smoothStroke(points);
  expect(stroke[1].x - stroke[3].x).toBeGreaterThan(76);
});

test("softens jitter without moving straight samples or modifying the input", () => {
  const stroke = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 10, y: 0 },
    { x: 15, y: 2 }, { x: 20, y: 0 }] as const;
  const result = smoothStroke(stroke);
  expect(result[1]).toEqual(stroke[1]);
  expect(result[3]).toEqual({ x: 15, y: 1 });
  expect(stroke[3].y).toBe(2);
  expect(result[0]).not.toBe(stroke[0]);
  expect(smoothStroke([...stroke].reverse()).reverse()).toEqual(result);
});
