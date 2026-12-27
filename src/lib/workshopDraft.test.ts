import { expect, it } from "vitest";
import { prepareSignature, SIGNATURE_SIZE } from "./sparseScoring";
import { decodeWorkshopDraft, encodeWorkshopDraft, type WorkshopDraft } from "./workshopDraft";

const reference = {
  ...prepareSignature(new Uint8Array(SIGNATURE_SIZE ** 2)),
  id: "fire", name: "Fire", type: "sigil" as const, description: "Story details",
  category: "fire", spellsUsing: [], assetPath: "/vectors/sigils/Fire_sigil.svg",
  inkBounds: { minX: 2, maxX: 100, minY: 2, maxY: 100 },
};
const bounds = { x: 12, y: 48, size: 90 };
const draft: WorkshopDraft = {
  activeSymbolId: "first", practice: "sigil-fire", guideVisible: false,
  symbols: [{
    id: "first", marks: [], rotation: 15, scale: 1.2, parentCircleId: "ring",
    imported: { source: "image", bounds, confidence: 0.81 },
    annotation: { note: "my sketch", possibleEffect: "warmth" },
    tweaks: { inverted: false, power: 1 }, replacement: { reference, rect: bounds },
  }],
  circles: [{
    id: "ring", center: { x: 100, y: 100 }, radius: 90, rotation: 45, perfection: 0.84,
    sourceStroke: [{ x: 10, y: 100 }, { x: 100, y: 10 }, { x: 190, y: 100 }],
    closed: true, sealed: true,
  }],
  importedInkLayers: [{ id: "layer", dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAgAAAAIACA==" }],
};

it("round-trips geometry, import masks, notes and guides without serializing library internals", () => {
  const raw = encodeWorkshopDraft(draft);
  expect(raw).not.toMatch(/signature|distanceMap|Story details|assetPath|vectors/);
  const restored = decodeWorkshopDraft(raw, [reference]);
  expect(restored).toEqual(draft);
  expect(restored.symbols[0].replacement?.reference).toBe(reference);
  expect(() => decodeWorkshopDraft(raw, [])).toThrow();
});

it("rejects corrupt, oversized or unsafe drafts before restoring any part", () => {
  const original = JSON.parse(encodeWorkshopDraft(draft));
  const symbol = original.symbols[0];
  const circle = original.circles[0];
  const parse = (patch: object) => decodeWorkshopDraft(JSON.stringify({ ...original, ...patch }), [reference]);
  expect(() => decodeWorkshopDraft("{", [])).toThrow();
  expect(() => decodeWorkshopDraft(" ".repeat(2_000_001), [])).toThrow();
  expect(() => encodeWorkshopDraft({ ...draft, practice: "a".repeat(2_000_001) })).toThrow();
  expect(() => parse({ symbols: [symbol, symbol] })).toThrow();
  expect(() => parse({ symbols: [{ ...symbol, tweaks: null }] })).toThrow();
  expect(() => parse({ symbols: [{ ...symbol, marks: [{ tool: "pen", points: [{ x: 0 }] }] }] })).toThrow();
  expect(() => parse({ circles: [{ ...circle, sourceStroke: [] }] })).toThrow();
  expect(() => parse({ importedInkLayers: [{ id: "bad", dataUrl: "https://example.com/ink.png" }] })).toThrow();
  expect(() => parse({ symbols: [{ ...symbol, replacement: {
    reference: { assetPath: "https://example.com/ink.svg" }, rect: bounds,
  } }] })).toThrow();
});
