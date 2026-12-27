import { expect, it } from "vitest";
import { gridSize, inkMask, makeTraceJudge } from "./traceMatch";

function line(y: number, from = 10, to = 150) {
  const pixels = new Uint8ClampedArray(gridSize ** 2 * 4);
  for (let x = from; x < to; x++) pixels[(y * gridSize + x) * 4 + 3] = 255;
  return inkMask(pixels);
}

it("accepts a slightly shaky trace but not a fragment, blank, or a filled page", () => {
  const judge = makeTraceJudge(line(36));
  expect(judge(line(40)).acceptable).toBe(true);
  expect(judge(line(45)).acceptable).toBe(false);
  expect(judge(line(36, 10, 70)).acceptable).toBe(false);
  expect(judge(line(36).fill(0)).acceptable).toBe(false);
  expect(judge(line(36).fill(1)).acceptable).toBe(false);
});

it("rejects empty references and does not wrap strokes across page edges", () => {
  expect(makeTraceJudge(line(0).fill(0))(line(0)).acceptable).toBe(false);
  expect(makeTraceJudge(line(25, 155, 160))(line(26, 0, 5)).coverage).toBe(0);
});
