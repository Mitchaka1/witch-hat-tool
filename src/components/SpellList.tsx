import { Droplet } from "lucide-react";
import { useEffect, useRef } from "react";
import { SpellMark } from "@/components/SpellSealPreview";
import type { DemoSpell } from "@/data/demoSpells";

type SpellListProps = {
  spells: readonly DemoSpell[];
  selectedId: string;
  spentInk: number;
  inkBudget: number;
  onSelect: (spellId: string) => void;
};

const inks = {
  fire: "text-[#aa4327] bg-[#f8e7da]",
  water: "text-[#225e86] bg-[#e3edf0]",
  wind: "text-[#28665a] bg-[#dfede3]",
  earth: "text-[#86512e] bg-[#f2e2ca]",
  light: "text-[#91602c] bg-[#f9edc6]",
};

export default function SpellList({
  spells,
  selectedId,
  spentInk,
  inkBudget,
  onSelect,
}: SpellListProps) {
  const selection = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = selection.current;
    const strip = button?.parentElement;
    if (button && strip && strip.scrollWidth > strip.clientWidth) {
      button.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  }, [selectedId]);

  return (
    <div className="flex min-h-0 snap-x gap-1.5 overflow-x-auto py-1 [scrollbar-width:thin] lg:grid lg:flex-1 lg:snap-none lg:grid-rows-8 lg:gap-1 lg:overflow-x-visible">
      {spells.map((spell) => {
        const selected = selectedId === spell.id;
        return (
          <button
            key={spell.id}
            type="button"
            disabled={spell.preparationInkCost > inkBudget - spentInk}
            ref={selected ? selection : undefined}
            onClick={() => onSelect(spell.id)}
            aria-pressed={selected}
            aria-label={`${spell.name}, ${spell.preparationInkCost} ink`}
            className={`flex shrink-0 snap-start items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors focus-visible:outline-offset-[-3px] disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-0 lg:gap-2.5 xl:px-3 ${
              selected
                ? "border-[#9975af] bg-[#f1e9f4] text-[#462960] shadow-[inset_3px_0_0_#553b72]"
                : "border-[#91602c]/20 hover:bg-[#f4e8ce] lg:border-transparent"
            }`}
          >
            <span className={`grid size-8 shrink-0 place-items-center rounded-full border border-current/30 lg:size-10 ${inks[spell.element]}`}>
              <SpellMark id={spell.libraryComponents[0].id} className="size-5 lg:size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] leading-4 font-semibold xl:text-[15px]">{spell.name}</span>
              <span className="mt-1 hidden text-xs leading-4 text-[#685c54] lg:block">
                {spell.shortEffect}
              </span>
              <span className="mt-0.5 block text-xs text-[#73522e] lg:hidden">
                {spell.preparationInkCost} ink
              </span>
            </span>
            <span className="hidden items-center gap-1 text-sm font-semibold text-[#795127] tabular-nums lg:flex">
              <Droplet className="size-3.5 fill-[#d5af6c]/40" aria-hidden="true" />
              {spell.preparationInkCost}
            </span>
          </button>
        );
      })}
    </div>
  );
}
