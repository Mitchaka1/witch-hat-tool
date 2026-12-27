"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Check, ChevronDown, Droplet, Feather, PenTool, RotateCcw, Swords } from "lucide-react";
import GrimoirePreview from "@/components/GrimoirePreview";
import SpellFormula from "@/components/SpellFormula";
import SpellList from "@/components/SpellList";
import SpellTraceCanvas from "@/components/SpellTraceCanvas";
import { demoSpellById, demoSpells } from "@/data/demoSpells";
import { ASSISTED_RING, qualityLabel, type CircleQualityResult } from "@/lib/circleQuality";
import {
  canAffordSpell,
  INK_BUDGET,
  qualityMultiplier,
  spentPreparationInk,
} from "@/lib/grimoireStorage";
import { useGrimoire } from "@/lib/useGrimoire";

function TraceFeedback({ quality }: { quality: CircleQualityResult | null }) {
  if (!quality) {
    return (
      <>
        <PenTool className="size-4 text-[#91602c]" aria-hidden="true" />
        Trace the dashed ring in one stroke.
      </>
    );
  }
  if (!quality.acceptable) {
    if (quality.coverage < 0.9 || quality.closure < 0.42) return "Redraw the full ring in one stroke. Join the ends.";
    if (quality.roundness < 0.5) return "Stay closer to the dashed ring. Try again.";
    return "Trace once around the ring without skipping.";
  }
  const power = qualityMultiplier(Number(quality.score.toFixed(3)));
  return (
    <>
      <Check className="size-4" aria-hidden="true" />
      <strong>{quality === ASSISTED_RING ? "Assisted" : qualityLabel(quality.score)} · {Math.round(quality.score * 100)}%</strong>
      <span>{Math.round(power * 100)}% power</span>
    </>
  );
}

function Corner() {
  return (
    <svg viewBox="0 0 48 48" className="size-10" fill="none" stroke="#bd955c" aria-hidden="true">
      <path d="M3 45V3H45 M8 32V8H32 M3 28Q8 12 28 3 M4 4L21 21" />
      <path d="M13 13L21 16L25 25L16 21Z" fill="#d5af6c" />
    </svg>
  );
}

