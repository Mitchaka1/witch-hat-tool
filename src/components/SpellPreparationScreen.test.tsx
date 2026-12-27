import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SpellPreparationScreen from "@/components/SpellPreparationScreen";
import { demoSpells } from "@/data/demoSpells";
import { createPreparedSpell, loadGrimoire, saveGrimoire } from "@/lib/grimoireStorage";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const curve = vi.fn();
const bind = () => screen.getByRole("button", { name: "Bind to grimoire" });
const enter = () => screen.getByRole("button", { name: "Enter the arena" });

function trace(radius = 109, finish = "pointerup") {
  const canvas = screen.getByLabelText(/Trace the outer ring for/);
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(15, 30, 260, 260));
  const send = (type: string, angle: number, pointerId = 1) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      clientX: 145 + radius * Math.cos(angle),
      clientY: 160 + radius * Math.sin(angle),
    });
    fireEvent(canvas, Object.assign(event, { pointerId }));
  };
  send("pointerdown", 0);
  for (let step = 1; step < 48; step++) {
    send("pointermove", (Math.PI * 2 * step) / 48);
  }
  send("pointerup", Math.PI, 2);
  send(finish, 0);
}

describe("preparing spells", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      quadraticCurveTo: curve, stroke: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
    window.history.replaceState(null, "", "/prepare");
  });

  it.each([
    ["sand_cage", "Sand Cage"],
    ["not_a_spell", "Flame Shot Seal"],
  ])("opens a library link for %s without binding it", async (id, name) => {
    window.history.replaceState(null, "", `/prepare?spell=${id}`);
    render(<SpellPreparationScreen />);
    expect(await screen.findByLabelText(`Trace the outer ring for ${name}`, {}, { timeout: 6000 })).toBeVisible();
    expect(bind()).toBeDisabled();
    expect(enter()).toBeDisabled();
  });

  it("requires a completed trace for each new page and persists edits before entering", async () => {
    const view = render(<SpellPreparationScreen />);
    expect(enter()).toBeDisabled();
    expect(bind()).toBeDisabled();
    trace(30);
    expect(bind()).toBeDisabled();
    trace(109, "pointercancel");
    expect(bind()).toBeDisabled();
    trace();
    await waitFor(() => expect(bind()).toBeEnabled());
    expect(curve).toHaveBeenCalled();
    fireEvent.click(bind());
    expect(bind()).toBeDisabled();
    expect(loadGrimoire()).toMatchObject([{ spellId: "flame_shot", remainingUses: 4 }]);
    view.unmount();

    render(<SpellPreparationScreen />);
    expect(await screen.findByText("1 page")).toBeVisible();
    fireEvent.click(enter());
    expect(push).toHaveBeenCalledWith("/arena");
    fireEvent.click(screen.getByRole("button", { name: "Remove Flame Shot Seal" }));
    expect(loadGrimoire()).toEqual([]);
    expect(enter()).toBeDisabled();
  });

  it("keeps a lesson page bound in another tab when editing an older draft", async () => {
    const original = createPreparedSpell(demoSpells[0], 0.9);
    const fromLesson = createPreparedSpell(demoSpells[1], 0.85);
    saveGrimoire([original]);
    render(<SpellPreparationScreen />);
    expect(await screen.findByText("1 page", {}, { timeout: 6000 })).toBeVisible();
    saveGrimoire([original, fromLesson]);
    fireEvent.click(enter());
    expect(loadGrimoire()).toEqual([original, fromLesson]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Flame Shot Seal" }));
    expect(loadGrimoire()).toEqual([fromLesson]);
  });

  it("clears the score on reset and when changing recipes", async () => {
    render(<SpellPreparationScreen />);
    trace();
    await waitFor(() => expect(bind()).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Clear trace" }));
    expect(bind()).toBeDisabled();
    trace();
    expect(bind()).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Watershot Seal, 10 ink" }));
    expect(bind()).toBeDisabled();
    expect(screen.getByLabelText("Trace the outer ring for Watershot Seal")).toBeVisible();
  });

  it("keeps an accepted ring until the player asks to redraw it", async () => {
    render(<SpellPreparationScreen />);
    trace();
    await waitFor(() => expect(bind()).toBeEnabled());
    trace(20);
    expect(bind()).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Redraw" }));
    expect(bind()).toBeDisabled();
  });

  it("offers all spells and assisted binding with regular ink costs", async () => {
    render(<SpellPreparationScreen />);
    const picker = screen.getByRole("combobox", { name: "Choose a spell" });
    await waitFor(() => expect(picker).toBeEnabled());
    expect(screen.getAllByRole("option")).toHaveLength(8);
    fireEvent.change(picker, { target: { value: "sylph_shoes" } });
    fireEvent.click(screen.getByRole("button", { name: /Assist ring/ }));
    expect(loadGrimoire()).toEqual([]);
    fireEvent.click(bind());
    expect(loadGrimoire()).toMatchObject([{ spellId: "sylph_shoes", preparedQuality: 0.6, preparationInkCost: 18 }]);
    expect(screen.getByText(/Support spells only/)).toBeVisible();
    expect(enter()).toBeEnabled();
  });

  it("respects the remaining ink when opening an expensive recipe directly", async () => {
    saveGrimoire(Array.from({ length: 3 }, (_, i) =>
      createPreparedSpell(demoSpells[4], 0.9, { id: String(i) }),
    ));
    window.history.replaceState(null, "", "/prepare?spell=sand_cage");
    render(<SpellPreparationScreen />);
    expect(await screen.findByText("3 pages")).toBeVisible();
    trace();
    expect(bind()).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove Sand Cage" })[0]);
    expect(bind()).toBeEnabled();
    fireEvent.click(bind());
    expect(loadGrimoire()).toHaveLength(3);
  });
});
