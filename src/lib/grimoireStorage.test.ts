import { describe, expect, it, vi } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import {
  GRIMOIRE_STORAGE_KEY,
  canAffordSpell,
  createPreparedSpell,
  loadGrimoire,
  qualityMultiplier,
  saveGrimoire,
  spentPreparationInk,
} from "@/lib/grimoireStorage";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));

  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

describe("grimoire preparation", () => {
  const flameShot = demoSpells.find((spell) => spell.id === "flame_shot")!;

  it("maps drawing quality to a bounded battle multiplier", () => {
    expect(qualityMultiplier(0)).toBe(0.65);
    expect(qualityMultiplier(0.5)).toBeCloseTo(0.975);
    expect(qualityMultiplier(1)).toBe(1.3);
    expect(qualityMultiplier(10)).toBe(1.3);
  });

  it("creates a prepared page with the spell's uses and expected power", () => {
    const prepared = createPreparedSpell(flameShot, 0.84, {
      id: "prepared-1",
      now: 1234,
    });

    expect(prepared).toMatchObject({
      preparedId: "prepared-1",
      spellId: "flame_shot",
      preparedQuality: 0.84,
      remainingUses: 4,
      preparedAt: 1234,
    });
    expect(prepared.expectedPower).toBeCloseTo(
      flameShot.basePower * qualityMultiplier(0.84),
    );
  });

  it("tracks spent ink and affordability", () => {
    const prepared = [
      createPreparedSpell(flameShot, 0.8, { id: "a", now: 1 }),
      createPreparedSpell(flameShot, 0.9, { id: "b", now: 2 }),
    ];

    expect(spentPreparationInk(prepared)).toBe(24);
    expect(canAffordSpell(24, 100, flameShot)).toBe(true);
    expect(canAffordSpell(92, 100, flameShot)).toBe(false);
  });

  it("round-trips valid prepared pages through storage", () => {
    const storage = memoryStorage();
    const prepared = [
      createPreparedSpell(flameShot, 0.8, { id: "a", now: 1 }),
    ];

    saveGrimoire(prepared, storage);

    expect(loadGrimoire(storage)).toEqual(prepared);
  });

  it("counts current ink costs when restoring an over-budget grimoire", () => {
    const pages = Array.from({ length: 10 }, (_, i) =>
      createPreparedSpell(flameShot, 0.9, { id: String(i) }),
    );
    const storage = memoryStorage({ [GRIMOIRE_STORAGE_KEY]: JSON.stringify(pages) });
    expect(loadGrimoire(storage)).toEqual(pages.slice(0, 8));
  });

  it("rebuilds stale or missing definition and power fields without refilling uses", () => {
    const state = {
      spellId: flameShot.id,
      preparedId: "old",
      preparedAt: 20,
      preparedQuality: 0.8,
      remainingUses: 0,
    };
    const storage = memoryStorage({
      [GRIMOIRE_STORAGE_KEY]: JSON.stringify([
        {
          ...state,
          name: "Old name",
          preparationInkCost: -1,
          basePower: 999,
          designImage: "untrusted",
          qualityMultiplier: 20,
          expectedPower: 500,
          extra: true,
        },
        { ...state, preparedId: "minimal", remainingUses: 1 },
      ]),
    });

    const pages = loadGrimoire(storage);
    const fresh = createPreparedSpell(flameShot, 0.8, { id: "old", now: 20 });
    expect(pages).toEqual([
      { ...fresh, remainingUses: 0 },
      { ...fresh, preparedId: "minimal", remainingUses: 1 },
    ]);
    saveGrimoire(pages, storage);
    expect(JSON.parse(storage.getItem(GRIMOIRE_STORAGE_KEY)!)).toEqual(pages);
  });

  it("rejects invalid state and duplicate ids without losing neighboring valid pages", () => {
    const page = createPreparedSpell(flameShot, 0.8, { id: "first", now: 1 });
    const last = { ...page, preparedId: "last" };
    const badPages = [
      { preparedId: "  " },
      { spellId: "unknown" },
      { preparedQuality: -1 },
      { preparedQuality: 1.01 },
      { preparedQuality: null },
      { remainingUses: -1 },
      { remainingUses: 0.5 },
      { remainingUses: 5 },
      { preparedAt: -1 },
      { preparedAt: 1.5 },
      { preparedAt: Number.MAX_VALUE },
      { preparedId: "first", remainingUses: 1 },
    ].map((changes, i) => ({ ...page, preparedId: String(i), ...changes }));
    const storage = memoryStorage({
      [GRIMOIRE_STORAGE_KEY]: JSON.stringify([page, null, ...badPages, last]),
    });
    expect(loadGrimoire(storage)).toEqual([page, last]);
  });

  it.each(["{", "null", "{}", ""])("ignores a malformed grimoire: %s", (raw) => {
    const storage = memoryStorage({ [GRIMOIRE_STORAGE_KEY]: raw });
    expect(loadGrimoire(storage)).toEqual([]);
  });

  it("keeps a snapshot in memory if the localStorage getter throws", () => {
    const getter = vi.spyOn(window, "localStorage", "get");
    try {
      getter.mockImplementation(() => {
        throw new Error("Storage blocked");
      });
      expect(loadGrimoire()).toEqual([]);
      const page = createPreparedSpell(flameShot, 0.8);
      saveGrimoire([page]);
      page.remainingUses = 1;
      const loaded = loadGrimoire();
      expect(loaded[0].remainingUses).toBe(flameShot.battleUses);
      loaded[0].remainingUses = 0;
      expect(loadGrimoire()[0].remainingUses).toBe(flameShot.battleUses);
    } finally {
      getter.mockReturnValue(memoryStorage());
      saveGrimoire([]);
      getter.mockRestore();
    }
  });

  it("prefers unsaved changes over stale storage until a write succeeds", () => {
    const storage = memoryStorage();
    const page = createPreparedSpell(flameShot, 0.8);
    saveGrimoire([page], storage);
    const setItem = storage.setItem;
    storage.setItem = () => {
      throw new Error("Quota exceeded");
    };
    expect(saveGrimoire([], storage)).toBe(false);
    expect(loadGrimoire(storage)).toEqual([]);
    storage.setItem = setItem;
    expect(saveGrimoire([page], storage)).toBe(true);
    expect(loadGrimoire(storage)).toEqual([page]);
    storage.clear();
    expect(loadGrimoire(storage)).toEqual([]);
  });

  it("falls back to the last readable snapshot only for that storage", () => {
    const page = createPreparedSpell(flameShot, 0.8);
    const storage = memoryStorage({
      [GRIMOIRE_STORAGE_KEY]: JSON.stringify([page]),
    });
    expect(loadGrimoire(storage)).toEqual([page]);
    storage.getItem = () => {
      throw new Error("Read blocked");
    };
    expect(loadGrimoire(storage)).toEqual([page]);
    const other = { ...memoryStorage(), getItem: storage.getItem };
    expect(loadGrimoire(other)).toEqual([]);
  });
});
