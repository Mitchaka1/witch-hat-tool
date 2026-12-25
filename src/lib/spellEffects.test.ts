import { describe, expect, it } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import { createPreparedSpell } from "@/lib/grimoireStorage";
import { getScaledSpellStats } from "@/lib/spellEffects";

function spell(id: string) {
  return demoSpells.find((item) => item.id === id)!;
}

describe("getScaledSpellStats", () => {
  it.each(demoSpells)("matches the prepared power and scaling flags for $id", (definition) => {
    for (const quality of [0, 0.5, 0.81361, 1]) {
      const page = createPreparedSpell(definition, quality);
      const stats = getScaledSpellStats(definition, quality);
      expect(stats.damage).toBe(
        definition.qualityScaling.damage ? page.expectedPower : 0,
      );
    }

    const low = getScaledSpellStats(definition, 0);
    const high = getScaledSpellStats(definition, 1);
    for (const stat of ["damage", "size", "speed", "duration", "push", "height"] as const) {
      if (definition.qualityScaling[stat]) {
        expect(high[stat], stat).toBeGreaterThan(low[stat]);
      } else {
        expect(high[stat], stat).toBe(low[stat]);
      }
    }
  });

  it("uses the same bounded quality for preparation and combat", () => {
    for (const [input, quality] of [[NaN, 0], [-2, 0], [2, 1], [0.81361, 0.814]]) {
      const definition = spell("flame_shot");
      const page = createPreparedSpell(definition, input);
      expect(page.preparedQuality).toBe(quality);
      expect(getScaledSpellStats(definition, input)).toEqual(
        getScaledSpellStats(definition, page.preparedQuality),
      );
    }
  });

  it("makes high-quality flame shots stronger, larger, and slightly faster", () => {
    const rough = getScaledSpellStats(spell("flame_shot"), 0.6);
    const precise = getScaledSpellStats(spell("flame_shot"), 1);

    expect(precise.damage).toBeGreaterThan(rough.damage);
    expect(precise.size).toBeGreaterThan(rough.size);
    expect(precise.speed).toBeGreaterThan(rough.speed);
  });

  it("scales watershot push more strongly than its light damage", () => {
    const rough = getScaledSpellStats(spell("watershot"), 0.6);
    const precise = getScaledSpellStats(spell("watershot"), 1);

    expect(precise.push - rough.push).toBeGreaterThan(
      precise.damage - rough.damage,
    );
  });

  it("turns platform quality into height and duration", () => {
    const rough = getScaledSpellStats(spell("rising_platform"), 0.6);
    const precise = getScaledSpellStats(spell("rising_platform"), 1);

    expect(precise.height).toBeGreaterThan(rough.height);
    expect(precise.duration).toBeGreaterThan(rough.duration);
  });

  it("keeps every runtime stat finite and non-negative", () => {
    for (const definition of demoSpells) {
      const stats = getScaledSpellStats(definition, 0.84);

      for (const value of Object.values(stats)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
