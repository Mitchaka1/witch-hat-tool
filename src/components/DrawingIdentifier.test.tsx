import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import DrawPage from "@/app/draw/page";
import { workshopDraftKey } from "@/lib/workshopDraft";
import DrawingIdentifier from "./DrawingIdentifier";

const decoded = new Set<string>();
let captured: HTMLCanvasElement | undefined;

// Exercise the Workshop capture contract independently of the export card.
vi.mock("./SpellExport", () => ({
  default: ({ disabled, capture }: { disabled: boolean; capture: () => HTMLCanvasElement }) => (
    <button disabled={disabled} onClick={() => { captured = capture(); }}>Export spell</button>
  ),
}));

beforeEach(() => {
  localStorage.clear();
  captured = undefined;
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
  cleanup();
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

function draw(canvas: HTMLElement, points: { clientX: number; clientY: number }[]) {
  fireEvent.pointerDown(canvas, points[0]);
  for (const point of points.slice(1, -1)) fireEvent.pointerMove(canvas, point);
  fireEvent.pointerUp(canvas, points.at(-1));
}

function loop(degrees: number) {
  return Array.from({ length: 49 }, (_, i) => {
    const angle = Math.PI * degrees * i / (180 * 48);
    return { clientX: 256 + 210 * Math.cos(angle), clientY: 256 + 210 * Math.sin(angle) };
  });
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

test("taps and single straight lines wait for a distinguishing stroke", async () => {
  const canvas = await readyCanvas();
  const tap = { clientX: 250, clientY: 200 };
  draw(canvas, [tap]);
  expect(await screen.findByText(/Add a bend/)).toBeVisible();
  draw(canvas, [tap, { clientX: 300, clientY: 250 }]);
  expect(await screen.findByText(/Add a bend/)).toBeVisible();
  expect(screen.queryByText(/Shape similarity/)).toBeNull();
});

function mockIdenticalOutlines() {
  const context = document.createElement("canvas").getContext("2d")!;
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  pixels.fill(255);
  for (let i = 8; i < 56; i++) {
    const offset = (i * 64 + i) * 4;
    pixels.fill(0, offset, offset + 3);
  }
  return vi.spyOn(context, "getImageData").mockReturnValue({ data: pixels } as ImageData);
}

test("symmetric matches prefer upright and old scores disappear before a new stroke commits", async () => {
  const read = mockIdenticalOutlines();
  const canvas = await readyCanvas();
  const tap = { clientX: 250, clientY: 200 };
  draw(canvas, [tap, { clientX: 290, clientY: 240 }, { clientX: 250, clientY: 240 }]);
  await screen.findByText(/Same drawing, two meanings/, {}, { timeout: 4000 });
  expect(screen.getAllByText(/0°$/)).toHaveLength(4);
  read.mockClear();
  fireEvent.pointerDown(canvas, tap);
  expect(screen.queryByText(/Same drawing, two meanings/)).toBeNull();
  fireEvent.pointerMove(canvas, { clientX: 260, clientY: 220 });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 200)));
  expect(read).not.toHaveBeenCalled();
  fireEvent.pointerCancel(canvas);
});

test("saves only committed art; a linked guide never replaces the main sketch", async () => {
  const first = render(<StrictMode><DrawingIdentifier /></StrictMode>);
  const canvas = screen.getByLabelText("Drawing canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 512, 512));
  draw(canvas, loop(360));
  await waitFor(() => expect(localStorage.getItem(workshopDraftKey)).not.toBeNull());
  const saved = localStorage.getItem(workshopDraftKey)!;
  expect(JSON.parse(saved).circles).toHaveLength(1);
  fireEvent.click(button("Eraser"));
  fireEvent.pointerDown(canvas, loop(360)[0]);
  expect(localStorage.getItem(workshopDraftKey)).toBe(saved);
  fireEvent.pointerCancel(canvas);
  first.unmount();

  const linked = render(<DrawingIdentifier initialPractice="sigil-fire" />);
  expect(screen.getByAltText("Trace Fire")).toBeVisible();
  expect(screen.queryByText("Restore draft")).toBeNull();
  const practice = screen.getByLabelText("Drawing canvas");
  vi.spyOn(practice, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 512, 512));
  draw(practice, loop(350));
  expect(screen.queryByText(/Almost a ring/)).toBeNull();
  fireEvent.click(button("Hide guide"));
  await waitFor(() => expect(localStorage.getItem(workshopDraftKey + ":sigil-fire")).toContain('"guideVisible":false'));
  expect(localStorage.getItem(workshopDraftKey)).toBe(saved);
  linked.unmount();

  const revisit = render(<DrawingIdentifier initialPractice="sigil-fire" />);
  await waitFor(() => expect(button("Restore draft")).toBeEnabled(), { timeout: 4000 });
  fireEvent.click(button("Restore draft"));
  expect(button("Show guide")).toBeEnabled();
  expect(button("Clear canvas")).toBeEnabled();
  revisit.unmount();

  const main = render(<DrawingIdentifier />);
  await waitFor(() => expect(button("Pen")).toBeDisabled());
  expect(localStorage.getItem(workshopDraftKey)).toBe(saved);
  await waitFor(() => expect(button("Restore draft")).toBeEnabled(), { timeout: 4000 });
  fireEvent.click(button("Restore draft"));
  expect(button("Clear canvas")).toBeEnabled();
  expect(button("Undo")).toBeDisabled();
  expect(JSON.parse(localStorage.getItem(workshopDraftKey)!).circles).toHaveLength(1);
  main.unmount();
  render(<DrawingIdentifier />);
  fireEvent.click(await screen.findByRole("button", { name: "Discard draft" }));
  await waitFor(() => expect(localStorage.getItem(workshopDraftKey)).toBeNull());
  expect(button("Clear canvas")).toBeDisabled();
  expect(localStorage.getItem(workshopDraftKey + ":sigil-fire")).not.toBeNull();
});

