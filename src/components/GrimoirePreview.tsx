import { X } from "lucide-react";
import SpellSealPreview from "@/components/SpellSealPreview";
import { demoSpellById } from "@/data/demoSpells";
import { qualityLabel } from "@/lib/circleQuality";
import type { PreparedSpell } from "@/lib/grimoireStorage";

type GrimoirePreviewProps = {
  prepared: readonly PreparedSpell[];
  onRemove: (preparedId: string) => void;
};

function BlankBook() {
  return (
    <svg viewBox="0 0 200 146" className="mx-auto mb-3 hidden w-44 lg:block" fill="none" aria-hidden="true">
      <ellipse cx="100" cy="124" rx="86" ry="6" fill="#91602c" opacity=".09" />
      <g stroke="#c59958">
        <path d="M31 85a69 69 0 1 1 138 0 M36 85a64 64 0 1 1 128 0" strokeDasharray="63 5 3 5" />
        <path d="M100 3v55 M86 30h28 M13 51h16m-8 -8v16 M174 36h14m-7 -7v14" />
        <path d="M100 10l4 16 9 4-9 4-4 16-4-16-9-4 9-4Z M62 34l3 7 6 3-6 3-3 7-3-7-6-3 6-3Z M143 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#d5af6c" />
      </g>
      {[1, -1].map((side) => (
        <g key={side} transform={`translate(100 0) scale(${side} 1)`} stroke="#553b72" strokeLinejoin="round">
          <path d="M0 76Q31 55 78 72L88 119Q32 107 6 125H0" fill="#553b72" strokeWidth="2" />
          <path d="M0 73Q33 53 74 68L84 115Q33 103 0 121Z" fill="#f3e3c7" strokeWidth="1.5" />
          <path d="M0 72Q25 49 68 61L78 110Q27 98 0 120Z" fill="#fffaf0" strokeWidth="2" />
          <path d="M5 74Q26 56 63 65L71 104Q32 96 5 112Z" stroke="#bd965c" />
          <path d="M7 114Q32 101 80 112 M9 80Q28 65 57 70 M10 85Q28 72 53 75 M12 92Q30 81 50 82 M14 98Q30 87 57 88" opacity=".46" />
        </g>
      ))}
      <path d="M50 60l-9 43 4 19 6-8 7 5-4-17 8-43Z" stroke="#91602c" fill="#d5af6c" />
    </svg>
  );
}

export default function GrimoirePreview({ prepared, onRemove }: GrimoirePreviewProps) {
  if (!prepared.length) {
    return (
      <div className="grid h-full place-content-center py-3 text-center">
        <BlankBook />
        <p className="font-display text-lg font-semibold">A blank grimoire</p>
        <p className="mx-auto mt-1 max-w-52 text-sm leading-5 text-[#685c54]">
          Bind a spell to fill your first page.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#91602c]/20">
      {prepared.map((page, index) => {
        const definition = demoSpellById.get(page.spellId);
        return (
          <article
            key={page.preparedId}
            aria-label={`Page ${index + 1}: ${page.name}`}
            className="flex items-center gap-2 py-3"
          >
            {definition && <SpellSealPreview spell={definition} className="size-12 shrink-0" />}
            <div className="min-w-0 flex-1">
              <h3 className="text-sm leading-tight font-semibold">{page.name}</h3>
              <p className="mt-1 text-xs text-[#553b72]">
                {qualityLabel(page.preparedQuality)} · {Math.round(page.preparedQuality * 100)}%
              </p>
              <p className="text-xs text-[#685c54]">
                {page.remainingUses} {page.remainingUses === 1 ? "use" : "uses"} · Power {Math.round(page.expectedPower)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRemove(page.preparedId)}
              aria-label={`Remove ${page.name}`}
              title={`Remove page and recover ${page.preparationInkCost} ink`}
              className="grid size-10 shrink-0 place-items-center rounded-lg text-[#685c54] hover:bg-[#f6e1d8] hover:text-[#913322]"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </article>
        );
      })}
    </div>
  );
}
