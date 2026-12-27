"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpRight, Bookmark, BookOpen, ChevronDown, ChevronLeft, ChevronRight,
  Feather, FileText, Search, SlidersHorizontal, Sparkle, Swords, X,
} from "lucide-react";
import { categories, library, symbolCounts, type LibraryEntry } from "@/lib/symbolLibrary";
import css from "./Library.module.css";

const storageKey = "spell-forge:bookmarks:v1";
const sections = { all: "All symbols", sigil: "Sigils", sign: "Signs", saved: "Saved" };
type Section = keyof typeof sections;

// The vector scans have different amounts of unprinted space around the ink.
const magnification: Record<string, number> = {
  fire: 1.35, column: 1.8, dispersion: 1.28, levitation: 1.9, convergence: 1.6,
  collection: 1.55, crush: 1.25, strengthen: 1.45, cool: 1.34, gather: 1.5,
  float: 1.3, sign_of_wind: 1.4, aeriforms_defined: 1.5, purify: 1.4,
};
const inks: Record<string, string> = {
  fire: "#ac452a", water: "#23659a", air: "#24766f", earth: "#657034",
  light: "#aa7215", crystal: "#79519a", time: "#754166",
  decorative: "#604f79", misc: "#4c6478",
};

function Mark({ entry }: { entry: LibraryEntry }) {
  const { id, category, asset } = entry;
  const color = inks[id] || inks[category] || "#37425d";
  return (
    <span className={css.mark} style={{ "--pigment": color } as CSSProperties} aria-hidden>
      {asset ? (
        <span className={css.glyph} style={{
          maskImage: 'url("' + asset + '")',
          transform: "scale(" + (magnification[id] ?? 1) + ")",
        }} />
      ) : <FileText size={40} strokeWidth={1.25} />}
    </span>
  );
}

