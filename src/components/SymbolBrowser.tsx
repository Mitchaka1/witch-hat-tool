"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpRight, Bookmark, BookOpen, ChevronDown, ChevronLeft, ChevronRight,
  Check, Feather, FileText, Link2, Play, Search, SlidersHorizontal, Sparkle, Swords, X,
} from "lucide-react";
import { libraryNotes } from "@/lib/libraryNotes";
import { categories, library, symbolCounts, type LibraryEntry } from "@/lib/symbolLibrary";
import css from "./Library.module.css";

const storageKey = "spell-forge:bookmarks:v1";
const sections = { all: "All symbols", sigil: "Sigils", sign: "Signs", saved: "Saved" };
type Section = keyof typeof sections;
type LibraryView = { section: Section; category: string; query: string; scrollY: number };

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

function CopyLink({ entry }: { entry: LibraryEntry }) {
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState("");

  async function copy() {
    // A shared card should not include the visitor's search or referral parameters.
    const url = new URL("/", window.location.origin);
    url.searchParams.set("symbol", entry.key);
    try {
      await navigator.clipboard.writeText(url.href);
      setManualLink("");
      setCopied(true);
    } catch {
      setCopied(false);
      setManualLink(url.href);
    }
  }

  return manualLink ? (
    <label className={css.manualLink}>
      Select and copy this link
      <input readOnly value={manualLink} onFocus={(event) => event.currentTarget.select()} />
    </label>
  ) : (
    <button type="button" className={css.copy} onClick={copy} aria-live="polite">
      {copied ? <><Check size={17} /> Link copied</> : <><Link2 size={17} /> Copy link</>}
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
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === panel.current) onClose(); }}
      onKeyDown={(event) => {
        if (event.altKey || event.metaKey || event.ctrlKey || event.target instanceof HTMLInputElement) return;
        if (event.key === "ArrowLeft") move?.(-1);
        if (event.key === "ArrowRight") move?.(1);
      }}>
      <article>
        <div className={css.actions}>
          <BookmarkButton entry={entry} saved={saved} onToggle={onToggle} />
          <CopyLink key={entry.key} entry={entry} />
          <button type="button" onClick={onClose} aria-label="Close details"><X size={21} /></button>
        </div>
        <div className={css.preview}>
          {move && <button type="button" onClick={() => move(-1)} aria-label="Previous symbol"><ChevronLeft /></button>}
          <Mark entry={entry} />
          {move && <button type="button" onClick={() => move(1)} aria-label="Next symbol"><ChevronRight /></button>}
        </div>
        <div className={css.tag}>{entry.kind} <Sparkle size={10} fill="currentColor" /> {entry.category}</div>
        <h2 id="entry-title" aria-live="polite">{entry.name}</h2>
        {entry.id === "region" ? (
          <p className={css.note}>This plate shows several examples, not one traceable sign.</p>
        ) : entry.asset ? (
          <Link className={css.primary} href={"/draw?symbol=" + entry.key}>
            <Feather size={17} /> Open in Workshop
          </Link>
        ) : <p className={css.note}>Text reference only. No drawing is available.</p>}
        <p className={css.description}>{libraryNotes[entry.key]}</p>
        {entry.spells.length > 0 && (
          <section className={css.recipes}>
            <h3><BookOpen size={17} /> Seal lessons &amp; arena</h3>
            {entry.spells.map((spell) => (
              <div className={css.recipe} key={spell.id}>
                <Link href={"/study?spell=" + spell.id} aria-label={"Practice " + spell.name + " in Lessons"}>
                  {spell.name} <ArrowUpRight size={15} />
                </Link>
                <Link href={"/prepare?spell=" + spell.id} aria-label={"Prepare " + spell.name}>
                  <span><Swords size={15} /> {spell.preparationInkCost} ink</span>
                </Link>
              </div>
            ))}
          </section>
        )}
        <details key={entry.key}>
          <summary>Lore &amp; examples · Manga spoilers</summary>
          <p>{entry.description}</p>
          {entry.references.length > 0 && (
            <p><strong>Spell references:</strong> {entry.references.join(" · ")}</p>
          )}
        </details>
        <a className={css.source} href={entry.sourceUrl} target="_blank" rel="noreferrer">
          Witch Hat Atelier Wiki · May contain manga spoilers <ArrowUpRight size={14} />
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
  const grid = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let frame: number;
    function restore() {
      if (window.location.pathname !== "/") return;
      const key = new URLSearchParams(window.location.search).get("symbol");
      setSelected(library.find((entry) => entry.key === key) ?? null);
      const view: LibraryView | undefined = window.history.state?.libraryView;
      if (!view) return;
      setSection(view.section);
      setCategory(view.category);
      setQuery(view.query);
      // The filtered grid must be laid out before restoring a position deep in the list.
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => window.scrollTo(0, view.scrollY));
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  function showEntry(entry: LibraryEntry) {
    const url = new URL(window.location.href);
    url.searchParams.set("symbol", entry.key);
    if (!selected) {
      // Keep the browsing position private to this tab, including across a reload.
      const libraryView = { section, category, query, scrollY: window.scrollY };
      window.history.replaceState({ ...window.history.state, libraryView }, "");
      window.history.pushState({ libraryView }, "", url);
    } else {
      // Paging through a book of symbols should still take just one Back to close.
      window.history.replaceState({ libraryView: window.history.state?.libraryView }, "", url);
    }
    setSelected(entry);
  }

  function closeEntry() {
    if (window.history.state?.libraryView) {
      window.history.back();
      return;
    }
    // Arriving via a shared link has no preceding Library view to go back to.
    const url = new URL(window.location.href);
    url.searchParams.delete("symbol");
    window.history.replaceState(null, "", url);
    setSelected(null);
  }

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
    if (section === "saved" && selected?.key === key) closeEntry();
  }

  function changeSection(value: Section) {
    setCategory("");
    setSection(value);
  }

  const matches = library.filter((item) =>
    section === "all" || (section === "saved" ? saved.includes(item.key) : item.kind === section),
  );
  const term = query.trim().toLowerCase();
  const filtered = matches.filter((item) =>
    (!category || item.category === category) &&
    (item.search.includes(term) || libraryNotes[item.key]?.toLowerCase().includes(term)),
  );
  const index = selected ? filtered.indexOf(selected) : -1;
  const counts = { ...symbolCounts, saved: saved.length };
  // CSS masks have no native lazy loading. Keep the first rows eager and
  // enable later masks shortly before they enter the viewport.
  useEffect(() => {
    const cards = grid.current?.querySelectorAll("[data-deferred]");
    if (!cards?.length) return;
    if (!("IntersectionObserver" in window)) {
      cards.forEach((card) => card.removeAttribute("data-deferred"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.removeAttribute("data-deferred");
        observer.unobserve(target);
      }
    }, { rootMargin: "180px" });
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [section, category, query, saved]);
  return (
    <main className={css.library}>
      <section className={css.hero}>
        <Image className={css.academy} src="/academy.webp" width={2172} height={724} alt=""
          sizes="(max-width: 730px) 850px, (max-width: 1160px) 970px, (max-width: 1620px) 84vw, 1360px"
          fetchPriority="high" loading="eager" />
        <div className={css.container}>
          <div className={css.eyebrow}><Sparkle size={14} fill="currentColor" /> Witch Hat Atelier · Fan game</div>
          <h1>Symbol Library</h1>
          <p>Trace a seal, bind it in your grimoire and duel a rival.</p>
          <div className={css.links}>
            <Link className={css.primary} href="/study?spell=watershot"><Feather size={18} /> Draw your first spell</Link>
            <a className={css.secondary} href="/demo"><Play size={16} fill="currentColor" /> Watch demo · 49s</a>
            <Link className={css.journalLink} href="/journal" prefetch={false}><BookOpen size={17} /> Field Journal</Link>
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
        <ul className={css.grid} ref={grid}>
          {filtered.map((entry, i) => (
            <li className={css.plate} key={entry.key} data-deferred={i >= 12 ? "" : undefined}>
              <button className={css.study} type="button" onClick={() => showEntry(entry)}
                aria-label={"Study " + entry.name + " " + entry.kind} aria-haspopup="dialog">
                <Mark entry={entry} />
                <span className={css.name}>{entry.name}</span>
                <span className={css.tag}>{entry.id === "region" ? "Diagram" : entry.asset ? entry.kind : "Text only"}</span>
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
          <Link href="/journal#credits" prefetch={false}><BookOpen size={14} /> Game credits</Link>
          <a href="/demo" target="_blank" rel="noopener">
            Watch the playthrough <ArrowUpRight size={14} />
          </a>
          <a href="https://witchhatatelier.telepedia.net/wiki/Signs_Explained" target="_blank" rel="noreferrer">
            Witch Hat Atelier Wiki · May contain manga spoilers <ArrowUpRight size={14} />
          </a>
        </footer>
      </div>
      {selected && <EntryDialog entry={selected} saved={saved.includes(selected.key)} onToggle={() => toggle(selected.key)}
        onClose={closeEntry} move={index >= 0 && filtered.length > 1
          ? (offset) => showEntry(filtered[(index + offset + filtered.length) % filtered.length])
          : undefined} />}
    </main>
  );
}
