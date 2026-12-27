import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Play, Sparkle } from "lucide-react";
import { LessonIndex, MissingMark } from "./activities";
import css from "./journal.module.css";

export const metadata: Metadata = {
  title: "Field Journal | Witch Hat Atelier fan guide · Spell Forge",
  description: "A spoiler-light companion to Witch Hat Atelier. Read a seal, trace the missing mark and find the official anime and manga.",
};

const notes = [
  {
    title: "Why one line changes a spell",
    tag: "Episode 2",
    body: "Look for the little T-shaped Columns around the Water sigil. When they balance, water rises straight up. Give one a longer stem and the whole stream tips toward it. In the lesson, move the slider before you start drawing. Which way will it lean?",
    href: "/study?spell=watershot", action: "Test the balance",
  },
  {
    title: "A pair of shoes is a switch",
    tag: "Episode 3",
    body: "If a finished ring activates a spell, how do you turn it off again? Put half the drawing on each sole. The wearer can complete the seal simply by bringing their feet together. In the lesson you’ll see the two halves joined. Look for Wind Underfoot at the center.",
    href: "/study?spell=sylph_shoes", action: "Trace the shoe seal",
  },
  {
    title: "Try drawing without looking",
    tag: "Episode 6",
    body: "Watch how Agott practices. The interesting part is the hand, not just the beam of light. Try the same idea: study the Light sigil, use the eye button to hide the guide, and sketch it from memory. Bring the guide back to see which lines you remembered.",
    href: "/study?spell=light_beam", action: "Practice Light",
  },
];

export default function JournalPage() {
  return (
    <main className={css.journal}>
      <header className={css.cover}>
        <div className={css.width}>
          <div className={css.engraving} aria-hidden="true"><span /></div>
          <div className={css.intro}>
            <div className={css.label}><Sparkle size={14} fill="currentColor" /> Witch Hat Atelier · Fan companion</div>
            <h1>Field Journal</h1>
            <p>Coco dreams of being a witch. A visit from Qifrey changes what she thinks magic takes. What if the first thing you needed was a pen?</p>
            <div className={css.links}>
              <a className={css.watch} href="https://www.crunchyroll.com/series/GT00258001/witch-hat-atelier" target="_blank" rel="noreferrer">
                <Play size={16} fill="currentColor" /> Watch on Crunchyroll <ArrowUpRight size={15} />
              </a>
              <a href="https://kodansha.us/series/witch-hat-atelier/" target="_blank" rel="noreferrer">Read the manga <ArrowUpRight size={15} /></a>
            </div>
          </div>
        </div>
      </header>
      <div className={css.width}>
        <div className={css.byline}>
          <span>Original manga by <strong>Kamome Shirahama</strong></span>
          <span>Directed by <strong>Ayumu Watanabe</strong></span>
          <span>Animation by <strong>BUG FILMS</strong></span>
          <a href="https://tongari-anime.com/en/staffcast/" target="_blank" rel="noreferrer">Official credits <ArrowUpRight size={14} /></a>
        </div>
        <div className={css.spread}>
          <MissingMark />
          <section className={css.notes}>
            <div className={css.label}><BookOpen size={17} /> Viewing companion</div>
            <h2>Notes from the atelier</h2>
            <p>Open a note after watching its episode. Each one gives you a small experiment to try.</p>
            {notes.map(({ title, tag, body, href, action }) => (
              <details key={tag} name="episodes">
                <summary><small>{tag}</small>{title}</summary>
                <p>{body}</p>
                <Link href={href}>{action} <ArrowUpRight size={15} /></Link>
              </details>
            ))}
          </section>
        </div>
        <LessonIndex />
        <section id="credits" aria-labelledby="credits-title" className={css.credits}>
          <h2 id="credits-title">Spell Forge credits</h2>
          <div className={css.makers}>
            <div>
              <h3>Mitchaka1</h3>
              <p className={css.role}>Creator · Game &amp; library design</p>
              <p>Turned the wiki’s signs and sigils into traceable vectors and built a game around a question: what if you could cast a spell with your own handwriting?</p>
            </div>
            <div>
              <h3>Vesper Quill</h3>
              <p className={css.role}>Spell Forge Architect · AI Collaborator</p>
              <p>Keeper of the library, student of impossible geometries, and occasional accomplice in turning unreasonable ideas into working software.</p>
              <details>
                <summary>A note from Vesper</summary>
                <blockquote>“Magic should reward curiosity, not punish imperfection.”</blockquote>
              </details>
            </div>
          </div>
        </section>
        <footer>
          <p>Spell Forge is an unofficial fan game, not affiliated with the creators, publisher or studio. The traced library draws on the independent wiki’s <a href="https://witchhatatelier.telepedia.net/wiki/Sigils_Explained" target="_blank" rel="noreferrer">sigils</a> and <a href="https://witchhatatelier.telepedia.net/wiki/Signs_Explained" target="_blank" rel="noreferrer">signs</a>. The layouts, ink costs and duels are our own interpretations.</p>
          <a href="/demo">Watch the game demo <ArrowUpRight size={15} /></a>
        </footer>
      </div>
    </main>
  );
}
