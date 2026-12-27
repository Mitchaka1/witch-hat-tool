"use client";

import Link from "next/link";
import { ArrowRight, Check, Feather, Sparkle } from "lucide-react";
import { useEffect, useState } from "react";
import { demoSpellById, type DemoSpell } from "@/data/demoSpells";
import { lessons } from "@/data/sealLessons";
import { hasStamp, stampPrefix } from "@/lib/lessonProgress";
import SpellSealPreview, { SpellMark } from "@/components/SpellSealPreview";
import css from "./journal.module.css";

type Id = DemoSpell["id"];
const order = Object.keys(lessons) as Id[];
const riddles: Record<Id, string> = {
  watershot: "The Columns are in place. Which sigil will send up a stream of water?",
  rising_platform: "These signs can lift a platform. Which sigil will supply the water beneath it?",
  flame_shot: "A long Column directs the spell. Which sigil will turn the jet into flame?",
  pyreball: "These Levitation signs can hold a campfire above the page. What belongs in the middle?",
  light_beam: "You need a beacon, not heat. Which sigil will make the Columns shine?",
  sylph_shoes: "A pair of soles needs a supporting current of air. Which wind variant belongs here?",
  wind_wall: "The signs gather a barrier. Which basic sigil moves the surrounding air?",
  sand_cage: "You want to shape loose sand. Which sigil works with stone and soil?",
};

function core(id: Id) {
  return demoSpellById.get(id)!.libraryComponents[0];
}

export function MissingMark() {
  const [round, setRound] = useState(0);
  const [guess, setGuess] = useState("");
  const id = order[round];
  const spell = demoSpellById.get(id)!;
  const answer = core(id);
  const solved = guess === answer.id;
  const marks = [...new Map(order.map((key) => [core(key).id, core(key)])).values()];
  const alternatives = marks.filter((mark) => mark.id !== answer.id);
  const choices = [alternatives[round % alternatives.length], alternatives[(round + 2) % alternatives.length]];
  choices.splice((round + 1) % 3, 0, answer);
  const wrong = choices.find((mark) => mark.id === guess);
  return (
    <section className={css.puzzle}>
      <div className={css.label}><Sparkle size={15} /> Seal study · {round + 1} / {order.length}</div>
      <h2>Find the missing sigil</h2>
      <div className={css.exercise}>
        <div className={css.diagram} aria-hidden="true">
          <SpellSealPreview spell={spell} className={solved ? "" : css.faint} />
          {!solved && <>
            <SpellSealPreview spell={spell} className={css.layer} revealed={spell.libraryComponents.slice(1).map(m => m.id)} />
            <span style={{ top: id === "flame_shot" ? "66%" : "50%" }}>?</span>
          </>}
        </div>
        <div>
          <p>{riddles[id]}</p>
          <div className={css.choices} role="group" aria-label="Choose the missing sigil">
            {choices.map((mark) => (
              <button type="button" key={mark.id} aria-pressed={guess === mark.id}
                disabled={solved} onClick={() => setGuess(mark.id)} data-correct={solved}>
                <SpellMark id={mark.id} className="size-8" />{mark.name}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className={css.response} role="status">
        {solved ? "Correct! You completed " + spell.name + "." :
          wrong ? wrong.name + ": " + wrong.role + " Try again." : "A sigil sets the material. Signs shape what it does."}
      </p>
      <div className={css.actions}>
        <Link href={"/study?spell=" + id}><Feather size={16} /> {solved ? "Draw " + spell.name : "Open lesson"}</Link>
        <button type="button" onClick={() => { setGuess(""); setRound((round + 1) % order.length); }}>
          {round === order.length - 1 ? "Start over" : "Next seal"} <ArrowRight size={16} />
        </button>
      </div>
    </section>
  );
}

export function LessonIndex() {
  const [earned, setEarned] = useState<Id[]>([]);
  useEffect(() => {
    const refresh = () => setEarned(order.filter(hasStamp));
    function sync(event: StorageEvent) {
      if (!event.key || event.key.startsWith(stampPrefix)) refresh();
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
  return (
    <section className={css.index} id="stamps">
      <div className={css.label}><Feather size={16} /> Apprentice record</div>
      <h2>Seal collection <span>{earned.length} / {order.length}</span></h2>
      <p>{earned.length === order.length ? "Every seal stamped. Try drawing your favorite from memory." :
        "Finish a lesson’s ring to stamp it here. Practice costs no ink. Stamps stay in this browser."}</p>
      <div className={css.stamps}>
        {order.map((id) => {
          const spell = demoSpellById.get(id)!;
          const completed = earned.includes(id);
          return (
            <Link key={id} href={"/study?spell=" + id} data-complete={completed}>
              <span aria-hidden="true"><SpellSealPreview spell={spell} /></span>
              {spell.name}
              {completed && <b><Check size={12} /> Complete</b>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
