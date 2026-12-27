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
      screen.getByText(/one long Column carries the flame forward/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Fire sigil reference" }),
    ).toHaveAttribute("src", expect.stringContaining("Fire_sigil.svg"));
  });

  it("shows the orientation used for Sand Cage", () => {
    render(<SpellFormula spell={demoSpells[4]} compact />);
    expect(screen.getByText("Crush")).toBeInTheDocument();
    expect(screen.getByText(/sources disagree on inversion/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Practice this seal" })).toHaveAttribute("href", "/study?spell=sand_cage");
    expect(screen.getByText("Earth")).toBeInTheDocument();
  });
});
