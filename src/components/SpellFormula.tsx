import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ExternalLink, Plus } from "lucide-react";
import { SpellMark } from "@/components/SpellSealPreview";
import type { DemoSpell } from "@/data/demoSpells";
import { markFrame } from "@/lib/sealLayout";

function Reference({ mark }: { mark: DemoSpell["libraryComponents"][number] }) {
  if (mark.id === "region") return null;
  const { x, y, size } = markFrame(mark.id);
  return (
    <span className="relative size-9 shrink-0 overflow-hidden">
      <Image
        src={mark.assetPath}
        alt={`${mark.name} ${mark.kind} reference`}
        width={36}
        height={36}
        className="absolute h-auto max-w-none opacity-80"
        style={{ left: `${x}%`, top: `${y}%`, width: `${size}%` }}
      />
    </span>
  );
}

export default function SpellFormula({
  spell,
  compact = false,
}: {
  spell: DemoSpell;
  compact?: boolean;
}) {
  const recipe = (
    <span className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-semibold text-[#553b72] sm:gap-2 sm:text-[13px]">
      {spell.libraryComponents.map((mark, i) => (
        <span key={mark.id} className="inline-flex items-center gap-1">
          {i > 0 && <Plus aria-hidden="true" className="size-3 text-[#91602c]" />}
          {mark.id !== "region" && (
            <SpellMark id={mark.id} className="hidden size-5 min-[380px]:block" />
          )}
          {mark.id === "region" ? "Region boundary" : mark.name}
        </span>
      ))}
      {compact && <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />}
    </span>
  );

  const notes = (
    <div className="text-left text-sm leading-5 text-[#493f45]">
      <p>{spell.formationDescription}</p>
      <ul className="my-3 grid gap-2 border-y border-[#91602c]/25 py-3">
        {spell.libraryComponents.map((mark) => (
          <li key={mark.id} className="flex items-center gap-3">
            <Reference mark={mark} />
            <span><strong>{mark.name}:</strong> {mark.role}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-between gap-3 font-semibold text-[#553b72]">
        <a
          href={spell.librarySourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 underline underline-offset-4"
        >
          Source library <ExternalLink className="size-3" aria-hidden="true" />
        </a>
        <Link href={`/study?spell=${spell.id}`} className="underline underline-offset-4">
          Practice this seal
        </Link>
      </div>
    </div>
  );

  return (
    <section aria-label={`${spell.name} library formula`}>
      {compact ? (
        <details key={spell.id} className="group relative">
          <summary
            className="mx-auto w-fit cursor-pointer list-none rounded-lg px-2 py-2 hover:bg-[#553b72]/5 [&::-webkit-details-marker]:hidden"
            aria-label="Why these marks?"
          >
            {recipe}
          </summary>
          <div className="absolute inset-x-0 top-full z-10 mx-auto max-h-[45svh] max-w-md overflow-y-auto rounded-xl border border-[#cbb68f] bg-[#fffbf1] p-4 shadow-lg">
            {notes}
          </div>
        </details>
      ) : (
        <div className="grid gap-3">{recipe}{notes}</div>
      )}
    </section>
  );
}
