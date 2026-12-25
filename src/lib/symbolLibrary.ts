import { demoSpells } from "@/data/demoSpells";
import signsData from "@/data/signs.json";
import sigilsData from "@/data/sigils.json";

function clean(value: string) {
  return value
    .replace(/\[\s*\d+\s*\]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,)])/g, "$1")
    .trim();
}

const featured = ["fire", "water", "wind", "earth", "light", "crystal"];
const sigils = sigilsData.map((item) => ({
  ...item,
  kind: "sigil" as const,
  asset: item.svg,
  sourceUrl: item.sourcePage,
})).sort((a, b) => {
  const rank = (id: string) => featured.includes(id) ? featured.indexOf(id) : featured.length;
  return rank(a.id) - rank(b.id);
});
const signs = signsData.signs.map((item) => ({
  ...item,
  kind: "sign" as const,
  asset: "/vectors/signs/" + (item.id === "region" ? "Region_Sign_Demo.svg" : item.vector.suggestedFileName),
  sourceUrl: item.source.url,
}));

// Repetition exists as both a sign and a sigil. The workshop uses the same composite keys.
export const library = [...sigils, ...signs].map((item) => {
  const { id, name, kind, asset, sourceUrl, category } = item;
  const description = clean(item.description);
  const references = [...new Set(item.spellsUsing.map(clean).filter((name) => name && !/^(edit|\[|\])$/i.test(name)))];
  const spells = demoSpells.filter((spell) => spell.libraryComponents.some(
    (part) => part.id === id && part.kind === kind,
  ));
  return {
    key: kind + "-" + id, id, name, kind, category, asset, sourceUrl, description, references, spells,
    search: [name, kind, category, description, ...references, ...spells.map((spell) => spell.name)].join(" ").toLowerCase(),
  };
});
export type LibraryEntry = (typeof library)[number];
export const categories = Array.from(new Set(library.map((item) => item.category))).sort();
export const symbolCounts = { all: library.length, sigil: sigils.length, sign: signs.length };
