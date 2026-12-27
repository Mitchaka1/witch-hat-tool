import { useEffect, useRef } from "react";
import SpellSealPreview from "@/components/SpellSealPreview";
import { demoSpellById } from "@/data/demoSpells";
import type { PreparedSpell } from "@/lib/grimoireStorage";
import styles from "./ArenaGame.module.css";

type GrimoireBarProps = {
  pages: readonly PreparedSpell[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
};

export default function GrimoireBar({
  pages, selectedIndex, onSelect, disabled,
}: GrimoireBarProps) {
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = strip.current;
    const page = bar?.children[selectedIndex];
    if (!bar || !page) return;
    const reveal = () => {
      const bounds = bar.getBoundingClientRect();
      const selected = page.getBoundingClientRect();
      if (selected.left < bounds.left || selected.right > bounds.right) {
        bar.scrollLeft += selected.left - bounds.left - (bounds.width - selected.width) / 2;
      }
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [selectedIndex]);

  return (
    <div ref={strip} className={styles.strip} role="group" aria-label="Grimoire pages">
      {pages.map((page, index) => {
        const definition = demoSpellById.get(page.spellId);
        const spent = page.remainingUses <= 0;
        return (
          <button
            key={page.preparedId}
            type="button"
            onClick={() => onSelect(index)}
            aria-label={`Select ${page.name}`}
            aria-pressed={index === selectedIndex}
            aria-describedby={`charges-${index}`}
            disabled={disabled}
            className={styles.page}
            data-spent={spent}
            title={definition?.effectDescription}
          >
            {definition && <SpellSealPreview spell={definition} className={styles.seal} />}
            <span>
              <strong>{page.name}</strong>
              <span id={`charges-${index}`}>
                {spent ? "Spent" : `${page.remainingUses} use${page.remainingUses === 1 ? "" : "s"}`}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
