"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, Feather, RotateCcw, Sparkle } from "lucide-react";
import { demoSpellById, type DemoSpell } from "@/data/demoSpells";
import { lessons } from "@/data/sealLessons";
import { qualityLabel, type CircleQualityResult } from "@/lib/circleQuality";
import { INK_BUDGET, spentPreparationInk } from "@/lib/grimoireStorage";
import { recordLesson } from "@/lib/lessonProgress";
import { useGrimoire } from "@/lib/useGrimoire";
import GrimoirePreview from "./GrimoirePreview";
import SpellSealPreview, { SpellMark } from "./SpellSealPreview";
import SpellTraceCanvas from "./SpellTraceCanvas";
import MarkPractice from "./MarkPractice";
import css from "./SealStudy.module.css";

function RingLesson({ spell, draft }: { spell: DemoSpell; draft: ReturnType<typeof useGrimoire> }) {
  const [quality, setQuality] = useState<CircleQualityResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const affordable = INK_BUDGET - spentPreparationInk(draft.prepared) >= spell.preparationInkCost;
  const [bound, setBound] = useState(false);
  const saving = useRef(false);
  const href = "/prepare?spell=" + spell.id;

  function bind() {
    if (!quality?.acceptable || saving.current) return;
    if (draft.bind(spell, quality.score)) {
      saving.current = true;
      setBound(true);
    }
  }

  return (
    <>
      {bound ? (
        <SpellSealPreview spell={spell} className={css.surface} />
      ) : (
        <SpellTraceCanvas key={attempt} spell={spell} className={css.surface}
          onQualityChange={(result) => {
            setQuality(result);
            if (result?.acceptable) recordLesson(spell.id);
          }} />
      )}
      <div className={css.feedback} id="trace-feedback" role="status">
        {quality?.acceptable && <b>Lesson complete</b>}
        {bound && <b>Page bound!</b>}
        {bound && draft.storageError ? "Temporary page. Open your grimoire before reloading."
          : !quality ? "Trace the dashed ring once. End where you began."
          : quality.acceptable ? qualityLabel(quality.score) + " · " + Math.round(quality.score * 100) + "% ring quality"
          : quality.closure < 0.42 ? "Close the gap between your first and last strokes."
          : "Follow the whole ring once, without doubling back."}
      </div>
      <div className={css.practice}>
        {!bound && <span>Practice is free. Only binding spends ink.</span>}
        {quality?.acceptable && <Link href="/journal">Back to journal</Link>}
      </div>
      {!bound && !affordable && (
        <details className="w-full max-w-md text-left">
          <summary className="cursor-pointer text-center text-[#903d25]">Low ink for binding. Remove a page to recover ink.</summary>
          <GrimoirePreview prepared={draft.prepared} onRemove={draft.remove} />
        </details>
      )}
      <div className={css.actions}>
        {bound ? (
          <Link className={css.primary} href={href}>Open grimoire <ArrowRight /></Link>
        ) : (
          <>
            <button type="button" title="Clear ring" aria-label="Clear ring" disabled={!quality}
              onClick={() => { setQuality(null); setAttempt(attempt + 1); }}><RotateCcw /></button>
            <button type="button" className={css.primary} onClick={bind} disabled={!draft.restored || !affordable || !quality?.acceptable}>
              <BookOpen /> Bind to grimoire · {spell.preparationInkCost} ink
            </button>
          </>
        )}
      </div>
    </>
  );
}

// A side view of the stream, not a prediction of the game's projectile physics.
function BalanceExperiment() {
  const [tilt, setTilt] = useState(0);
  const direction = tilt < 0 ? "Left Column longer" : tilt > 0 ? "Right Column longer" : "Equal Columns";
  return (
    <div className={css.experiment}>
      <svg viewBox="0 0 120 84" role="img" aria-label={direction + ": " + (tilt ? "stream deflected" : "vertical stream")}>
        <path d="M60 5V62" stroke="#bb995f" strokeDasharray="3 3" />
        <ellipse cx="60" cy="63" rx="49" ry="13" fill="#fffbf1" stroke="#b58e52" />
        <g stroke="#356e90" strokeLinecap="round">
          <path d="M60 60 Q54 34 60 12 M64 60 Q59 36 66 20" strokeWidth="3" fill="none"
            transform={"rotate(" + tilt + " 60 60)"} />
          <path d={"M21 57v12 m0 -6 h" + (14 - Math.min(0, tilt) * 0.32) +
            " M99 57v12 m0 -6 h-" + (14 + Math.max(0, tilt) * 0.32)} strokeWidth="2.4" />
        </g>
      </svg>
      <label>Try lengthening one Column. Which way will the water flow?
        <input type="range" aria-label="Column balance" aria-valuetext={direction} min="-48" max="48"
          value={tilt} onChange={(e) => setTilt(Number(e.target.value))} />
        <span>{direction}</span>
      </label>
    </div>
  );
}

