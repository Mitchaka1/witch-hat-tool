import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import { createPreparedSpell, saveGrimoire, GRIMOIRE_STORAGE_KEY } from "@/lib/grimoireStorage";
import ArenaGame from "./ArenaGame";
import * as combat from "./arenaCombat";

afterEach(() => {
  localStorage.removeItem(GRIMOIRE_STORAGE_KEY);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderDuel(spellIndex = 0) {
  vi.useFakeTimers();
  let frame: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  saveGrimoire([createPreparedSpell(demoSpells[spellIndex], 1, { id: "a", now: 1 })]);
  render(<ArenaGame />);
  act(() => {
    vi.advanceTimersByTime(1);
  });
  const stage = screen.getByLabelText("Ink Grimoire Arena combat stage");
  vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 960, 540));
  return { stage, tick: (now: number) => act(() => frame(now)) };
}

it("queues the entry click, freezes on blur and restores charges on restart", () => {
  const { stage, tick } = renderDuel();
  const page = screen.getByRole("button", { name: "Select Flame Shot Seal" });
  fireEvent.click(stage, { clientX: 780, clientY: 430 });
  expect(page).toHaveTextContent("4 uses");
  tick(100);
  tick(3100);
  expect(page).toHaveTextContent("3 uses");

  fireEvent.blur(window);
  expect(screen.getByText("Duel paused")).toBeVisible();
  fireEvent.keyDown(window, { key: "f" });
  tick(13000);
  expect(page).toHaveTextContent("3 uses");
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.keyDown(window, { key: "f" });
  expect(page).toHaveTextContent("2 uses");
  fireEvent.click(screen.getByRole("button", { name: "Restart" }));
  expect(page).toHaveTextContent("4 uses");
});

it("returns Space to jumping after restart and resume without hijacking focused buttons", () => {
  const { stage, tick } = renderDuel();
  const restart = screen.getByRole("button", { name: "Restart" });
  restart.focus();
  expect(fireEvent.keyDown(restart, { key: " " })).toBe(true);
  fireEvent.click(restart);
  expect(stage).toHaveFocus();
  tick(0);
  tick(3000);
  expect(fireEvent.keyDown(stage, { key: " " })).toBe(false);
  fireEvent.keyUp(stage, { key: " " });

  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  const resume = screen.getByRole("button", { name: "Resume duel" });
  resume.focus();
  fireEvent.click(resume);
  expect(stage).toHaveFocus();
});

it("auto-aims F despite a hovering mouse and still aims a click at the pointer", () => {
  vi.stubGlobal("PointerEvent", class extends MouseEvent { pointerType = "mouse"; });
  const { stage, tick } = renderDuel(6);
  const rival = screen.getByRole("meter", { name: "Rival Scribe health" });
  const sky = { clientX: 420, clientY: 60 };
  fireEvent.pointerMove(stage, sky);
  fireEvent.keyDown(window, { key: "f" });
  tick(0);
  tick(3000);
  expect(rival).toHaveAttribute("aria-valuenow", "87");
  fireEvent.click(stage, sky);
  expect(rival).toHaveAttribute("aria-valuenow", "87");
  expect(screen.getByRole("button", { name: "Select Light Beam" })).toHaveTextContent("Spent");
});

it.each(["Enter", " "])("releases movement button %j independently of other held keys", (key) => {
  const advance = vi.spyOn(combat, "advanceFrame");
  const { tick } = renderDuel();
  const right = screen.getByRole("button", { name: "Right" });
  right.focus();
  fireEvent.keyDown(right, { key: "a" });
  fireEvent.keyDown(right, { key });
  tick(0);
  expect(advance.mock.lastCall?.[2]).toEqual(new Set(["left", "right"]));
  fireEvent.keyUp(right, { key });
  tick(16);
  expect(advance.mock.lastCall?.[2]).toEqual(new Set(["left"]));
  fireEvent.keyUp(right, { key: "a" });
  tick(32);
  expect(advance.mock.lastCall?.[2]).toEqual(new Set());
});
