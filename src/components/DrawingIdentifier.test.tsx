import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StrictMode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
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
    fillRect: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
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
  const insert = await screen.findByRole("button", { name: "Insert Fire sigil" });
  expect(decoded.size).toBe(58);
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
  await screen.findByRole("button", { name: "Practice Fire sigil" });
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
