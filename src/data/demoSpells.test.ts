import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import sigils from "@/data/sigils.json";
import signLibrary from "@/data/signs.json";

describe("demoSpells", () => {
  it("contains eight unique, battle-ready spell definitions", () => {
    expect(demoSpells).toHaveLength(8);
    expect(new Set(demoSpells.map((spell) => spell.id))).toHaveLength(8);

    for (const spell of demoSpells) {
      expect(spell.preparationInkCost).toBeGreaterThan(0);
      expect(spell.battleUses).toBeGreaterThan(0);
      expect(spell.basePower).toBeGreaterThan(0);
      expect(spell.designImage).toMatch(/^\/spell-designs\/.+\.svg$/);
      expect(existsSync(join("public", spell.designImage))).toBe(true);
    }
  });

  it("keeps the first four requested mechanics available", () => {
    expect(demoSpells.slice(0, 4).map((spell) => spell.id)).toEqual([
      "flame_shot",
      "watershot",
      "rising_platform",
      "wind_wall",
    ]);
  });

  it("records the exact library-derived recipe for every demo spell", () => {
    expect(
      Object.fromEntries(
        demoSpells.map((spell) => [
          spell.id,
          spell.libraryComponents.map((component) => component.id),
        ]),
      ),
    ).toEqual({
      flame_shot: ["fire", "column", "region"],
      watershot: ["water", "column"],
      rising_platform: ["water", "column", "levitation"],
      wind_wall: ["wind", "column", "convergence"],
      sand_cage: ["earth", "column", "crush"],
      sylph_shoes: ["wind_underfoot", "levitation", "convergence"],
      light_beam: ["light", "column"],
      pyreball: ["fire", "levitation"],
    });
  });

  it.each(demoSpells)("matches both source libraries for $name", (spell) => {
    expect(spell.librarySourceUrl).toMatch(/^https:\/\/witchhatatelier\.telepedia\.net\/wiki\/[A-Za-z_]+$/);
    expect(spell.librarySourceUrl).not.toBe(signLibrary.generatedFrom.sourcePage);
    expect(spell.publicName).not.toHaveLength(0);
    expect(spell.formationDescription).not.toHaveLength(0);

    const recipe = [
      ...sigils
        .filter((sigil) => sigil.spellsUsing.some((name) => name === spell.name))
        .map(({ id, name, componentType, assetPath }) => ({
          id,
          name,
          kind: componentType,
          assetPath,
        })),
      ...signLibrary.signs
        .filter((sign) => {
          const inverted = spell.id === "sand_cage" && sign.id === "crush";
          return sign.spellsUsing.includes(
            inverted ? "Sand Cage (Inverted)" : spell.name,
          );
        })
        .map(({ id, name, kind, vector }) => ({
          id,
          name,
          kind,
          assetPath:
            id === "region"
              ? "/vectors/signs/Region_Sign_Demo.svg"
              : `/vectors/signs/${vector.suggestedFileName}`,
        })),
    ];

    expect(spell.libraryComponents).toHaveLength(recipe.length);
    for (const component of recipe) {
      expect(spell.libraryComponents).toContainEqual(
        expect.objectContaining(component),
      );
    }
    for (const component of spell.libraryComponents) {
      expect(component.role).toMatch(/\S/);
      expect(existsSync(join("public", component.assetPath))).toBe(true);
    }
  });

  it("distinguishes the disputed sign index from the Sand Cage recipe", () => {
    const cage = demoSpells.find((spell) => spell.id === "sand_cage")!;
    const crush = cage.libraryComponents.find((entry) => entry.id === "crush")!;
    expect(cage.formationDescription).toMatch(/disagree on inversion/i);
    expect(crush.role).toMatch(/stone.*sand/i);
  });
});
