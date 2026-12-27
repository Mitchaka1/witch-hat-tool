import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { libraryNotes } from "./libraryNotes";
import { library, symbolCounts } from "./symbolLibrary";

it("keeps every library key unique, including the two Repetition records", () => {
  expect(symbolCounts).toEqual({ all: 60, sign: 35, sigil: 25 });
  expect(new Set(library.map((item) => item.key)).size).toBe(symbolCounts.all);
  expect(library.filter((item) => !item.asset).map((item) => item.id)).toEqual(["guidance", "calling"]);
  for (const item of library) {
    if (item.asset) expect(existsSync("public" + item.asset), item.asset).toBe(true);
    expect(item.description).not.toMatch(/\[\s*\d+\s*\]/);
  }
});

it("connects the library to playable formulas by kind and ID", () => {
  const fire = library.find((item) => item.key === "sigil-fire")!;
  expect(fire.spells.map((spell) => spell.id)).toEqual(["flame_shot", "pyreball"]);
  expect(fire.search).toContain("flame shot seal");
});

it("gives every plate a separate mechanical note without story examples", () => {
  expect(Object.keys(libraryNotes).sort()).toEqual(library.map((entry) => entry.key).sort());
  for (const entry of library) {
    const note = libraryNotes[entry.key];
    expect(note, entry.key).toMatch(/\w+.*\./);
    expect(note).not.toEqual(entry.description);
    expect(note).not.toMatch(/Coco|Richeh|Agott|Qifrey|Euini|Sasaran|Engendale|chapter|volume|episode/i);
  }
});
