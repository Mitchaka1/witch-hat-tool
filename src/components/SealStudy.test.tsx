import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SealStudy from "./SealStudy";
import { demoSpellById } from "@/data/demoSpells";
import { createPreparedSpell, loadGrimoire, saveGrimoire, spentPreparationInk } from "@/lib/grimoireStorage";
import { hasStamp } from "@/lib/lessonProgress";
import { readLessonBookmark, saveLessonBookmark } from "@/lib/lessonBookmark";
import { gridSize } from "@/lib/traceMatch";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const water = demoSpellById.get("watershot")!;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const resume = async () => fireEvent.click(await screen.findByText("Resume lesson", {}, { timeout: 6000 }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("places each mark without a pointer, stamps an assisted ring and charges only at binding", async () => {
  const view = render(<SealStudy spell={water} />);
  expect(button("Place sigil")).toBeDisabled();
  click("Assist: place Water");
  expect(screen.getByRole("heading", { name: "Trace the Column sign" })).toHaveFocus();
  expect(button("Place sign")).toBeDisabled();
  click("Assist: place Column");
  expect(screen.getByRole("heading", { name: "Close the ring" })).toHaveFocus();
  expect(button(/Bind to grimoire/)).toBeDisabled();
  expect(hasStamp("watershot")).toBe(false);
  click(/Assist: close ring/);
  expect(screen.getByRole("status")).toHaveTextContent("60% ring quality");
  expect(hasStamp("watershot")).toBe(true);
  expect(loadGrimoire()).toEqual([]);
  expect(readLessonBookmark("watershot", 2)).toEqual({ step: 2, ring: "assisted" });
  view.unmount();

  render(<SealStudy spell={water} />);
  await resume();
  expect(screen.getByLabelText(/Trace the outer ring/)).toHaveAttribute("aria-disabled", "true");
  await waitFor(() => expect(button(/Bind to grimoire/)).toBeEnabled());
  click(/Bind to grimoire/);
  expect(loadGrimoire()).toMatchObject([{ spellId: "watershot", preparedQuality: 0.6 }]);
  expect(spentPreparationInk(loadGrimoire())).toBe(water.preparationInkCost);
  expect(readLessonBookmark("watershot", 2)).toBeNull();
  expect(screen.getByRole("link", { name: "Open grimoire" })).toHaveFocus();
});

it("resumes only placed marks for this spell and lets the reader discard the bookmark", async () => {
  const view = render(<SealStudy spell={water} />);
  click("Assist: place Water");
  view.unmount();
  expect(readLessonBookmark("wind_wall", 3)).toBeNull();
  const resumed = render(<SealStudy spell={water} />);
  await resume();
  expect(screen.getByLabelText("Trace Column sign")).toBeVisible();
  expect(button("Undo stroke")).toBeDisabled();
  resumed.unmount();
  render(<SealStudy spell={water} />);
  fireEvent.click(await screen.findByText("Discard progress", {}, { timeout: 6000 }));
  expect(screen.getByLabelText("Trace Water sigil")).toBeVisible();
  expect(readLessonBookmark("watershot", 2)).toBeNull();
});

it("does not bypass the ink limit, even for an assisted ring", async () => {
  saveGrimoire(Array.from({ length: 10 }, (_, i) => createPreparedSpell(water, 1, { id: String(i) })));
  saveLessonBookmark("watershot", { step: 2 });
  render(<SealStudy spell={water} />);
  await resume();
  click(/Assist: close ring/);
  expect(button(/Bind to grimoire/)).toBeDisabled();
  fireEvent.click(screen.getByText(/Low ink for binding/));
  fireEvent.click(screen.getAllByRole("button", { name: "Remove Watershot Seal" })[0]);
  expect(button(/Bind to grimoire/)).toBeEnabled();
});

function draw(canvas: HTMLCanvasElement, points: number[][]) {
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 520, 520));
  canvas.setPointerCapture = vi.fn();
  points.forEach(([clientX, clientY], i) => {
    const event = new MouseEvent(!i ? "pointerdown" : i === points.length - 1 ? "pointerup" : "pointermove",
      { bubbles: true, clientX, clientY });
    fireEvent(canvas, Object.assign(event, { pointerId: 1 }));
  });
}

it("keeps an accepted hand-drawn ring locked until Redraw and gives a one-stroke retry hint", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  saveLessonBookmark("watershot", { step: 2 });
  render(<SealStudy spell={water} />);
  await resume();
  const canvas = screen.getByLabelText<HTMLCanvasElement>(/Trace the outer ring/);
  draw(canvas, [[40, 60], [100, 120]]);
  expect(screen.getByRole("status")).toHaveTextContent("Redraw the whole ring in ONE stroke");
  draw(canvas, Array.from({ length: 49 }, (_, i) => {
    const angle = i * Math.PI / 24;
    return [260 + 218 * Math.cos(angle), 260 + 218 * Math.sin(angle)];
  }));
  draw(canvas, [[0, 0], [80, 90]]);
  expect(screen.getByRole("status")).toHaveTextContent("Masterwork");
  expect(button(/Bind to grimoire/)).toBeEnabled();
  expect(readLessonBookmark("watershot", 2)?.ring).toBeGreaterThan(0.9);
  click("Redraw");
  expect(button(/Bind to grimoire/)).toBeDisabled();
  expect(readLessonBookmark("watershot", 2)).toEqual({ step: 2 });
  expect(hasStamp("watershot")).toBe(true);
});

it("removes a striped mistake without undoing a later correct stroke", async () => {
  // A one-pixel guide and a pixel per stroke let the real judge compare their positions.
  const pixels = new Uint8ClampedArray(gridSize ** 2 * 4);
  const stripe = vi.fn();
  const page = {
    clearRect: () => pixels.fill(0), moveTo: (x: number) => { pixels[x * 4 + 3] = 255; },
    setLineDash: stripe, save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(),
    beginPath: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
  };
  const scratch = {
    clearRect: vi.fn(), drawImage: vi.fn(), getImageData: () => ({ data: pixels }),
  };
  pixels[100 * 4 + 3] = 255;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return (this.width === gridSize ? scratch : page) as unknown as CanvasRenderingContext2D;
  });
  vi.stubGlobal("Image", class {
    onload?: () => void;
    set src(_path: string) { this.onload?.(); }
  });
  render(<SealStudy spell={water} />);
  const canvas = screen.getByLabelText<HTMLCanvasElement>("Trace Water sigil");
  draw(canvas, [[10, 90], [10, 120]]);
  draw(canvas, [[100, 90], [100, 120]]);
  expect(screen.getByRole("status")).toHaveTextContent("Coverage 100% · Accuracy 50%");
  expect(button("Place sigil")).toBeDisabled();
  expect(stripe).toHaveBeenCalled();
  click("Remove striped stroke");
  expect(screen.getByRole("status")).toHaveTextContent("Coverage 100% · Accuracy 100%");
  expect(button("Place sigil")).toBeEnabled();
});