export default function SealStudy({ spell }: { spell: DemoSpell }) {
  const router = useRouter();
  const draft = useGrimoire();
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  const lesson = lessons[spell.id];
  const next = demoSpellById.get(lesson.compare)!;
  const marks = spell.libraryComponents.filter((part) => part.id !== "region");
  const current = marks.at(step);
  const placed = marks.slice(0, step).map((mark) => mark.id);
  const steps = [...marks.map((m) => m.name), "Ring"];

  return (
    <main className={css.study}>
      <div className={css.title}>
        <div>
          <p className={css.kicker}><Sparkle size={13} fill="currentColor" /> Witch Hat Atelier</p>
          <h1>Seal lessons</h1>
        </div>
        <label className={css.picker}>
          <BookOpen size={19} />
          <select aria-label="Choose a lesson" value={spell.id}
            onChange={(e) => router.push("/study?spell=" + e.target.value)}>
            {Object.keys(lessons).map((id) => (
              <option value={id} key={id}>{demoSpellById.get(id)!.name}</option>
            ))}
          </select>
          <ChevronDown size={17} />
        </label>
      </div>
      <div className={css.book}>
        <section className={css.desk + " paper-grain"} aria-label="Drawing lesson" key={round}>
          <ol className={css.steps}>
            {steps.map((label, i) => (
              <li key={label} aria-current={step === i ? "step" : undefined}>
                <span>{i < step ? <Check size={14} /> : i + 1}</span>{label}
              </li>
            ))}
          </ol>
          <h2 aria-live="polite">{current ? "Trace the " + current.name + " " + current.kind : "Close the ring"}</h2>
          {current ? (
            <MarkPractice key={current.id} mark={current} onAccept={() => setStep(step + 1)} />
          ) : <RingLesson spell={spell} draft={draft} />}
        </section>

        <aside className={css.notes}>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className={css.kicker}><Feather size={15} /> Apprentice notes</p>
            {draft.restored && <span className="text-xs">{spell.preparationInkCost} ink to bind · {INK_BUDGET - spentPreparationInk(draft.prepared)} left</span>}
          </div>
          <div className={css.assembly}>
            <div className={css.seal}>
              <SpellSealPreview spell={spell} className={current ? css.faint : ""} />
              {current && <SpellSealPreview spell={spell} revealed={placed} className={css.placed} />}
            </div>
            <div>
              <h2>{spell.name}</h2>
              <p>{spell.id === "watershot" ? "Start with a Water sigil and draw equal Columns around it." : spell.formationDescription}</p>
            </div>
          </div>
          <div className={css.rule} />
          <div className={css.instruction}>
            {current ? <SpellMark id={current.id} className="size-9 shrink-0" /> : <BookOpen size={30} />}
            <p>{current ? <><strong>{current.name}:</strong> {current.role} {current.kind === "sign" && "Trace it once. The seal repeats and turns it for you."}</>
              : <><strong>Last stroke:</strong> An open ring waits. Closing it activates the spell. In the arena, that last stroke sets the power of your page.</>}</p>
          </div>
          <div className={css.rule} />
          {spell.id === "watershot" && <BalanceExperiment />}
          <p><strong>Arena version:</strong> {spell.effectDescription}</p>
          <details>
            <summary>Story notes · {"episode" in lesson ? "Anime episode " + lesson.episode + " spoilers" : "Manga spoilers"}</summary>
            <p className={css.story}>{lesson.story}</p>
          </details>
          <details>
            <summary>Fan wiki links · May contain manga spoilers</summary>
            <div className={css.sources}>
              <a href={spell.librarySourceUrl} target="_blank" rel="noreferrer">Spell reference <ArrowUpRight /></a>
              {"episode" in lesson && <a href={"https://witchhatatelier.telepedia.net/wiki/Episode_" + lesson.episode}
                target="_blank" rel="noreferrer">Episode notes <ArrowUpRight /></a>}
              <a href="https://witchhatatelier.telepedia.net/wiki/Magic" target="_blank" rel="noreferrer">Magic rules <ArrowUpRight /></a>
            </div>
          </details>
        </aside>
      </div>
      <div className={css.bottom}>
        <button type="button" onClick={() => { setStep(0); setRound(round + 1); }}><RotateCcw /> Restart lesson</button>
        <Link href="/journal"><Feather /> Field journal</Link>
        <Link href={"/study?spell=" + next.id}>Compare: {next.name} <ArrowRight /></Link>
      </div>
      <p className={css.credit}>An unofficial study of <a href="https://tongari-anime.com/" target="_blank" rel="noreferrer">Kamome Shirahama’s Witch Hat Atelier</a>. Library traces from the independent wiki. Seal layouts and duels are game adaptations.</p>
    </main>
  );
}
