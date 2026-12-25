import {
  demoSpellById,
  type DemoSpell,
  type SpellElement,
} from "@/data/demoSpells";
import { getSpellPower } from "@/lib/spellEffects";

export { qualityMultiplier } from "@/lib/spellEffects";

export const GRIMOIRE_STORAGE_KEY = "ink-grimoire-arena:prepared-spells:v1";
export const INK_BUDGET = 100;

export type PreparedSpell = {
  preparedId: string;
  spellId: string;
  name: string;
  element: SpellElement;
  effect: string;
  designImage: string;
  preparationInkCost: number;
  preparedQuality: number;
  remainingUses: number;
  preparedAt: number;
  basePower: number;
  qualityMultiplier: number;
  expectedPower: number;
};

type PreparedSpellOptions = {
  id?: string;
  now?: number;
};

export function createPreparedSpell(
  spell: DemoSpell,
  quality: number,
  options: PreparedSpellOptions = {},
): PreparedSpell {
  return {
    preparedId: options.id ?? createPreparedId(),
    spellId: spell.id,
    name: spell.name,
    element: spell.element,
    effect: spell.effectDescription,
    designImage: spell.designImage,
    preparationInkCost: spell.preparationInkCost,
    remainingUses: spell.battleUses,
    preparedAt: options.now ?? Date.now(),
    basePower: spell.basePower,
    ...getSpellPower(spell, quality),
  };
}

export function spentPreparationInk(prepared: readonly PreparedSpell[]) {
  return prepared.reduce(
    (total, spell) => total + spell.preparationInkCost,
    0,
  );
}

export function canAffordSpell(
  spentInk: number,
  inkBudget: number,
  spell: DemoSpell,
) {
  return spentInk + spell.preparationInkCost <= inkBudget;
}

// Scope snapshots to the tab or injected store, never to a shared server process.
const snapshots = new WeakMap<
  Window | Storage,
  { raw: string | null; pending: boolean }
>();

function storageScope(storage?: Storage) {
  return storage ?? (typeof window !== "undefined" ? window : undefined);
}

export function saveGrimoire(
  prepared: readonly PreparedSpell[],
  storage?: Storage,
) {
  const scope = storageScope(storage);
  if (!scope) return false;

  const raw = JSON.stringify(restorePages(prepared));
  try {
    (storage ?? window.localStorage).setItem(GRIMOIRE_STORAGE_KEY, raw);
    snapshots.set(scope, { raw, pending: false });
    return true;
  } catch {
    // A readable but full store still contains the previous grimoire.
    snapshots.set(scope, { raw, pending: true });
    return false;
  }
}

export function loadGrimoire(storage?: Storage): PreparedSpell[] {
  const scope = storageScope(storage);
  if (!scope) return [];

  const snapshot = snapshots.get(scope);
  let raw = snapshot?.raw;
  if (!snapshot?.pending) {
    try {
      raw = (storage ?? window.localStorage).getItem(GRIMOIRE_STORAGE_KEY);
      snapshots.set(scope, { raw, pending: false });
    } catch {
      // Keep the last snapshot if access was revoked.
    }
  }

  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  return Array.isArray(parsed) ? restorePages(parsed) : [];
}

function createPreparedId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `prepared-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function restorePages(values: readonly unknown[]): PreparedSpell[] {
  const pages: PreparedSpell[] = [];
  const ids = new Set<string>();
  let spent = 0;

  for (const value of values) {
    if (!value || typeof value !== "object") continue;
    const { spellId, preparedId, preparedQuality, preparedAt, remainingUses } =
      value as Partial<PreparedSpell>;
    if (typeof spellId !== "string") continue;
    const spell = demoSpellById.get(spellId);
    if (
      !spell ||
      !canAffordSpell(spent, INK_BUDGET, spell) ||
      typeof preparedId !== "string" ||
      !preparedId.trim() ||
      ids.has(preparedId) ||
      typeof preparedQuality !== "number" ||
      !Number.isFinite(preparedQuality) ||
      preparedQuality < 0 ||
      preparedQuality > 1 ||
      typeof preparedAt !== "number" ||
      !Number.isSafeInteger(preparedAt) ||
      preparedAt < 0 ||
      typeof remainingUses !== "number" ||
      !Number.isInteger(remainingUses) ||
      remainingUses < 0 ||
      remainingUses > spell.battleUses
    ) {
      continue;
    }

    // Only page state survives migration. The current catalog owns all derived fields.
    ids.add(preparedId);
    spent += spell.preparationInkCost;
    pages.push({
      ...createPreparedSpell(spell, preparedQuality, {
        id: preparedId,
        now: preparedAt,
      }),
      remainingUses,
    });
  }
  return pages;
}
