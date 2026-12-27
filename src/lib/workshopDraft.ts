import type { InkSignature } from "./sparseScoring";

export type SymbolReference = {
  id: string;
  name: string;
  type: "sign" | "sigil";
  category: string;
  description: string;
  spellsUsing: string[];
  assetPath: string | null;
};

export type PreparedReference = SymbolReference & InkSignature & {
  inkBounds: { minX: number; minY: number; maxX: number; maxY: number };
};

export type Point = { x: number; y: number };
export type Rect = Point & { size: number };
export type Mark = { tool: "pen" | "eraser"; points: Point[] };
export type SymbolAnnotation = { note: string; possibleEffect: string };

export type DrawnSymbol = {
  id: string;
  marks: Mark[];
  rotation: number;
  scale: number;
  parentCircleId?: string;
  annotation?: SymbolAnnotation;
  imported?: {
    source: "image";
    confidence: number;
    matchName?: string;
    matchId?: string;
    bounds: Rect;
  };
  tweaks: { inverted: boolean; power: number };
  replacement?: { reference: PreparedReference; rect: Rect };
};

export type CircleComponent = {
  id: string;
  center: Point;
  radius: number;
  rotation: number;
  perfection: number;
  sourceStroke: Point[];
  closed: boolean;
  sealed: boolean;
  imported?: { source: "image"; bounds: Rect };
  parentCircleId?: string;
};

export type ImportedInkLayer = { id: string; dataUrl: string };

export type WorkshopDraft = {
  symbols: DrawnSymbol[];
  circles: CircleComponent[];
  importedInkLayers: ImportedInkLayer[];
  activeSymbolId: string | null;
  practice?: string;
  guideVisible: boolean;
};

export const workshopDraftKey = "spell-forge:workshop:v1";
const maxLength = 2_000_000;

export function practiceKey(reference: SymbolReference) {
  return `${reference.type}-${reference.id}`;
}

// Keep only library IDs, never the recognition arrays, wiki text or asset URLs.
export function encodeWorkshopDraft(draft: WorkshopDraft) {
  const raw = JSON.stringify(draft, (key, value) =>
    key === "reference" ? practiceKey(value) : value);
  if (raw.length > maxLength) throw Error("Workshop draft too large");
  return raw;
}

function number(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1_000_000;
}

function point(value: Point) {
  return value && number(value.x) && number(value.y);
}

function stroke(value: Point[]) {
  return Array.isArray(value) && value.length > 0 && value.every(point);
}

function rect(value: Rect) {
  return point(value) && number(value.size) && value.size > 0;
}

function component(value: DrawnSymbol | CircleComponent) {
  return value && typeof value.id === "string" && value.id.length > 0 && number(value.rotation) &&
    (value.parentCircleId === undefined || typeof value.parentCircleId === "string") &&
    (value.imported === undefined || (value.imported?.source === "image" && rect(value.imported.bounds)));
}

function symbol(value: DrawnSymbol) {
  return component(value) && number(value.scale) && value.scale > 0 &&
    number(value.tweaks?.power) && typeof value.tweaks.inverted === "boolean" &&
    (value.annotation === undefined || (typeof value.annotation?.note === "string" &&
      typeof value.annotation.possibleEffect === "string")) &&
    (!value.imported || (number(value.imported.confidence) &&
      (value.imported.matchName === undefined || typeof value.imported.matchName === "string") &&
      (value.imported.matchId === undefined || typeof value.imported.matchId === "string"))) &&
    Array.isArray(value.marks) && value.marks.every((mark) => mark?.tool === "pen" && stroke(mark.points)) &&
    (value.replacement === undefined ? value.marks.length > 0 :
      Boolean(value.replacement?.reference && rect(value.replacement.rect)));
}

function circle(value: CircleComponent) {
  return component(value) && point(value.center) && number(value.radius) && value.radius > 0 &&
    number(value.perfection) && stroke(value.sourceStroke) && value.sourceStroke.length >= 3 &&
    value.closed === true && value.sealed === true;
}

function layer(value: ImportedInkLayer) {
  // The import tool produces only local 512 x 512 PNG masks. Never fetch stored URLs.
  return value && typeof value.id === "string" && typeof value.dataUrl === "string" &&
    /^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUgAAAgAAAAIA[A-Za-z0-9+/]+=*$/u.test(value.dataUrl);
}

export function decodeWorkshopDraft(raw: string, references: PreparedReference[]): WorkshopDraft {
  if (raw.length > maxLength) throw Error("Workshop draft too large");
  const byKey = new Map(references.map((ref) => [practiceKey(ref), ref]));
  const draft: WorkshopDraft = JSON.parse(raw, (key, value) => {
    if (key !== "reference") return value;
    const reference = byKey.get(value);
    if (!reference) throw Error("Missing workshop symbol");
    return reference;
  });
  if (!draft || !Array.isArray(draft.symbols) || !Array.isArray(draft.circles) ||
    !Array.isArray(draft.importedInkLayers) || !draft.symbols.every(symbol) ||
    !draft.circles.every(circle) || !draft.importedInkLayers.every(layer) ||
    typeof draft.guideVisible !== "boolean" ||
    (draft.practice !== undefined && typeof draft.practice !== "string") ||
    (draft.activeSymbolId !== null && typeof draft.activeSymbolId !== "string")) {
    throw Error("Invalid workshop draft");
  }
  const items = [...draft.symbols, ...draft.circles, ...draft.importedInkLayers];
  if (!items.length || new Set(items.map((item) => item.id)).size !== items.length) {
    throw Error("Invalid workshop components");
  }
  return draft;
}
