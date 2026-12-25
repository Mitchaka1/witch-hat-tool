import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import { createPreparedSpell, saveGrimoire, GRIMOIRE_STORAGE_KEY } from "@/lib/grimoireStorage";
import ArenaGame from "./ArenaGame";

afterEach(() => {
  localStorage.removeItem(GRIMOIRE_STORAGE_KEY);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("queues the entry click, freezes on blur and restores charges on restart", () => {
  vi.useFakeTimers();
  let frame: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  saveGrimoire([createPreparedSpell(demoSpells[0], 1, { id: "a", now: 1 })]);
  render(<ArenaGame />);
  act(() => {
    vi.advanceTimersByTime(1);
  });
  const stage = screen.getByLabelText("Ink Grimoire Arena combat stage");
  vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 960, 540));
  const page = screen.getByRole("button", { name: "Select Flame Shot Seal" });
  fireEvent.click(stage, { clientX: 780, clientY: 430 });
  expect(page).toHaveTextContent("4 uses");
  act(() => frame(100));
  act(() => frame(3100));
  expect(page).toHaveTextContent("3 uses");

  fireEvent.blur(window);
  expect(screen.getByText("Duel paused")).toBeVisible();
  fireEvent.keyDown(window, { key: "f" });
  act(() => frame(13000));
  expect(page).toHaveTextContent("3 uses");
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.keyDown(window, { key: "f" });
  expect(page).toHaveTextContent("2 uses");
  fireEvent.click(screen.getByRole("button", { name: "Restart" }));
  expect(page).toHaveTextContent("4 uses");
});
