import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SpellTraceCanvas from "@/components/SpellTraceCanvas";
import { demoSpells } from "@/data/demoSpells";

afterEach(() => vi.restoreAllMocks());

it("replaces only the default width limits when embedded in study", () => {
  const props = { spell: demoSpells[0], onQualityChange: vi.fn() };
  const view = render(<SpellTraceCanvas {...props} />);
  const canvas = screen.getByLabelText(/Trace the outer ring/);
  expect(canvas.parentElement?.className).toContain("lg:max-w-");
  view.rerender(<SpellTraceCanvas {...props} className="max-w-md" />);
  expect(canvas.parentElement).toHaveClass(
    "relative mx-auto aspect-square w-full shrink-0 select-none max-w-md",
    { exact: true },
  );
  expect(canvas).toHaveAttribute("aria-describedby", "trace-feedback");
});

it.each(["pen", "touch"])("scores batched %s movement and draws the release point", (pointerType) => {
  const context = {
    clearRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(), stroke: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const frame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(42);
  const cancel = vi.spyOn(window, "cancelAnimationFrame");
  const change = vi.fn();
  render(<SpellTraceCanvas spell={demoSpells[0]} onQualityChange={change} />);
  const canvas = screen.getByLabelText(/Trace the outer ring/);
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 260, 260));

  function sample(step: number, type = "pointermove") {
    const angle = step * Math.PI / 12;
    return Object.assign(new MouseEvent(type, {
      bubbles: true,
      clientX: 140 + 109 * Math.cos(angle),
      clientY: 150 + 109 * Math.sin(angle),
    }), { pointerType, pointerId: 7 });
  }
  fireEvent(canvas, sample(0, "pointerdown"));
  for (const end of [11, 22]) {
    fireEvent(canvas, Object.assign(sample(end), {
      getCoalescedEvents: () => Array.from({ length: 11 }, (_, i) => sample(end - 10 + i)),
    }));
  }
  expect(frame).toHaveBeenCalledTimes(1);
  fireEvent(canvas, sample(0, "pointerup"));
  expect(cancel).toHaveBeenCalledWith(42);
  expect(context.lineTo).toHaveBeenLastCalledWith(478, 260);
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ acceptable: true, closure: 1 }));
});
