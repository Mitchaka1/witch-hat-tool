import { afterEach, expect, it, vi } from "vitest";
import { hasStamp, recordLesson, stampPrefix } from "./lessonProgress";
import { GRIMOIRE_STORAGE_KEY } from "./grimoireStorage";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it("stamps practice independently of binding and verifies the saved value", () => {
  localStorage.setItem(stampPrefix + "watershot", "broken");
  expect(hasStamp("watershot")).toBe(false);
  recordLesson("watershot");
  recordLesson("watershot");
  expect(hasStamp("watershot")).toBe(true);
  expect(hasStamp("wind_wall")).toBe(false);
  expect(localStorage.getItem(GRIMOIRE_STORAGE_KEY)).toBeNull();
});

it("keeps a stamp for this session if storage is blocked", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("Unavailable"); });
  recordLesson("sand_cage");
  expect(hasStamp("sand_cage")).toBe(true);
  expect(hasStamp("light_beam")).toBe(false);
});
