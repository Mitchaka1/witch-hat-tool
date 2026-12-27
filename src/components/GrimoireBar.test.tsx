import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import GrimoireBar from "@/components/GrimoireBar";
import { createPreparedSpell } from "@/lib/grimoireStorage";

describe("GrimoireBar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps the selected page visible when rotation narrows the strip", () => {
    let resize: () => void;
    const disconnect = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { resize = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    const pages = demoSpells.slice(0, 3).map((spell) => createPreparedSpell(spell, 1));
    const { unmount } = render(
      <GrimoireBar pages={pages} selectedIndex={2} onSelect={vi.fn()} />,
    );
    const strip = screen.getByRole("group", { name: "Grimoire pages" });
    const selected = screen.getByRole("button", { pressed: true });
    vi.spyOn(strip, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 46));
    vi.spyOn(selected, "getBoundingClientRect").mockReturnValue(new DOMRect(300, 0, 150, 46));
    resize!();
    expect(strip.scrollLeft).toBe(275);
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it("shows charges and allows direct page selection", () => {
    const pages = [
      createPreparedSpell(demoSpells[0], 0.8, { id: "a", now: 1 }),
      createPreparedSpell(demoSpells[1], 0.9, { id: "b", now: 2 }),
    ];
    const onSelect = vi.fn();

    render(
      <GrimoireBar
        pages={pages}
        selectedIndex={0}
        onSelect={onSelect}
      />,
    );

    expect(screen.getAllByText(/4 uses/i)).toHaveLength(2);
    fireEvent.click(
      screen.getByRole("button", { name: /Select Watershot Seal/i }),
    );
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it("marks an exhausted page without hiding it", () => {
    const exhausted = {
      ...createPreparedSpell(demoSpells[7], 0.7, { id: "a", now: 1 }),
      remainingUses: 0,
    };

    render(
      <GrimoireBar
        pages={[exhausted]}
        selectedIndex={0}
        onSelect={() => undefined}
      />,
    );

    expect(screen.getByText("Spent")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Select Pyreball Seal/i }),
    ).toBeEnabled();
  });
});