function BookmarkButton({ entry, saved, onToggle }: {
  entry: LibraryEntry;
  saved: boolean;
  onToggle: () => void;
}) {
  const label = (saved ? "Unsave " : "Save ") + entry.name;
  return (
    <button className={css.bookmark} type="button" onClick={onToggle} title={label} aria-label={label} aria-pressed={saved}>
      <Bookmark size={18} strokeWidth={1.65} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}

function EntryDialog({ entry, saved, onToggle, onClose, move }: {
  entry: LibraryEntry;
  saved: boolean;
  onToggle: () => void;
  onClose: () => void;
  move?: (offset: number) => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = panel.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [entry]);

  return (
    <dialog ref={panel} className={css.dialog} aria-labelledby="entry-title"
      onCancel={onClose} onClick={(event) => { if (event.target === panel.current) onClose(); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") move?.(-1);
        if (event.key === "ArrowRight") move?.(1);
      }}>
      <article>
        <div className={css.actions}>
          <BookmarkButton entry={entry} saved={saved} onToggle={onToggle} />
          <button type="button" onClick={onClose} aria-label="Close details"><X size={21} /></button>
        </div>
        <div className={css.preview}>
          {move && <button type="button" onClick={() => move(-1)} aria-label="Previous symbol"><ChevronLeft /></button>}
          <Mark entry={entry} />
          {move && <button type="button" onClick={() => move(1)} aria-label="Next symbol"><ChevronRight /></button>}
        </div>
        <div className={css.tag}>{entry.kind} <Sparkle size={10} fill="currentColor" /> {entry.category}</div>
        <h2 id="entry-title" aria-live="polite">{entry.name}</h2>
        {entry.asset ? (
          <Link className={css.primary} href={"/draw?symbol=" + entry.key}>
            <Feather size={17} /> Open in Workshop
          </Link>
        ) : <p className={css.note}>Text reference only. No drawing is available.</p>}
        <p className={css.description}>{entry.description}</p>
        {entry.spells.length > 0 && (
          <section className={css.recipes}>
            <h3><Swords size={17} /> Prepare for the arena</h3>
            {entry.spells.map((spell) => (
              <Link key={spell.id} href={"/prepare?spell=" + spell.id}>
                {spell.name}<span>{spell.preparationInkCost} ink <ArrowUpRight size={15} /></span>
              </Link>
            ))}
          </section>
        )}
        {entry.references.length > 0 && (
          <details key={entry.key}>
            <summary>Spell references ({entry.references.length})</summary>
            <p>{entry.references.join(" · ")}</p>
          </details>
        )}
        <a className={css.source} href={entry.sourceUrl} target="_blank" rel="noreferrer">
          Witch Hat Atelier Wiki <ArrowUpRight size={14} />
        </a>
      </article>
    </dialog>
  );
}

export default function SymbolBrowser() {
  const [section, setSection] = useState<Section>("all");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<LibraryEntry | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [temporary, setTemporary] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function load() {
      try {
        const keys: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        setSaved(Array.isArray(keys) ? library.filter((item) => keys.includes(item.key)).map((item) => item.key) : []);
      } catch {
        // Reading storage is optional. Saving will report if the browser blocks it.
      }
    }
    function shortcut(event: KeyboardEvent) {
      if (event.key === "/" && event.target !== input.current && !document.querySelector('[role="dialog"], dialog[open]')) {
        event.preventDefault();
        input.current?.focus();
      }
    }
    load();
    window.addEventListener("storage", load);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  function toggle(key: string) {
    const next = saved.includes(key) ? saved.filter((item) => item !== key) : [...saved, key];
    setSaved(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
    if (section === "saved" && selected?.key === key) setSelected(null);
  }

  function changeSection(value: Section) {
    setCategory("");
    setSection(value);
  }

  const matches = library.filter((item) =>
    section === "all" || (section === "saved" ? saved.includes(item.key) : item.kind === section),
  );
  const filtered = matches.filter((item) =>
    (!category || item.category === category) && item.search.includes(query.trim().toLowerCase()),
  );
  const counts = { ...symbolCounts, saved: saved.length };
  return (
    <main className={css.library}>
      <section className={css.hero}>
        <div className={css.container}>
          <div className={css.eyebrow}><Sparkle size={14} fill="currentColor" /> Witch Hat Atelier</div>
          <h1>Symbol Library</h1>
          <p>Explore the signs and sigils that give magic its form.</p>
          <div className={css.links}>
            <Link className={css.primary} href="/draw"><Feather size={18} /> Open Workshop</Link>
            <Link className={css.secondary} href="/prepare"><Swords size={18} /> Play Arena</Link>
          </div>
        </div>
      </section>
      <div className={css.container}>
        <div className={css.toolbar}>
          <div className={css.tabs} role="group" aria-label="Symbol type">
            {(Object.keys(sections) as Section[]).map((key) => (
              <button key={key} type="button" aria-pressed={section === key} onClick={() => changeSection(key)}>
                {key === "saved" && <Bookmark size={16} />}
                {sections[key]} <span>{counts[key]}</span>
              </button>
            ))}
          </div>
          <div className={css.filters}>
            <label className={css.search}>
              <Search size={18} />
              <input type="search" ref={input} value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Search symbols..." aria-label="Search symbols" />
              {!query && <kbd>/</kbd>}
            </label>
            <label className={css.filter}>
              <SlidersHorizontal size={16} />
              <select value={category} aria-label="Category" onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                {categories.filter((name) => name === category || matches.some((item) => item.category === name)).map((name) =>
                  <option key={name} value={name}>{name[0].toUpperCase() + name.slice(1)}</option>,
                )}
              </select>
              <ChevronDown size={15} />
            </label>
          </div>
        </div>

        {temporary && <p role="status">Storage unavailable. Bookmarks will last until you leave this page.</p>}
        <p className="sr-only" role="status">{filtered.length} symbols shown</p>
        <ul className={css.grid}>
          {filtered.map((entry) => (
            <li className={css.plate} key={entry.key}>
              <button className={css.study} type="button" onClick={() => setSelected(entry)}
                aria-label={"Study " + entry.name + " " + entry.kind} aria-haspopup="dialog">
                <Mark entry={entry} />
                <span className={css.name}>{entry.name}</span>
                <span className={css.tag}>{entry.asset ? entry.kind : "Text only"}</span>
              </button>
              <BookmarkButton entry={entry} saved={saved.includes(entry.key)} onToggle={() => toggle(entry.key)} />
            </li>
          ))}
        </ul>
        {filtered.length === 0 && (
          <div className={css.empty}>
            <BookOpen size={36} strokeWidth={1.4} />
            {section === "saved" && !saved.length ? (
              <><h2>No saved symbols yet</h2><p>Use the bookmark on a symbol to keep it here.</p></>
            ) : (
              <><h2>No symbols found</h2><p>Try a different name, spell or category.</p></>
            )}
            <button className={css.secondary} type="button" onClick={() => { setQuery(""); changeSection("all"); }}>
              Reset filters
            </button>
          </div>
        )}
        <footer className={css.footer}>
          <span>Spell Forge is an unofficial fan project.</span>
          <a href="/demo" target="_blank" rel="noopener">
            Watch the playthrough <ArrowUpRight size={14} />
          </a>
          <a href="https://witchhatatelier.telepedia.net/wiki/Signs_Explained" target="_blank" rel="noreferrer">
            Source: Witch Hat Atelier Wiki <ArrowUpRight size={14} />
          </a>
        </footer>
      </div>
      {selected && <EntryDialog entry={selected} saved={saved.includes(selected.key)} onToggle={() => toggle(selected.key)}
        onClose={() => setSelected(null)} move={filtered.length > 1
          ? (offset) => setSelected(filtered[(filtered.indexOf(selected) + offset + filtered.length) % filtered.length])
          : undefined} />}
    </main>
  );
}