export default function SpellPreparationScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>(demoSpells[0].id);
  const { prepared, restored, storageError, bind, remove } = useGrimoire();
  const [quality, setQuality] = useState<CircleQualityResult | null>(null);
  const [traceKey, setTraceKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const id = new URLSearchParams(window.location.search).get("spell");
      if (id && demoSpellById.has(id)) setSelectedId(id);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const spell = demoSpellById.get(selectedId) ?? demoSpells[0];
  const spent = spentPreparationInk(prepared);
  const remaining = INK_BUDGET - spent;
  const affordable = canAffordSpell(spent, INK_BUDGET, spell);
  const canBind = restored && affordable && quality?.acceptable;
  const canEnter = restored && prepared.length > 0;
  const supportOnly = canEnter && prepared.every(
    (page) => !demoSpellById.get(page.spellId)?.qualityScaling.damage,
  );

  function selectSpell(id: string) {
    if (!restored || id === spell.id || !demoSpellById.has(id)) return;
    setSelectedId(id);
    clearTrace();
  }

  function clearTrace() {
    setQuality(null);
    setTraceKey((key) => key + 1);
  }

  function bindSpell() {
    if (!canBind || !quality) return;
    if (bind(spell, quality.score)) clearTrace();
  }

  return (
    <main className="mx-auto w-full max-w-[1480px] px-2 py-2 text-[#181826] sm:px-5 lg:py-4 xl:px-7">
      <h1 className="sr-only">Prepare your spellbook</h1>
      <div className="paper-grain grid rounded-xl border border-[#cbb68f] bg-[#faf6ec] shadow-[0_8px_30px_#51371112] lg:h-[clamp(610px,calc(100svh-108px),790px)] lg:grid-cols-[27%_46%_27%] lg:grid-rows-[minmax(0,1fr)]">
        <section className="flex min-w-0 flex-col px-3 pt-2 lg:p-4 xl:p-5">
          <div className="flex items-center justify-between gap-2 lg:mb-2 lg:border-b lg:border-[#91602c]/25 lg:pb-3">
            <h2 className="hidden items-center gap-2 font-display font-semibold lg:flex lg:text-xl">
              <Feather className="size-5 text-[#91602c]" aria-hidden="true" />
              Choose a spell
            </h2>
            <label className="relative flex min-h-7 items-center gap-1 rounded text-sm font-semibold text-[#553b72] focus-within:outline-2 lg:hidden">
              <Feather className="size-4" aria-hidden="true" />
              All {demoSpells.length} spells <ChevronDown className="size-4" aria-hidden="true" />
              <select aria-label="Choose a spell" value={spell.id} onChange={(e) => selectSpell(e.target.value)}
                className="absolute inset-x-0 -top-1 h-9 w-full cursor-pointer opacity-0"
                disabled={!restored}>
                {demoSpells.map((option) => (
                  <option key={option.id} value={option.id} disabled={option.preparationInkCost > remaining}>
                    {option.name} · {option.preparationInkCost} ink
                  </option>
                ))}
              </select>
            </label>
            <span className="flex items-center gap-1 text-xs font-semibold text-[#795127] lg:hidden">
              <Droplet className="size-3.5" aria-hidden="true" />{remaining} ink left
            </span>
          </div>
          <SpellList
            spells={demoSpells}
            selectedId={spell.id}
            spentInk={spent}
            inkBudget={INK_BUDGET}
            onSelect={selectSpell}
          />
        </section>

        <section className="relative flex min-w-0 flex-col justify-between border-y border-[#91602c]/30 bg-[radial-gradient(ellipse_at_center,#fffdf6_30%,#fbf4e4_80%,#f1e4cb)] px-3 py-3 text-center lg:border-x lg:border-y-0 lg:px-6 lg:py-5">
          <div className="pointer-events-none absolute top-2 left-2 hidden lg:block"><Corner /></div>
          <div className="pointer-events-none absolute top-2 right-2 hidden -scale-x-100 lg:block"><Corner /></div>
          <div>
            <h2 className="font-display text-xl leading-tight font-bold text-[#382548] sm:text-2xl xl:text-[28px]">
              {spell.name}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-[13px] leading-[18px] text-[#5b504a] sm:text-sm">
              {spell.effectDescription}
            </p>
            <SpellFormula spell={spell} compact />
          </div>

          <SpellTraceCanvas
            key={`${spell.id}-${traceKey}`}
            spell={spell}
            locked={quality?.acceptable}
            onQualityChange={setQuality}
          />

          <div className="mx-auto w-full max-w-sm">
            <div
              id="trace-feedback"
              role="status"
              className={`flex min-h-8 items-center justify-center gap-2 text-[13px] leading-4 sm:text-sm ${
                quality?.acceptable ? "text-[#285949]" : quality || !affordable ? "text-[#933d22]" : "text-[#463951]"
              }`}
            >
              {affordable ? (
                <TraceFeedback quality={quality} />
              ) : (
                "Low ink. Remove a page to recover ink."
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={clearTrace}
                disabled={!quality}
                title="Clear trace to redraw"
                aria-label="Clear trace"
                className="grid size-11 shrink-0 place-items-center rounded-lg border border-[#91602c]/45 text-[#553b72] hover:bg-[#fffdf7] disabled:opacity-45"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={bindSpell}
                disabled={!canBind}
                aria-label="Bind to grimoire"
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-[#41285b] bg-[#553b72] px-2 text-sm font-semibold text-white transition-colors hover:bg-[#41285b] disabled:cursor-not-allowed disabled:border-[#c7b9ca] disabled:bg-[#e3dbe5] disabled:text-[#61546a]"
              >
                <BookOpen className="hidden size-4 min-[380px]:block" aria-hidden="true" />
                Bind to grimoire
                <span className="border-l border-current/30 pl-2 text-xs">{spell.preparationInkCost} ink</span>
              </button>
            </div>
            <div className="flex min-h-7 items-center justify-center gap-3 text-xs text-[#685c54]">
              <span>{spell.battleUses} {spell.battleUses === 1 ? "use" : "uses"} per page</span>
              {quality?.acceptable ? (
                <button type="button" className="py-1 font-semibold text-[#553b72] underline underline-offset-2" onClick={clearTrace}>Redraw</button>
              ) : (
                <button type="button" disabled={!affordable || !restored}
                  className="py-1 font-semibold text-[#553b72] underline underline-offset-2 disabled:opacity-50"
                  onClick={() => { setTraceKey((key) => key + 1); setQuality(ASSISTED_RING); }}>
                  Assist ring · 60%
                </button>
              )}
            </div>
          </div>
        </section>

        <aside className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-2 p-3 max-lg:pt-2 lg:flex lg:flex-col lg:items-stretch lg:gap-3 lg:p-4 xl:p-5">
          <div className="flex items-center gap-2 max-lg:col-start-1 max-lg:row-start-2 lg:justify-between lg:border-b lg:border-[#91602c]/25 lg:pb-3">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
              <BookOpen className="size-5 text-[#91602c]" aria-hidden="true" />
              <span className="sr-only lg:not-sr-only">Grimoire</span>
            </h2>
            <span aria-live="polite" className="text-sm text-[#685c54]">
              {prepared.length} {prepared.length === 1 ? "page" : "pages"}
            </span>
          </div>
          <div className="hidden lg:block">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-1.5 text-[#795127]">
                <Droplet className="size-4 fill-[#d5af6c]/40" aria-hidden="true" />
                Preparation ink
              </span>
              <span className="tabular-nums">{remaining} <span className="font-normal text-[#685c54]">/ {INK_BUDGET}</span></span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#e4d9c2]">
              <div className="h-full rounded-full bg-linear-to-r from-[#553b72] to-[#8b6599]" style={{ width: `${remaining}%` }} />
            </div>
          </div>
          <div className="col-span-2 min-h-0 overflow-y-auto [scrollbar-width:thin] max-lg:row-start-4 lg:flex-1">
            <GrimoirePreview
              prepared={prepared}
              onRemove={remove}
            />
          </div>
          {storageError && (
            <p role="alert" className="col-span-2 text-sm text-[#933d22]">
              Storage unavailable. You can still play, but changes may be lost on reload.
            </p>
          )}
          <p id="arena-tip" aria-live="polite" className={`col-span-2 text-center text-xs ${supportOnly
            ? "font-semibold text-[#553b72] max-lg:row-start-1"
            : "text-[#685c54] max-lg:row-start-3"}`}>
            {supportOnly
              ? "Support spells only. Hold Ink or G to attack, or add a damage spell."
              : "Ink shots are free and unlimited. Replays restore all spell uses."}
          </p>
          <button
            type="button"
            disabled={!canEnter}
            aria-describedby="arena-tip"
            onClick={() => {
              if (canEnter) router.push("/arena");
            }}
            className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#91602c] bg-[#181826] px-4 font-display text-sm font-semibold text-[#faf6ec] hover:bg-[#35263f] disabled:cursor-not-allowed disabled:border-[#bbb1a4] disabled:bg-[#e0d9cc] disabled:text-[#645d56] max-lg:col-start-2 max-lg:row-start-2 lg:text-base"
          >
            <Swords className="size-4" aria-hidden="true" />
            Enter the arena
          </button>
        </aside>
      </div>
    </main>
  );
}
