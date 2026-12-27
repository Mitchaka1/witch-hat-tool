"use client";

import { useEffect, useState } from "react";
import type { DemoSpell } from "@/data/demoSpells";
import {
  canAffordSpell, createPreparedSpell, GRIMOIRE_STORAGE_KEY, INK_BUDGET,
  loadGrimoire, saveGrimoire, spentPreparationInk, type PreparedSpell,
} from "@/lib/grimoireStorage";

// Lessons and preparation both edit the same draft. Always mutate the latest
// snapshot, even if a storage event from a second tab hasn't arrived yet.
export function useGrimoire() {
  const [pages, setPages] = useState<PreparedSpell[] | null>(null);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const refresh = () => setPages(loadGrimoire());
    function sync(event: StorageEvent) {
      if (!event.key || event.key === GRIMOIRE_STORAGE_KEY) refresh();
    }
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  function update(next: PreparedSpell[]) {
    setStorageError(!saveGrimoire(next));
    setPages(next);
  }

  function bind(spell: DemoSpell, quality: number) {
    const latest = loadGrimoire();
    if (!canAffordSpell(spentPreparationInk(latest), INK_BUDGET, spell)) {
      setPages(latest);
      return false;
    }
    update([...latest, createPreparedSpell(spell, quality)]);
    return true;
  }

  return {
    prepared: pages ?? [], restored: pages !== null, storageError, bind,
    remove: (id: string) => update(loadGrimoire().filter((page) => page.preparedId !== id)),
  };
}
