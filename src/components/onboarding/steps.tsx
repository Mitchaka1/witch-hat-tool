import type { ReactNode } from "react";
import { BookOpen, Compass, PenTool, ScanLine, Sparkles, Wand2 } from "lucide-react";
import MagicCircle from "./MagicCircle";
import {
  IdentifyScene,
  SignsVsSigils,
  SymbolCluster,
  WorkshopScene,
} from "./OnboardingArt";

export type OnboardingStep = {
  id: string;
  eyebrow: string;
  title: string;
  body: ReactNode;
  points: { icon: ReactNode; text: string }[];
  art: ReactNode;
};

const iconClass = "h-4 w-4";

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: "welcome",
    eyebrow: "Witch Hat Atelier",
    title: "Welcome to Spell Forge",
    body: (
      <>
        In this world, magic is <strong className="text-ink">drawn, not spoken</strong>. Every spell
        is a seal — rings, signs and sigils inked in just the right place. This atelier is your bench
        for studying and composing them.
      </>
    ),
    points: [
      { icon: <BookOpen className={iconClass} aria-hidden="true" />, text: "Explore 60 symbols" },
      { icon: <PenTool className={iconClass} aria-hidden="true" />, text: "Compose your own seals" },
      { icon: <ScanLine className={iconClass} aria-hidden="true" />, text: "Let the atelier read your hand" },
    ],
    art: <MagicCircle className="h-52 w-52 text-[var(--color-arcane)] sm:h-72 sm:w-72" />,
  },
  {
    id: "library",
    eyebrow: "The Library",
    title: "Your symbol library",
    body: (
      <>
        Browse <strong className="text-ink">35 signs</strong> and{" "}
        <strong className="text-ink">25 sigils</strong> pulled from the series. Search by name, effect
        or the spells they appear in, and filter by element or behaviour to find exactly what a seal
        needs.
      </>
    ),
    points: [
      { icon: <Sparkles className={iconClass} aria-hidden="true" />, text: "Live search & category filters" },
      { icon: <BookOpen className={iconClass} aria-hidden="true" />, text: "Effects, lore & spell references" },
    ],
    art: <SymbolCluster />,
  },
  {
    id: "grammar",
    eyebrow: "The Grammar of Magic",
    title: "Signs shape, sigils anchor",
    body: (
      <>
        In <strong className="text-ink">Lessons</strong>, trace the Water sigil and add a Column.
        What happens if you make one Column longer? Try the balance slider, then close the ring
        to finish your lesson. Only binding a page spends ink.
      </>
    ),
    points: [
      { icon: <Wand2 className={iconClass} aria-hidden="true" />, text: "Sigil = core magical element" },
      { icon: <Compass className={iconClass} aria-hidden="true" />, text: "Sign = how the magic behaves" },
    ],
    art: <SignsVsSigils />,
  },
  {
    id: "workshop",
    eyebrow: "The Workshop",
    title: "Draw a seal of your own",
    body: (
      <>
        Open the workshop to ink magic circles freehand, then drop signs and sigils inside them. The
        atelier tracks each ring and component — rotate, resize and nest them just like a witch laying
        out a spell. Export a keepsake or transparent ink from the Workshop. For battle, bind
        a known spell in Lessons or Arena.
      </>
    ),
    points: [
      { icon: <PenTool className={iconClass} aria-hidden="true" />, text: "Pen, eraser & circle detection" },
      { icon: <Compass className={iconClass} aria-hidden="true" />, text: "Rotate, scale & nest components" },
    ],
    art: <WorkshopScene />,
  },
  {
    id: "identify",
    eyebrow: "Reading the Hand",
    title: "Sketch it — the atelier names it",
    body: (
      <>
        Draw a rough glyph and the atelier matches it against the library, accounting for rotation, to
        tell you what you sketched. Have a photo of a spell from the page? Import it and let the
        workshop trace the components for you.
      </>
    ),
    points: [
      { icon: <ScanLine className={iconClass} aria-hidden="true" />, text: "Rotation-aware shape matching" },
      { icon: <Sparkles className={iconClass} aria-hidden="true" />, text: "Import a spell from an image" },
    ],
    art: <IdentifyScene />,
  },
  {
    id: "begin",
    eyebrow: "The arena",
    title: "Bind a battle grimoire",
    body: (
      <>
        Open Arena and choose a spell. Trace its outer ring to bind it to a page.
        Trace in one stroke or choose Assist ring. Neater rings make spells stronger.
        Spend up to 100 ink, then duel the rival
        with the pages you prepared.
      </>
    ),
    points: [
      { icon: <BookOpen className={iconClass} aria-hidden="true" />, text: "Tap a page or use Q and E to switch spells" },
      { icon: <Wand2 className={iconClass} aria-hidden="true" />, text: "Tap or click to aim. Cast or F auto-aims. Hold Ink or G for free shots." },
    ],
    art: <MagicCircle className="h-52 w-52 text-[var(--color-gold)] sm:h-72 sm:w-72" />,
  },
];
