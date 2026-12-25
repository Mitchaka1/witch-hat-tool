import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SpellFormula from "@/components/SpellFormula";
import { demoSpells } from "@/data/demoSpells";

describe("SpellFormula", () => {
  it("credits the library and distinguishes the boundary from standalone signs", () => {
    render(<SpellFormula spell={demoSpells[0]} />);

    expect(screen.queryByText(/public alias|cinder lance/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Source library" }))
      .toHaveAttribute("href", demoSpells[0].librarySourceUrl);
    expect(screen.getByText("Fire")).toBeInTheDocument();
    expect(screen.getByText("Column")).toBeInTheDocument();
    expect(screen.getByText("Region boundary")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /region/i })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Fire supplies the flame, Column drives it forward/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Fire sigil reference" }),
    ).toHaveAttribute("src", expect.stringContaining("Fire_sigil.svg"));
  });

  it("shows the orientation used for Sand Cage", () => {
    render(<SpellFormula spell={demoSpells[4]} compact />);
    expect(screen.getByText("Inverted Crush")).toBeInTheDocument();
    expect(screen.getByText("Earth")).toBeInTheDocument();
  });
});
