import { expect, it } from "vitest";
import { inkDistance } from "./inkDistance";

it("matches rounded, capped distance to the nearest ink pixel, including corners and gaps", () => {
  const size = 24;
  const limit = 5;
  const points = [[0, 0], [7, 3], [6, 14], [13, 12], [18, 9], [23, 23], [22, 23]];
  const pixels = new Uint8Array(size * size);
  const empty = inkDistance(pixels, size, limit);
  expect(empty.every((value) => value === limit)).toBe(true);
  for (const [x, y] of points) pixels[y * size + x] = 1;
  const expected = pixels.map((_, i) =>
    Math.round(Math.min(limit, ...points.map(([x, y]) =>
      Math.hypot(x - i % size, y - Math.floor(i / size)),
    ))),
  );
  expect(inkDistance(pixels, size, limit)).toEqual(expected);
});