test("a corrupt draft can be discarded, and unavailable storage never blocks drawing", async () => {
  localStorage.setItem(workshopDraftKey, "{");
  render(<DrawingIdentifier />);
  await waitFor(() => expect(button("Restore draft")).toBeEnabled(), { timeout: 4000 });
  fireEvent.click(button("Restore draft"));
  expect(screen.getByText(/Could not restore/)).toBeVisible();
  expect(localStorage.getItem(workshopDraftKey)).toBe("{");
  fireEvent.click(button("Discard draft"));
  await waitFor(() => expect(localStorage.getItem(workshopDraftKey)).toBeNull());
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("quota"); });
  const canvas = screen.getByLabelText("Drawing canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 512, 512));
  draw(canvas, loop(360));
  expect(await screen.findByRole("alert")).toHaveTextContent("Draft not saved");
  expect(button("Export spell")).toBeEnabled();
});

test("a stale tab cannot overwrite or delete a newer draft", async () => {
  const canvas = await readyCanvas();
  draw(canvas, loop(360));
  await waitFor(() => expect(localStorage.getItem(workshopDraftKey)).not.toBeNull());
  localStorage.setItem(workshopDraftKey, "other tab");
  fireEvent.click(button("Clear canvas"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/another tab/);
  expect(localStorage.getItem(workshopDraftKey)).toBe("other tab");
});

test("undo after snapping restores practice, including a deliberately hidden guide", async () => {
  mockIdenticalOutlines();
  const canvas = await readyCanvas();
  fireEvent.click(button("Practice Fire sigil"));
  fireEvent.click(button("Hide guide"));
  draw(canvas, [{ clientX: 250, clientY: 200 }, { clientX: 270, clientY: 220 }, { clientX: 245, clientY: 220 }]);
  await screen.findByText(/Same drawing, two meanings/, {}, { timeout: 6000 });
  fireEvent.click(screen.getByText("Fire"));
  expect(screen.queryByRole("button", { name: "End practice" })).toBeNull();
  fireEvent.click(button("Undo"));
  expect(button("Show guide")).toBeVisible();
  fireEvent.click(button("Show guide"));
  expect(screen.getByAltText("Trace Fire")).toBeVisible();
  expect(screen.queryByText(/Almost a ring/)).toBeNull();
});

test("an open arc and a patched gap get recovery guidance, not a seal", async () => {
  const canvas = await readyCanvas();
  const arc = loop(350);
  draw(canvas, arc);
  expect(screen.getByRole("status")).toHaveTextContent(/Almost a ring.*Undo/);
  draw(canvas, [arc.at(-1)!, arc[0]]);
  expect(screen.getByRole("status")).toHaveTextContent(/patch.*Undo twice/);
  fireEvent.click(button("Undo"));
  expect(screen.getByRole("status")).toHaveTextContent(/Almost a ring/);
  fireEvent.click(button("Undo"));
  draw(canvas, loop(360));
  expect(screen.getByRole("status")).toHaveTextContent(/Spell circle sealed/);
});

test("leaves browser zoom shortcuts and modified wheel events native", async () => {
  const canvas = await readyCanvas();
  for (const key of ["+", "=", "-", "0"]) {
    expect(fireEvent.keyDown(window, { key, ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(window, { key, metaKey: true })).toBe(true);
  }
  expect(fireEvent.wheel(canvas, { ctrlKey: true, deltaY: -1, cancelable: true })).toBe(true);
  expect(screen.getByLabelText("Canvas zoom")).toHaveValue("1");
  fireEvent.click(button("Zoom in"));
  expect(screen.getByLabelText("Canvas zoom")).toHaveValue("1.1");
});

test("captures transparent full-resolution ink, a ring and a rotated vector without chrome", async () => {
  const canvas = await readyCanvas();
  const ctx = canvas.getContext("2d")!;
  expect(button("Export spell")).toBeDisabled();
  draw(canvas, loop(360));
  fireEvent.pointerDown(canvas, { clientX: 135, clientY: 131 });
  expect(button("Export spell")).toBeDisabled();
  fireEvent.pointerUp(canvas, { clientX: 182, clientY: 166 });
  fireEvent.click(button("Symbols"));
  fireEvent.click(button("Insert Fire sigil"));
  fireEvent.change(screen.getByRole("slider", { name: /Rotation/ }), { target: { value: "90" } });
  fireEvent.click(button("Zoom in"));
  await waitFor(() => expect(button("Export spell")).toBeEnabled());
  vi.clearAllMocks();
  fireEvent.click(button("Export spell"));
  expect(captured).not.toBe(canvas);
  expect(captured).toMatchObject({ width: 2048, height: 2048 });
  expect(canvas.getContext).toHaveBeenCalledWith("2d", { alpha: true });
  expect(ctx.setTransform).toHaveBeenCalledWith(4, 0, 0, 4, 0, 0);
  expect(ctx.moveTo).toHaveBeenCalledWith(135, 131);
  expect(ctx.stroke).toHaveBeenCalledTimes(2);
  expect(ctx.strokeStyle).toBe("#181826");
  expect(ctx.shadowBlur).toBe(0);
  expect(ctx.rotate).toHaveBeenCalledWith(Math.PI / 2);
  expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  expect(ctx.fillRect).not.toHaveBeenCalled();
  expect(ctx.arc).not.toHaveBeenCalled();
  expect(ctx.strokeRect).not.toHaveBeenCalled();
});
