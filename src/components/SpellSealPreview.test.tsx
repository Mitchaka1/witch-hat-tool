import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SpellFormula from "@/components/SpellFormula";
import SpellSealPreview, { sealSize, traceRadius } from "@/components/SpellSealPreview";
import { demoSpells } from "@/data/demoSpells";
import { sealLayouts } from "@/lib/sealLayout";

describe("library seal previews", () => {
  it.each(demoSpells)("uses only the traced components of $id", (spell) => {
    const { container } = render(<SpellSealPreview spell={spell} />);
    const paths = Array.from(container.querySelectorAll("mask image"), (image) => image.getAttribute("href"));
    const assets = spell.libraryComponents.filter((mark) => mark.id !== "region");
    expect(new Set(paths)).toEqual(new Set(assets.map((mark) => mark.assetPath)));
    expect(container.querySelector('circle[r="246"]')).toBeInTheDocument();
  });

  it("reveals only named marks, with Region drawn as flanking boundaries", () => {
    const spell = demoSpells[0];
    const { container, rerender } = render(<SpellSealPreview spell={spell} revealed={[]} />);
    expect(screen.getByRole("img")).toBeEmptyDOMElement();

    rerender(<SpellSealPreview spell={spell} revealed={["column"]} />);
    expect(container.querySelectorAll("image")).toHaveLength(1);
    expect(container.querySelector("image")).toHaveAttribute("href", spell.libraryComponents[1].assetPath);
    expect(container.querySelector("path, circle")).toBeNull();

    rerender(<SpellSealPreview spell={spell} revealed={["region"]} tracing />);
    expect(container.querySelector("image")).toBeNull();
    expect(container.querySelectorAll("path")).toHaveLength(2);
    expect(container.querySelector('circle[r="246"]')).toBeNull();
    expect([sealSize, traceRadius]).toEqual([520, 218]);
    expect(container.querySelector("circle[stroke-dasharray]")).toHaveAttribute("r", "218");
  });

  it("uses inward stems on Watershot and outward stems on Platform and Wind Wall", () => {
    expect(sealLayouts.watershot.signs.map((sign) => sign.turn)).toEqual([180, 180, 180, 180]);
    const platform = sealLayouts.rising_platform.signs;
    expect(platform.filter((sign) => sign.id === "levitation").map((sign) => sign.angle)).toEqual([90, 270]);
    for (const signs of [platform, sealLayouts.wind_wall.signs]) {
      const columns = signs.filter((sign) => sign.id === "column");
      expect(columns.every((sign) => sign.turn === 0)).toBe(true);
    }
  });

  it("surrounds centered Light with Columns and puts a cluster of Convergence behind Wind", () => {
    const beacon = sealLayouts.light_beam;
    expect(beacon.coreY).toBe(0);
    expect(beacon.signs.length).toBeGreaterThan(1);
    expect(beacon.signs.every((sign) => sign.id === "column")).toBe(true);
    const rear = sealLayouts.wind_wall.signs.filter((sign) => sign.id === "convergence");
    expect(rear.length).toBeGreaterThan(1);
    expect(rear.every(({ angle }) => angle > 90 && angle < 270)).toBe(true);
  });

  it("pairs regular Crush with two ordinary and two inverted Columns in Sand Cage", () => {
    const { signs } = sealLayouts.sand_cage;
    const columns = signs.filter((sign) => sign.id === "column");
    expect(columns.map((sign) => sign.turn).sort()).toEqual([0, 0, 180, 180]);
    expect(signs.filter((sign) => sign.id === "crush").map((sign) => sign.turn)).toEqual([0, 0]);
    const { container } = render(<SpellFormula spell={demoSpells[4]} />);
    expect(screen.getByText("Crush")).toBeInTheDocument();
    expect(screen.queryByText("Inverted Crush")).toBeNull();
    expect(container.querySelector('image[href$="/Crush.svg"]')).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Practice this seal" })).toHaveAttribute("href", "/study?spell=sand_cage");
  });
});
