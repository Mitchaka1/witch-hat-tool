import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import DrawPage from "@/app/draw/page";
import DrawingIdentifier from "./DrawingIdentifier";

const decoded = new Set<string>();

beforeEach(() => {
  decoded.clear();
  vi.stubGlobal("PointerEvent", MouseEvent);
  vi.stubGlobal("Image", class {
    src = "";
    async decode() {
      decoded.add(this.src);
      if (!/\/(Fire_sigil|Column|Repetition)\.svg$/.test(this.src)) throw new Error("Bad image");
    }
  });
  const context = {
    fillRect: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(), setTransform: vi.fn(), scale: vi.fn(),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    setLineDash: vi.fn(), strokeRect: vi.fn(), rect: vi.fn(), fill: vi.fn(), arc: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const button = (name: string) => screen.getByRole("button", { name });

async function readyCanvas() {
  render(<DrawingIdentifier />);
  await screen.findByRole("button", { name: "Practice Fire sigil" }, { timeout: 6000 });
  const canvas = screen.getByLabelText("Drawing canvas") as HTMLCanvasElement;
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 512, 512));
  return canvas;
}

test.each([
  ["sigil-fire", "Fire", "sigils/Fire_sigil.svg"],
  ["sign-column", "Column", "signs/Column.svg"],
  ["sigil-repetition", "Repetition", "sigils/Repetition.svg"],
  ["sign-repetition", "Repetition", "signs/Repetition.svg"],
])("opens %s as a removable guide, not editable ink", async (symbol, name, file) => {
  render(await DrawPage({ searchParams: Promise.resolve({ symbol }) }));
  const guide = await screen.findByAltText(`Trace ${name}`);
  expect(guide).toHaveAttribute("src", `/vectors/${file}`);
  expect(button("Pen")).toHaveAttribute("aria-pressed", "true");
  expect(button("Clear canvas")).toBeDisabled();
  fireEvent.click(button("End practice"));
  expect(guide).not.toBeInTheDocument();
});

test.each(["sigil-guidance", "sigil-calling", "../not-a-mark", "sign-fire", "sign-crush"])(
  "keeps freehand available for %s",
  async (symbol) => {
    render(await DrawPage({ searchParams: Promise.resolve({ symbol }) }));
    await screen.findByText(/guide unavailable/i, {}, { timeout: 4000 });
    expect(screen.queryByAltText(/^Trace /)).toBeNull();
    expect(button("Pen")).toBeEnabled();
  },
);

test("a failed vector doesn't disable other symbols; all requested files exist", async () => {
  render(<DrawingIdentifier />);
  fireEvent.click(button("Symbols"));
  const insert = await screen.findByRole("button", { name: "Insert Fire sigil" }, { timeout: 6000 });
  expect(decoded.size).toBe(57);
  expect(decoded).not.toContain("/vectors/signs/Region_Sign_Demo.svg");
  const parser = new DOMParser();
  for (const path of decoded) {
    const source = readFileSync(join("public", path), "utf8");
    expect(parser.parseFromString(source, "image/svg+xml").documentElement.localName, path).toBe("svg");
  }
  expect(screen.queryByRole("button", { name: "Insert Crush sign" })).toBeNull();
  fireEvent.click(insert);
  expect(button("Select")).toHaveAttribute("aria-pressed", "true");
  expect(button("Copy")).toBeEnabled();
});

test("ink works on the first gesture, undo restores clear and removes stale selections", async () => {
  render(<StrictMode><DrawingIdentifier /></StrictMode>);
  await screen.findByRole("button", { name: "Practice Fire sigil" }, { timeout: 6000 });
  const canvas = screen.getByLabelText("Drawing canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 512, 512));
  fireEvent.pointerDown(canvas, { clientX: 240, clientY: 200 });
  fireEvent.pointerMove(canvas, { clientX: 250, clientY: 250 });
  fireEvent.pointerUp(canvas, { clientX: 250, clientY: 250 });
  expect(button("Copy")).toBeEnabled();
  fireEvent.click(button("Clear canvas"));
  expect(button("Clear canvas")).toBeDisabled();
  fireEvent.click(button("Undo"));
  expect(button("Clear canvas")).toBeEnabled();
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  expect(button("Copy")).toBeDisabled();
  expect(button("Undo")).toBeDisabled();
});

test("batches coalesced ink into one frame and commits the release endpoint once", async () => {
  const canvas = await readyCanvas();
  const context = canvas.getContext("2d")!;
  const frame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(42);
  expect(screen.getByRole("link", { name: /guided seal practice/i })).toHaveAttribute("href", "/study");
  fireEvent.pointerDown(canvas, { clientX: 220, clientY: 200 });
  fireEvent(canvas, Object.assign(new MouseEvent("pointermove", {
    bubbles: true, clientX: 240, clientY: 220,
  }), { getCoalescedEvents: () => [{ clientX: 240, clientY: 200 }] }));
  fireEvent.pointerMove(canvas, { clientX: 260, clientY: 220 });
  expect(frame).toHaveBeenCalledTimes(1);
  expect(context.stroke).not.toHaveBeenCalled();
  expect(button("Copy")).toBeDisabled();
  expect(button("Undo")).toBeDisabled();
  act(() => frame.mock.calls[0][0](16));
  expect(context.stroke).toHaveBeenCalledTimes(1);
  expect(context.lineTo).toHaveBeenCalledWith(240, 200);
  fireEvent.pointerUp(canvas, { clientX: 260, clientY: 240 });
  expect(context.lineTo).toHaveBeenLastCalledWith(260, 240);
  expect(context.stroke).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("link", { name: /guided seal practice/i })).toBeNull();
  fireEvent.click(button("Undo"));
  expect(button("Clear canvas")).toBeDisabled();
  expect(button("Undo")).toBeDisabled();
});

test("leaving the drawing disc breaks the stroke and locks conflicting tools until release", async () => {
  const canvas = await readyCanvas();
  const context = canvas.getContext("2d")!;
  fireEvent.pointerDown(canvas, { clientX: 130, clientY: 240 });
  expect(button("Eraser")).toBeDisabled();
  fireEvent.pointerMove(canvas, { clientX: 130, clientY: -40 });
  fireEvent.pointerMove(canvas, { clientX: 380, clientY: 220 });
  fireEvent.pointerUp(canvas, { clientX: 380, clientY: 240 });
  expect(context.moveTo).toHaveBeenCalledWith(380, 220);
  expect(context.lineTo).not.toHaveBeenCalledWith(380, 220);
  expect(button("Eraser")).toBeEnabled();
  fireEvent.click(button("Undo"));
  expect(button("Undo")).toBeDisabled();
});

test("cancel, lost capture and undo during a stroke leave the previous tap intact", async () => {
  const canvas = await readyCanvas();
  const tap = { clientX: 220, clientY: 200 };
  fireEvent.pointerDown(canvas, tap);
  fireEvent.pointerUp(canvas, tap);
  const cancel = vi.spyOn(window, "cancelAnimationFrame");
  fireEvent.pointerDown(canvas, tap);
  fireEvent.pointerCancel(canvas);
  expect(cancel).toHaveBeenCalled();
  fireEvent.pointerDown(canvas, tap);
  fireEvent.lostPointerCapture(canvas);
  fireEvent.pointerDown(canvas, tap);
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  fireEvent.pointerUp(canvas, tap);
  fireEvent.click(button("Eraser"));
  fireEvent.pointerDown(canvas, tap);
  fireEvent.pointerCancel(canvas);
  expect(button("Copy")).toBeEnabled();
  fireEvent.click(button("Undo"));
  expect(button("Clear canvas")).toBeDisabled();
  expect(button("Undo")).toBeDisabled();
});

test("symmetric matches prefer upright and old scores disappear before a new stroke commits", async () => {
  const context = document.createElement("canvas").getContext("2d")!;
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  const read = vi.spyOn(context, "getImageData").mockReturnValue({ data: pixels } as ImageData);
  const canvas = await readyCanvas();
  const tap = { clientX: 250, clientY: 200 };
  fireEvent.pointerDown(canvas, tap);
  fireEvent.pointerUp(canvas, tap);
  await screen.findByText(/Choose a match to replace/, {}, { timeout: 4000 });
  expect(screen.getAllByText(/0°$/)).toHaveLength(4);
  read.mockClear();
  fireEvent.pointerDown(canvas, tap);
  expect(screen.queryByText(/Choose a match to replace/)).toBeNull();
  fireEvent.pointerMove(canvas, { clientX: 260, clientY: 220 });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 200)));
  expect(read).not.toHaveBeenCalled();
  fireEvent.pointerCancel(canvas);
});
