"use client";

import Image from "next/image";
import Link from "next/link";
import {
  BookOpen,
  Braces,
  ClipboardPaste,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Feather,
  Hand,
  Library,
  MousePointer2,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  ChangeEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import signsData from "@/data/signs.json";
import { axisAngles, sketchVariants } from "@/lib/sketchVariants";
import { smoothStroke } from "@/lib/smoothStroke";
import { compareSignatures, prepareSignature, SIGNATURE_SIZE } from "@/lib/sparseScoring";
import sigilsData from "@/data/sigils.json";
import styles from "./Workshop.module.css";
import { fitWorkshopRing, inkBelongsToRing, insideRing, replacementInk, ringRecovery } from "@/lib/workshopGeometry";
import {
  decodeWorkshopDraft, encodeWorkshopDraft, practiceKey, workshopDraftKey,
  type CircleComponent, type DrawnSymbol, type ImportedInkLayer, type Mark, type Point,
  type PreparedReference, type Rect, type SymbolAnnotation, type SymbolReference, type WorkshopDraft,
} from "@/lib/workshopDraft";
import SpellExport from "./SpellExport";

type SymbolType = "sign" | "sigil";

type RawSign = {
  id: string;
  name: string;
  category?: string;
  description?: string;
  spellsUsing?: string[];
  vector?: {
    suggestedFileName?: string;
  };
};

type RawSigil = {
  id: string;
  name: string;
  category?: string;
  description?: string;
  spellsUsing?: string[];
  svg?: string | null;
};

type MatchResult = PreparedReference & {
  score: number;
  detectedRotation: number;
  scoreMargin?: number;
  ambiguous?: boolean;
};

type Stroke = Point[];

type ToolMode = "select" | "pen" | "eraser" | "pan";

type DrawingSnapshot = WorkshopDraft & {
  selectedSymbolIds: Set<string>;
  selectedCircleIds: Set<string>;
  selectedCircleId: string | null;
};

type ImportState = {
  phase: string;
  detail: string;
  progress: number;
};

type ClipboardPayload =
  | {
      type: "symbol";
      symbol: DrawnSymbol;
    }
  | {
      type: "selection";
      circles: CircleComponent[];
      symbols: DrawnSymbol[];
    }
  | {
      type: "spell";
      rootCircleId: string;
      circles: CircleComponent[];
      symbols: DrawnSymbol[];
    };

type ComponentBox = {
  center: Point;
  size: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

type SelectionBox = {
  start: Point;
  current: Point;
};

type InteractionState =
  | {
      mode: "box-select";
      startPoint: Point;
      currentPoint: Point;
      additive: boolean;
    }
  | {
      mode: "move-selection";
      lastPoint: Point;
      circleIds: string[];
      symbolIds: string[];
    }
  | {
      mode: "move-symbol";
      id: string;
      lastPoint: Point;
    }
  | {
      mode: "move-circle";
      id: string;
      lastPoint: Point;
      circleIds: string[];
      symbolIds: string[];
    }
  | {
      mode: "resize-symbol";
      id: string;
      center: Point;
      startDistance: number;
      startScale: number;
    }
  | {
      mode: "resize-circle";
      id: string;
      center: Point;
    }
  | {
      mode: "rotate-symbol";
      id: string;
      center: Point;
      startAngle: number;
      startRotation: number;
    }
  | {
      mode: "rotate-circle";
      id: string;
      center: Point;
      startAngle: number;
      startRotation: number;
    };

const CANVAS_SIZE = 512;
// Keep the logical page and recognition surfaces small; oversample display ink.
const DISPLAY_SCALE = 2;
const MATCH_THRESHOLD = 0.74;
const CLEAR_MATCH = 0.82;
const CLOSE_MARGIN = 0.035;
const LIVE_MATCH_DELAY = 100;
const WORK_SLICE_MS = 6;
const REFERENCE_BATCH_SIZE = 8;
const DRAW_LINE_WIDTH = 18;
const ERASER_LINE_WIDTH = 42;
const CIRCLE_LINE_WIDTH = 16;
const IMPORT_LINE_WIDTH = 5;
const HANDLE_SIZE = 14;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.1;
const CANVAS_CENTER = { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 };
const CANVAS_RADIUS = CANVAS_SIZE / 2;
const MIN_SPELL_RADIUS = 28;
const PASTE_STEP = 64;
const IMPORT_MATCH_THRESHOLD = MATCH_THRESHOLD;
const IMPORT_MATCH_MARGIN = 0.08;
const MIN_IMPORT_PIXELS = 18;
// Test the smallest turn first in either direction, so symmetric matches stay upright.
const ROTATION_MATCH_STEPS = Array.from({ length: 24 }, (_, index) => index * 15)
  .sort((a, b) => Math.min(a, 360 - a) - Math.min(b, 360 - b));
const IMPORT_MATCH_MAX_SIZE = 170;
const IMPORT_MATCH_MAX_PIXELS = 5200;
const IMPORT_COMPONENT_MAX_SIZE = 300;
const IMPORT_COMPONENT_MAX_PIXELS = 18000;
const IMPORT_SYMBOL_MATCH_LIMIT = 48;
const IMPORT_CIRCLE_RING_TOLERANCE = 9;
const PEN_CURSOR =
  'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2732%27 height=%2732%27 viewBox=%270 0 32 32%27%3E%3Cpath d=%27M7 26 20 3l5 2-6 25-5-7z%27 fill=%27%23171717%27/%3E%3Cpath d=%27m20 3 5 2%27 stroke=%27white%27 stroke-width=%271.5%27/%3E%3Cpath d=%27M14 23 8 29%27 stroke=%27%23171717%27 stroke-width=%272%27 stroke-linecap=%27round%27/%3E%3C/svg%3E") 8 28, crosshair';
const ERASER_CURSOR =
  'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2732%27 height=%2732%27 viewBox=%270 0 32 32%27%3E%3Cpath d=%27M8 21 20 9l6 6-12 12H8z%27 fill=%27%23ffffff%27 stroke=%27%23171717%27 stroke-width=%272%27/%3E%3Cpath d=%27M15 14l6 6%27 stroke=%27%23171717%27 stroke-width=%272%27/%3E%3C/svg%3E") 9 23, crosshair';

const references: SymbolReference[] = [
  ...(signsData.signs as RawSign[]).filter((sign) => sign.id !== "region").map<SymbolReference>((sign) => ({
    id: sign.id,
    name: sign.name,
    type: "sign",
    category: sign.category ?? "unknown",
    description: cleanText(sign.description),
    spellsUsing: sign.spellsUsing ?? [],
    assetPath: signAssetPath(sign),
  })),
  ...(sigilsData as RawSigil[]).map<SymbolReference>((sigil) => ({
    id: sigil.id,
    name: sigil.name,
    type: "sigil",
    category: sigil.category ?? "unknown",
    description: cleanText(sigil.description),
    spellsUsing: sigil.spellsUsing ?? [],
    assetPath: sigilAssetPath(sigil),
  })),
];

function cleanText(value?: string) {
  return (value ?? "No description available.").replace(/\s+/g, " ").trim();
}

function signAssetPath(sign: RawSign) {
  const fileName = sign.vector?.suggestedFileName;

  return fileName ? `/vectors/signs/${fileName}` : null;
}

function sigilAssetPath(sigil: RawSigil) {
  const fileName = sigil.svg?.split("/").pop();
  return fileName ? `/vectors/sigils/${fileName}` : null;
}

function compilerEffect(reference: PreparedReference, includeLore: boolean) {
  return {
    id: reference.id,
    name: reference.name,
    kind: reference.type,
    category: reference.category,
    ...(includeLore && { description: reference.description, spellsUsing: reference.spellsUsing }),
    compilerHint: {
      role:
        reference.type === "sigil"
          ? "noun/core magical element"
          : "modifier/adverbial instruction",
      operation: reference.category,
      readableSummary: includeLore ? `${reference.name}: ${reference.description}` : reference.name,
    },
  };
}

function categoryLabel(value: string) {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function referenceKey(reference: SymbolReference) {
  return `${reference.type}:${reference.id}`;
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function createCanvas(size = SIGNATURE_SIZE) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

type SignatureSurface = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  normalizedContext: CanvasRenderingContext2D;
};

function createSignatureSurface(size: number): SignatureSurface | null {
  const canvas = createCanvas(size);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const normalizedContext = createCanvas().getContext("2d", { willReadFrequently: true });
  return context && normalizedContext ? { canvas, context, normalizedContext } : null;
}

function signatureFromCanvas({ canvas, context, normalizedContext }: SignatureSurface) {
  const sourceData = context.getImageData(0, 0, canvas.width, canvas.height);
  const bounds = inkBounds(sourceData.data, canvas.width, canvas.height);

  if (!bounds) {
    return null;
  }

  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const scale = Math.min((SIGNATURE_SIZE - 10) / width, (SIGNATURE_SIZE - 10) / height);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const targetX = Math.round((SIGNATURE_SIZE - targetWidth) / 2);
  const targetY = Math.round((SIGNATURE_SIZE - targetHeight) / 2);

  normalizedContext.fillStyle = "#ffffff";
  normalizedContext.fillRect(0, 0, SIGNATURE_SIZE, SIGNATURE_SIZE);
  normalizedContext.imageSmoothingQuality = "high";
  normalizedContext.drawImage(
    canvas,
    bounds.minX,
    bounds.minY,
    width,
    height,
    targetX,
    targetY,
    targetWidth,
    targetHeight,
  );

  const normalizedData = normalizedContext.getImageData(
    0,
    0,
    SIGNATURE_SIZE,
    SIGNATURE_SIZE,
  ).data;
  const signature = new Uint8Array(SIGNATURE_SIZE * SIGNATURE_SIZE);

  for (let index = 0; index < signature.length; index += 1) {
    const pixelIndex = index * 4;
    const alpha = normalizedData[pixelIndex + 3];
    const red = normalizedData[pixelIndex];
    const green = normalizedData[pixelIndex + 1];
    const blue = normalizedData[pixelIndex + 2];
    const darkness = 255 - (red + green + blue) / 3;

    if (alpha > 24 && darkness > 35) {
      signature[index] = 1;
    }
  }

  return {
    inkBounds: bounds,
    ...prepareSignature(signature),
  };
}


function inkBounds(data: Uint8ClampedArray, width: number, height: number) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const alpha = data[index + 3];
      const darkness = 255 - (data[index] + data[index + 1] + data[index + 2]) / 3;

      if (alpha > 24 && darkness > 35) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  return maxX >= 0 ? { minX, minY, maxX, maxY } : null;
}

// A tap or a single straight stroke has no distinguishing features. Use
// distance from the stroke's axis so a diagonal isn't mistaken for a shape.
function hasShape(marks: Mark[]) {
  const first = marks[0]?.points[0];
  if (!first) return false;
  let span = 0, dx = 0, dy = 0;
  for (const mark of marks) {
    for (const point of mark.points) {
      const x = point.x - first.x, y = point.y - first.y;
      const distance = Math.hypot(x, y);
      if (distance > span) {
        span = distance;
        dx = x;
        dy = y;
      }
    }
  }
  if (span < DRAW_LINE_WIDTH / 2) return false;
  const minimum = span * Math.max(1.5, span * 0.08);
  return marks.some(mark => mark.points.some(point =>
    Math.abs((point.x - first.x) * dy - (point.y - first.y) * dx) >= minimum,
  ));
}

function penSignature(context: CanvasRenderingContext2D, marks: Mark[], rotation: number) {
  // Fit the rotated paths before stroking. Display pen width must not fill
  // in small loops or make a tiny mark look denser than its full-size twin.
  const angle = -rotation * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const mark of marks) {
    for (const { x, y } of mark.points) {
      const u = x * cos - y * sin, v = x * sin + y * cos;
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
  }
  const span = Math.max(right - left, bottom - top);
  const stroke = 2.6;
  const size = SIGNATURE_SIZE;
  const scale = (size - 10 - stroke) / span;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, size, size);
  context.save();
  context.translate((size - (left + right) * scale) / 2, (size - (top + bottom) * scale) / 2);
  context.scale(scale, scale);
  context.rotate(angle);
  drawSymbolMarks(context, marks, stroke / scale);
  context.restore();
  const pixels = context.getImageData(0, 0, size, size).data;
  const mask = new Uint8Array(size * size);
  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4] < 150 ? 1 : 0;
  return prepareSignature(mask);
}

async function rankMatches(
  marks: Mark[],
  references: PreparedReference[],
  imported: boolean,
  cancelled?: () => boolean,
): Promise<MatchResult[]> {
  if (!references.length || !hasShape(marks)) return [];
  // Imported marks are already horizontal runs of ink pixels, not pen paths.
  const bounds = imported ? marksBounds(marks) : null;
  const span = bounds ? Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) + IMPORT_LINE_WIDTH + 2 : 0;
  const size = Math.min(Math.ceil(span), CANVAS_SIZE);
  const surface = bounds ? createSignatureSurface(size) : null;
  const pen = imported ? null : createCanvas().getContext("2d", { willReadFrequently: true });
  if (!pen && !surface) return [];
  function atRotation(sketch: Mark[], rotation: number) {
    if (pen) return penSignature(pen, sketch, rotation);
    if (!surface || !bounds) return null;
    const { context } = surface;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size, size);
    context.save();
    context.translate(size / 2, size / 2);
    if (span > size) context.scale(size / span, size / span);
    context.rotate((-rotation * Math.PI) / 180);
    context.translate(-(bounds.minX + bounds.maxX) / 2, -(bounds.minY + bounds.maxY) / 2);
    drawSymbolMarks(context, marks, IMPORT_LINE_WIDTH);
    context.restore();
    return signatureFromCanvas(surface);
  }
  const ranked = references.map((reference) => ({ ...reference, score: 0, detectedRotation: 0 }));
  const leaders = (count: number) => [...ranked].sort((a, b) => b.score - a.score).slice(0, count);
  let sliceStart = performance.now();
  async function scan(sketch: Mark[], angles: Set<number>, refine: number, original?: number[]) {
    let coarse = angles.size;
    for (const rotation of angles) {
      if (performance.now() - sliceStart >= WORK_SLICE_MS) {
        await waitForPaint();
        sliceStart = performance.now();
      }
      if (cancelled?.()) return false;
      const drawing = atRotation(sketch, rotation);
      if (!drawing || drawing.inkIndices.length < 12) {
        if (!original && rotation === 0) return false;
      } else {
        for (const [i, match] of ranked.entries()) {
          const fit = compareSignatures(drawing, match);
          // Charge for straightening. Always blend with the original score;
          // repeated guesses must never compound their own gains.
          const score = original ? 0.2 * original[i] + 0.8 * (fit - 0.012) : fit;
          // Ignore tiny rasterization differences between equivalent orientations.
          if (score > match.score + 0.002) {
            match.score = score;
            match.detectedRotation = canonicalRotation(match, rotation);
          }
        }
      }
      // Extend the same scan only around the leading orientations.
      if (--coarse === 0 && refine) {
        for (const { detectedRotation } of leaders(refine)) {
          for (const delta of [-5, 5]) angles.add((detectedRotation + delta + 360) % 360);
        }
      }
    }
    return true;
  }

  if (!await scan(marks, new Set(ROTATION_MATCH_STEPS), imported ? 0 : 6)) return [];
  const [first, second] = leaders(2);
  if (pen && (first.score < CLEAR_MATCH || (second && first.score - second.score < CLOSE_MARGIN))) {
    const original = ranked.map(match => match.score);
    for (const [index, sketch] of sketchVariants(marks).entries()) {
      if (!hasShape(sketch)) continue;
      // Share the shortlist across the whole library. Even a symbol that
      // ranked poorly on the wobbly drawing can win on its straight edges.
      const angles = new Set(leaders(index ? 4 : 6).map(match => match.detectedRotation));
      if (!index) for (const angle of axisAngles(sketch)) angles.add(angle);
      if (!await scan(sketch, angles, index ? 0 : 3, original)) return [];
    }
  }
  return ranked.sort((a, b) => b.score - a.score);
}

function sameOutline(a: PreparedReference, b: PreparedReference) {
  return a.inkIndices.length === b.inkIndices.length &&
    a.signature.every((pixel, index) => pixel === b.signature[index]);
}

function matchHint([first, second]: MatchResult[]) {
  if (first.score < MATCH_THRESHOLD) return "No close match yet. Try adding detail.";
  if (second && sameOutline(first, second)) return "Same drawing, two meanings. Choose sign or sigil.";
  if (second && first.score - second.score < CLOSE_MARGIN) {
    return "Close call. Add detail or choose a match.";
  }
  return "Choose a match to replace your mark.";
}

function canonicalRotation(reference: SymbolReference, degrees: number) {
  // Traced artwork is slightly asymmetric. Raster noise can otherwise turn
  // the same upright triangle by 120 or 240 degrees when replacing ink.
  if (reference.type !== "sigil") return degrees;
  const period = reference.id === "fire" ? 120 : reference.id === "light" ? 90
    : reference.id === "water" || reference.id === "wind" ? 180 : 360;
  const angle = degrees % period;
  return angle > period / 2 ? angle + 360 - period : angle;
}

// Retain only a complete index, never the decoded images or scratch canvases.
let completedReferences: PreparedReference[] | undefined;

async function prepareReferences(cancelled: () => boolean): Promise<PreparedReference[]> {
  if (completedReferences) return completedReferences;
  await waitForPaint();
  if (cancelled()) return [];
  const surface = createSignatureSurface(CANVAS_SIZE);
  if (!surface) return [];
  const { context } = surface;

  const assets = references.filter(
    (item): item is SymbolReference & { assetPath: string } => Boolean(item.assetPath),
  );
  const prepared: PreparedReference[] = [];
  let sliceStart = performance.now();
  for (let start = 0; start < assets.length; start += REFERENCE_BATCH_SIZE) {
    const batch = assets.slice(start, start + REFERENCE_BATCH_SIZE);
    const images = await Promise.all(batch.map(({ assetPath }) => decodeImage(assetPath).catch(() => null)));
    for (const [index, image] of images.entries()) {
      if (cancelled()) return [];
      if (!image) continue;
      if (performance.now() - sliceStart >= WORK_SLICE_MS) {
        await waitForPaint();
        if (cancelled()) return [];
        sliceStart = performance.now();
      }
      try {
        const size = Math.min(image.naturalWidth || CANVAS_SIZE, image.naturalHeight || CANVAS_SIZE);
        const x = ((image.naturalWidth || CANVAS_SIZE) - size) / 2;
        const y = ((image.naturalHeight || CANVAS_SIZE) - size) / 2;
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        context.drawImage(image, x, y, size, size, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        const signature = signatureFromCanvas(surface);
        if (signature) prepared.push({ ...batch[index], ...signature });
      } catch {
        // A broken vector must not prevent the remaining symbols from loading.
        continue;
      }
    }
  }

  // Development assets and canvas implementations can change between mounts.
  if (process.env.NODE_ENV === "production" && prepared.length === assets.length) {
    completedReferences = prepared;
  }
  return prepared;
}

function symbolId() {
  return `symbol-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function circleId() {
  return `circle-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function defaultSymbol(id: string, mark: Mark): DrawnSymbol {
  return {
    id,
    marks: [mark],
    rotation: 0,
    scale: 1,
    tweaks: {
      inverted: false,
      power: 1,
    },
  };
}

function defaultAnnotation(): SymbolAnnotation {
  return {
    note: "",
    possibleEffect: "",
  };
}

function activeDrawableSymbol(symbols: DrawnSymbol[], activeSymbolId: string | null) {
  return symbols.find(
    (symbol) =>
      symbol.id === activeSymbolId && symbol.marks.length > 0 && !symbol.replacement,
  );
}

function marksBounds(marks: Mark[]) {
  const points = marks
    .filter((mark) => mark.tool === "pen")
    .flatMap((mark) => mark.points);

  if (points.length === 0) {
    return null;
  }

  let minX = CANVAS_SIZE;
  let minY = CANVAS_SIZE;
  let maxX = 0;
  let maxY = 0;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }

  return { minX, minY, maxX, maxY };
}

function replacementRect(marks: Mark[], lineWidth = DRAW_LINE_WIDTH) {
  const bounds = marksBounds(marks);

  if (!bounds) {
    return null;
  }

  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  const size = Math.max(36, Math.min(CANVAS_SIZE, span + lineWidth));
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;

  return {
    x: Math.max(0, Math.min(CANVAS_SIZE - size, centerX - size / 2)),
    y: Math.max(0, Math.min(CANVAS_SIZE - size, centerY - size / 2)),
    size,
  };
}

function symbolCenter(symbol: DrawnSymbol) {
  if (symbol.replacement) {
    return {
      x: symbol.replacement.rect.x + symbol.replacement.rect.size / 2,
      y: symbol.replacement.rect.y + symbol.replacement.rect.size / 2,
    };
  }

  const bounds = marksBounds(symbol.marks);

  if (!bounds) {
    return null;
  }

  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
  };
}

function findContainingCircle(
  point: Point | null,
  circles: CircleComponent[],
  ignoredCircleId?: string,
) {
  if (!point) {
    return undefined;
  }

  return circles
    .filter((circle) => circle.id !== ignoredCircleId)
    .filter((circle) => insideRing(point, circle.sourceStroke))
    .sort((left, right) => left.radius - right.radius)[0]?.id;
}

function findParentCircleIdForCircle(
  target: CircleComponent,
  circles: CircleComponent[],
) {
  return circles
    .filter((circle) => circle.id !== target.id)
    .filter((circle) => circle.radius > target.radius)
    .filter(
      (circle) =>
        distanceBetween(target.center, circle.center) + target.radius <
        circle.radius - CIRCLE_LINE_WIDTH / 2,
    )
    .sort((left, right) => left.radius - right.radius)[0]?.id;
}

function circleContainsCircle(parent: CircleComponent, child: CircleComponent) {
  return (
    parent.radius > child.radius &&
    distanceBetween(child.center, parent.center) + child.radius <
      parent.radius - CIRCLE_LINE_WIDTH / 2
  );
}

function reparentCircles(circles: CircleComponent[]) {
  return circles.map((circle) => ({
    ...circle,
    parentCircleId:
      circle.parentCircleId &&
      circles.some(
        (parent) =>
          parent.id === circle.parentCircleId && circleContainsCircle(parent, circle),
      )
        ? circle.parentCircleId
        : findParentCircleIdForCircle(circle, circles),
  }));
}

function symbolParentId(symbol: DrawnSymbol, circles: CircleComponent[]) {
  if (!circles.length) return undefined;
  const { marks, penWidth } = symbol.replacement
    ? replacementInk(
        symbol.replacement.reference.signature,
        symbolCenter(symbol)!,
        symbol.replacement.rect.size * symbol.scale,
        symbol.rotation,
      )
    : { marks: symbol.marks, penWidth: symbol.imported ? IMPORT_LINE_WIDTH : DRAW_LINE_WIDTH };
  const belongs = (circle: CircleComponent) => inkBelongsToRing(
    marks, circle.sourceStroke, penWidth, circle.imported ? IMPORT_LINE_WIDTH : CIRCLE_LINE_WIDTH,
  );
  // A mark inside a seal should not change owner just because it grazes
  // another boundary. Only fall back to attachment for exterior marks.
  const center = symbolCenter(symbol);
  const candidates = circles.map((circle) => ({
    circle, contains: center && insideRing(center, circle.sourceStroke),
    preferred: circle.id === symbol.parentCircleId,
  }));
  return candidates.sort((a, b) =>
    Number(b.contains) - Number(a.contains) ||
    Number(b.preferred) - Number(a.preferred) ||
    a.circle.radius - b.circle.radius
  ).find(({ circle }) => belongs(circle))?.circle.id;
}

function relativeToCircle(point: Point | null, circle?: CircleComponent) {
  if (!point || !circle) {
    return null;
  }

  const dx = point.x - circle.center.x;
  const dy = point.y - circle.center.y;
  const radialDistanceRatio = Math.hypot(dx, dy) / circle.radius;
  const angleDegrees = angleFromNorthClockwise(dx, dy);

  return {
    xRatio: roundedRatio(dx / circle.radius),
    yRatio: roundedRatio(dy / circle.radius),
    radialDistanceRatio: roundedRatio(radialDistanceRatio),
    angleDegrees: Number(angleDegrees.toFixed(1)),
    canvasPosition: {
      x: Number(point.x.toFixed(2)),
      y: Number(point.y.toFixed(2)),
    },
  };
}

function normalizeDegrees(degrees: number) {
  return ((degrees % 360) + 360) % 360;
}

function angleFromNorthClockwise(dx: number, dy: number) {
  return normalizeDegrees((Math.atan2(dx, -dy) * 180) / Math.PI);
}

function signedAngleDeltaDegrees(actual: number, expected: number) {
  return ((normalizeDegrees(actual - expected) + 540) % 360) - 180;
}

function orientationScore(actual: number, expected: number) {
  return Number(Math.max(0, 1 - Math.abs(signedAngleDeltaDegrees(actual, expected)) / 90).toFixed(3));
}

function average(values: number[]) {
  return values.length === 0
    ? 0
    : values.reduce((total, value) => total + value, 0) / values.length;
}

function standardDeviation(values: number[]) {
  if (values.length === 0) {
    return 0;
  }

  const mean = average(values);
  return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
}

function roundedRatio(value: number) {
  return Number(value.toFixed(3));
}

function symbolSizeInParent(symbol: DrawnSymbol, parent?: CircleComponent) {
  const box = symbolVisualBox(symbol);

  if (!box) {
    return null;
  }

  const absoluteSize = Number(box.size.toFixed(2));

  if (!parent) {
    return {
      absoluteSize,
      diameterRatio: null,
      radiusRatio: null,
    };
  }

  return {
    absoluteSize,
    diameterRatio: roundedRatio(box.size / (parent.radius * 2)),
    radiusRatio: roundedRatio(box.size / parent.radius),
  };
}

function circleSizeInParent(circle: CircleComponent, parent?: CircleComponent) {
  if (!parent) {
    return {
      radius: Number(circle.radius.toFixed(2)),
      diameterRatio: null,
      radiusRatio: null,
    };
  }

  return {
    radius: Number(circle.radius.toFixed(2)),
    diameterRatio: roundedRatio(circle.radius / parent.radius),
    radiusRatio: roundedRatio(circle.radius / parent.radius),
  };
}

function symbolPositionGeometry(symbol: DrawnSymbol, parent?: CircleComponent) {
  const center = symbolCenter(symbol);

  if (!center || !parent) {
    return null;
  }

  return relativeToCircle(center, parent);
}

function symbolOrientationGeometry(symbol: DrawnSymbol, parent?: CircleComponent) {
  const position = symbolPositionGeometry(symbol, parent);
  const rotationDegrees = normalizeDegrees(symbol.rotation);

  if (!position) {
    return {
      rotationDegrees,
      radialFacingDegrees: null,
      inwardFacingDegrees: null,
      outwardFacingDegrees: null,
      clockwiseTangentDegrees: null,
      counterClockwiseTangentDegrees: null,
      orientationMode: "custom",
      orientationOffsetDegrees: 0,
      orientationScores: {
        fixed: 1,
        faceCenter: 0,
        faceOutward: 0,
        tangentialClockwise: 0,
        tangentialCounterclockwise: 0,
      },
    };
  }

  const outwardFacingDegrees = normalizeDegrees(position.angleDegrees);
  const inwardFacingDegrees = normalizeDegrees(position.angleDegrees + 180);
  const clockwiseTangentDegrees = normalizeDegrees(position.angleDegrees + 90);
  const counterClockwiseTangentDegrees = normalizeDegrees(position.angleDegrees - 90);
  const candidates = [
    { mode: "fixed", expected: 0 },
    { mode: "face_center", expected: inwardFacingDegrees },
    { mode: "face_outward", expected: outwardFacingDegrees },
    { mode: "tangential_clockwise", expected: clockwiseTangentDegrees },
    { mode: "tangential_counterclockwise", expected: counterClockwiseTangentDegrees },
  ].map((candidate) => ({
    ...candidate,
    score: orientationScore(rotationDegrees, candidate.expected),
    offset: signedAngleDeltaDegrees(rotationDegrees, candidate.expected),
  }));
  const best = candidates.sort((left, right) => right.score - left.score)[0];
  const orientationMode = best.score >= 0.82 ? best.mode : "custom";

  return {
    rotationDegrees: Number(rotationDegrees.toFixed(1)),
    radialFacingDegrees: outwardFacingDegrees,
    inwardFacingDegrees,
    outwardFacingDegrees,
    clockwiseTangentDegrees,
    counterClockwiseTangentDegrees,
    orientationMode,
    orientationOffsetDegrees: Number(best.offset.toFixed(1)),
    orientationScores: {
      fixed: candidates.find((candidate) => candidate.mode === "fixed")?.score ?? 0,
      faceCenter: candidates.find((candidate) => candidate.mode === "face_center")?.score ?? 0,
      faceOutward: candidates.find((candidate) => candidate.mode === "face_outward")?.score ?? 0,
      tangentialClockwise:
        candidates.find((candidate) => candidate.mode === "tangential_clockwise")?.score ?? 0,
      tangentialCounterclockwise:
        candidates.find((candidate) => candidate.mode === "tangential_counterclockwise")?.score ?? 0,
    },
  };
}

function fitCircleFromStroke(stroke: Stroke): CircleComponent | null {
  const fit = fitWorkshopRing(stroke, CIRCLE_LINE_WIDTH);
  if (!fit) return null;
  return {
    id: "circle-draft",
    ...fit,
    rotation: 0,
    sourceStroke: stroke,
  };
}

function distanceBetween(left: Point, right: Point) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function angleBetween(center: Point, point: Point) {
  return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
}

function hitTestComponents(
  point: Point,
  symbols: DrawnSymbol[],
  circles: CircleComponent[],
) {
  for (const symbol of symbols.slice().reverse()) {
    const center = symbolCenter(symbol);

    if (!center) {
      continue;
    }

    const bounds = symbol.replacement
      ? {
          minX:
            center.x -
            (symbol.replacement.rect.size * symbol.scale) / 2 -
            DRAW_LINE_WIDTH,
          maxX:
            center.x +
            (symbol.replacement.rect.size * symbol.scale) / 2 +
            DRAW_LINE_WIDTH,
          minY:
            center.y -
            (symbol.replacement.rect.size * symbol.scale) / 2 -
            DRAW_LINE_WIDTH,
          maxY:
            center.y +
            (symbol.replacement.rect.size * symbol.scale) / 2 +
            DRAW_LINE_WIDTH,
        }
      : marksBounds(symbol.marks);

    if (
      bounds &&
      point.x >= bounds.minX - DRAW_LINE_WIDTH &&
      point.x <= bounds.maxX + DRAW_LINE_WIDTH &&
      point.y >= bounds.minY - DRAW_LINE_WIDTH &&
      point.y <= bounds.maxY + DRAW_LINE_WIDTH
    ) {
      return { type: "symbol" as const, id: symbol.id };
    }
  }

  for (const circle of circles.slice().reverse()) {
    const distance = distanceBetween(point, circle.center);

    if (Math.abs(distance - circle.radius) <= CIRCLE_LINE_WIDTH + 10) {
      return { type: "circle" as const, id: circle.id };
    }
  }

  return null;
}

function selectionRectFromPoints(start: Point, current: Point) {
  return {
    minX: Math.min(start.x, current.x),
    maxX: Math.max(start.x, current.x),
    minY: Math.min(start.y, current.y),
    maxY: Math.max(start.y, current.y),
  };
}

function boxesIntersect(
  left: { minX: number; maxX: number; minY: number; maxY: number },
  right: { minX: number; maxX: number; minY: number; maxY: number },
) {
  return (
    left.minX <= right.maxX &&
    left.maxX >= right.minX &&
    left.minY <= right.maxY &&
    left.maxY >= right.minY
  );
}

function circleVisualBox(circle: CircleComponent): ComponentBox {
  const size = circle.radius * 2;

  return {
    center: circle.center,
    size,
    minX: circle.center.x - circle.radius,
    maxX: circle.center.x + circle.radius,
    minY: circle.center.y - circle.radius,
    maxY: circle.center.y + circle.radius,
  };
}

function circleStrokeIntersectsBox(
  box: ReturnType<typeof selectionRectFromPoints>,
  circle: CircleComponent,
) {
  for (let degrees = 0; degrees < 360; degrees += 6) {
    const radians = (degrees * Math.PI) / 180;
    const point = {
      x: circle.center.x + Math.sin(radians) * circle.radius,
      y: circle.center.y - Math.cos(radians) * circle.radius,
    };

    if (
      point.x >= box.minX &&
      point.x <= box.maxX &&
      point.y >= box.minY &&
      point.y <= box.maxY
    ) {
      return true;
    }
  }

  return false;
}

function componentIdsInSelectionBox(
  box: ReturnType<typeof selectionRectFromPoints>,
  symbols: DrawnSymbol[],
  circles: CircleComponent[],
) {
  return {
    symbolIds: symbols
      .filter((symbol) => {
        const symbolBox = symbolVisualBox(symbol);

        return Boolean(symbolBox && boxesIntersect(box, symbolBox));
      })
      .map((symbol) => symbol.id),
    circleIds: circles
      .filter((circle) => boxesIntersect(box, circleVisualBox(circle)))
      .filter((circle) => circleStrokeIntersectsBox(box, circle))
      .map((circle) => circle.id),
  };
}

function symbolVisualBox(symbol: DrawnSymbol): ComponentBox | null {
  const center = symbolCenter(symbol);

  if (!center) {
    return null;
  }

  if (symbol.replacement) {
    const size = symbol.replacement.rect.size * symbol.scale;

    return {
      center,
      size,
      minX: center.x - size / 2,
      maxX: center.x + size / 2,
      minY: center.y - size / 2,
      maxY: center.y + size / 2,
    };
  }

  const bounds = marksBounds(symbol.marks);

  if (!bounds) {
    return null;
  }

  return {
    center,
    size: Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY),
    ...bounds,
  };
}

function selectedHandleAt(
  point: Point,
  selectedSymbol: DrawnSymbol | undefined,
  selectedCircle: CircleComponent | undefined,
) {
  if (selectedSymbol) {
    const box = symbolVisualBox(selectedSymbol);

    if (!box) {
      return null;
    }

    const resizeHandle = { x: box.maxX + 16, y: box.center.y };
    const rotateHandle = { x: box.maxX + 18, y: box.maxY + 18 };

    if (distanceBetween(point, rotateHandle) <= HANDLE_SIZE + 3) {
      return { mode: "rotate-symbol" as const, id: selectedSymbol.id, center: box.center };
    }

    if (distanceBetween(point, resizeHandle) <= HANDLE_SIZE + 3) {
      return { mode: "resize-symbol" as const, id: selectedSymbol.id, center: box.center };
    }

    if (
      point.x >= box.minX - 12 &&
      point.x <= box.maxX + 12 &&
      point.y >= box.minY - 12 &&
      point.y <= box.maxY + 12
    ) {
      return { mode: "move-symbol" as const, id: selectedSymbol.id };
    }
  }

  if (selectedCircle) {
    const radius = selectedCircle.radius;
    const resizeHandle = {
      x: selectedCircle.center.x + radius + 18,
      y: selectedCircle.center.y,
    };
    const rotateHandle = {
      x: selectedCircle.center.x + radius / Math.SQRT2 + 18,
      y: selectedCircle.center.y + radius / Math.SQRT2 + 18,
    };

    if (distanceBetween(point, rotateHandle) <= HANDLE_SIZE + 3) {
      return {
        mode: "rotate-circle" as const,
        id: selectedCircle.id,
        center: selectedCircle.center,
      };
    }

    if (distanceBetween(point, resizeHandle) <= HANDLE_SIZE + 3) {
      return {
        mode: "resize-circle" as const,
        id: selectedCircle.id,
        center: selectedCircle.center,
      };
    }

    if (Math.abs(distanceBetween(point, selectedCircle.center) - radius) <= CIRCLE_LINE_WIDTH + 10) {
      return { mode: "move-circle" as const, id: selectedCircle.id };
    }
  }

  return null;
}

function moveSymbol(symbol: DrawnSymbol, dx: number, dy: number) {
  if (symbol.replacement) {
    return {
      ...symbol,
      replacement: {
        ...symbol.replacement,
        rect: {
          ...symbol.replacement.rect,
          x: symbol.replacement.rect.x + dx,
          y: symbol.replacement.rect.y + dy,
        },
      },
    };
  }

  return {
    ...symbol,
    marks: symbol.marks.map((mark) => ({
      ...mark,
      points: mark.points.map((point) => ({
        x: point.x + dx,
        y: point.y + dy,
      })),
    })),
  };
}

function moveCircle(circle: CircleComponent, dx: number, dy: number) {
  return {
    ...circle,
    center: {
      x: circle.center.x + dx,
      y: circle.center.y + dy,
    },
    sourceStroke: circle.sourceStroke.map((point) => ({
      x: point.x + dx,
      y: point.y + dy,
    })),
  };
}

function scaleCircle(circle: CircleComponent, nextRadius: number) {
  const ratio = nextRadius / Math.max(1, circle.radius);

  return {
    ...circle,
    radius: nextRadius,
    sourceStroke: circle.sourceStroke.map((point) => ({
      x: circle.center.x + (point.x - circle.center.x) * ratio,
      y: circle.center.y + (point.y - circle.center.y) * ratio,
    })),
  };
}

function rotateCircle(circle: CircleComponent, nextRotation: number) {
  const delta = ((nextRotation - circle.rotation) * Math.PI) / 180;
  const cos = Math.cos(delta);
  const sin = Math.sin(delta);

  return {
    ...circle,
    rotation: nextRotation,
    sourceStroke: circle.sourceStroke.map((point) => {
      const dx = point.x - circle.center.x;
      const dy = point.y - circle.center.y;

      return {
        x: circle.center.x + dx * cos - dy * sin,
        y: circle.center.y + dx * sin + dy * cos,
      };
    }),
  };
}

function splitStrokeByErase(stroke: Stroke, point: Point, radius: number) {
  const segments: Stroke[] = [];
  let currentSegment: Stroke = [];

  for (const strokePoint of stroke) {
    if (distanceBetween(strokePoint, point) <= radius) {
      if (currentSegment.length) {
        segments.push(currentSegment);
      }

      currentSegment = [];
      continue;
    }

    currentSegment.push(strokePoint);
  }

  if (currentSegment.length) {
    segments.push(currentSegment);
  }

  return segments;
}

function eraseSymbolInk(symbol: DrawnSymbol, point: Point, radius: number) {
  if (symbol.replacement) {
    const box = symbolVisualBox(symbol);

    if (!box) {
      return symbol;
    }

    return point.x >= box.minX - radius &&
      point.x <= box.maxX + radius &&
      point.y >= box.minY - radius &&
      point.y <= box.maxY + radius
      ? null
      : symbol;
  }

  const marks = symbol.marks
    .filter((mark) => mark.tool === "pen")
    .flatMap((mark) =>
      splitStrokeByErase(mark.points, point, radius).map((points) => ({
        ...mark,
        points,
      })),
    );

  return marks.length > 0 ? { ...symbol, marks } : null;
}

function eraseCircleInk(circle: CircleComponent, point: Point, radius: number) {
  return circle.sourceStroke.some((strokePoint) => distanceBetween(strokePoint, point) <= radius)
    ? null
    : circle;
}

function scaleSymbol(symbol: DrawnSymbol, center: Point, ratio: number, startScale: number) {
  const scale = Math.max(0.25, Math.min(3, startScale * ratio));
  if (symbol.replacement) {
    return { ...symbol, scale };
  }

  // Drag distances are relative to the start, but these points already moved.
  const factor = scale / symbol.scale;
  return {
    ...symbol,
    scale,
    marks: symbol.marks.map((mark) => ({
      ...mark,
      points: mark.points.map((point) => ({
        x: center.x + (point.x - center.x) * factor,
        y: center.y + (point.y - center.y) * factor,
      })),
    })),
  };
}

function rotateSymbol(symbol: DrawnSymbol, center: Point, nextRotation: number) {
  const delta = ((nextRotation - symbol.rotation) * Math.PI) / 180;
  const cos = Math.cos(delta);
  const sin = Math.sin(delta);

  if (symbol.replacement) {
    return {
      ...symbol,
      rotation: nextRotation,
    };
  }

  return {
    ...symbol,
    rotation: nextRotation,
    marks: symbol.marks.map((mark) => ({
      ...mark,
      points: mark.points.map((point) => {
        const dx = point.x - center.x;
        const dy = point.y - center.y;

        return {
          x: center.x + dx * cos - dy * sin,
          y: center.y + dx * sin + dy * cos,
        };
      }),
    })),
  };
}

function cloneSymbolWithOffset(
  symbol: DrawnSymbol,
  offset: Point,
  id = symbolId(),
  parentCircleId?: string,
) {
  return {
    ...symbol,
    id,
    parentCircleId,
    marks: symbol.marks.map((mark) => ({
      ...mark,
      points: mark.points.map((point) => ({
        x: point.x + offset.x,
        y: point.y + offset.y,
      })),
    })),
    tweaks: {
      ...symbol.tweaks,
    },
    replacement: symbol.replacement
      ? {
          reference: symbol.replacement.reference,
          rect: {
            ...symbol.replacement.rect,
            x: symbol.replacement.rect.x + offset.x,
            y: symbol.replacement.rect.y + offset.y,
          },
        }
      : undefined,
  };
}

function cloneCircleWithOffset(
  circle: CircleComponent,
  offset: Point,
  id: string,
  parentCircleId?: string,
) {
  return {
    ...circle,
    id,
    parentCircleId,
    center: {
      x: circle.center.x + offset.x,
      y: circle.center.y + offset.y,
    },
    sourceStroke: circle.sourceStroke.map((point) => ({
      x: point.x + offset.x,
      y: point.y + offset.y,
    })),
  };
}

function clipboardBounds(payload: ClipboardPayload) {
  const boxes: Array<ComponentBox | null> =
    payload.type === "symbol"
      ? [symbolVisualBox(payload.symbol)]
      : [
          ...payload.circles.map(circleVisualBox),
          ...payload.symbols.map(symbolVisualBox),
        ];
  const visibleBoxes = boxes.filter((box): box is ComponentBox => Boolean(box));

  if (visibleBoxes.length === 0) {
    return null;
  }

  return {
    minX: Math.min(...visibleBoxes.map((box) => box.minX)),
    maxX: Math.max(...visibleBoxes.map((box) => box.maxX)),
    minY: Math.min(...visibleBoxes.map((box) => box.minY)),
    maxY: Math.max(...visibleBoxes.map((box) => box.maxY)),
  };
}

function pasteOffsetFor(payload: ClipboardPayload, pasteCount: number) {
  const bounds = clipboardBounds(payload);
  const edgePadding = 12;

  if (!bounds) {
    const fallbackStep = PASTE_STEP * pasteCount;

    return { x: fallbackStep, y: fallbackStep };
  }

  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  const step = Math.max(PASTE_STEP, span * 0.75) * pasteCount;

  return {
    x:
      bounds.maxX + step > CANVAS_SIZE - edgePadding
        ? -step
        : step,
    y:
      bounds.maxY + step > CANVAS_SIZE - edgePadding
        ? -step
        : step,
  };
}

function circleGroupIds(rootId: string, circles: CircleComponent[]) {
  const ids = new Set([rootId]);
  let changed = true;

  while (changed) {
    changed = false;

    for (const circle of circles) {
      const parentId = findParentCircleIdForCircle(circle, circles);

      if (parentId && ids.has(parentId) && !ids.has(circle.id)) {
        ids.add(circle.id);
        changed = true;
      }
    }
  }

  return ids;
}

function symbolIdsInCircleGroup(
  groupIds: Set<string>,
  symbols: DrawnSymbol[],
  circles: CircleComponent[],
) {
  return symbols
    .filter((symbol) => {
      const parentId = symbolParentId(symbol, circles);

      return Boolean(parentId && groupIds.has(parentId));
    })
    .map((symbol) => symbol.id);
}

function isInsideCanvasCircle(point: Point) {
  return distanceBetween(point, CANVAS_CENTER) <= CANVAS_RADIUS;
}

function canvasPoint(
  event: PointerEvent<HTMLCanvasElement>,
  canvas: HTMLCanvasElement | null,
) {
  return canvasPointFromClient(event.clientX, event.clientY, canvas);
}

function canvasPointFromClient(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement | null,
) {
  if (!canvas) {
    return null;
  }

  return pointInRect(clientX, clientY, canvas.getBoundingClientRect());
}

function pointInRect(clientX: number, clientY: number, rect: DOMRect) {
  return {
    x: ((clientX - rect.left) / rect.width) * CANVAS_SIZE,
    y: ((clientY - rect.top) / rect.height) * CANVAS_SIZE,
  };
}

const tools = [
  { id: "pen", name: "Pen", icon: PenTool, key: "P" },
  { id: "select", name: "Select", icon: MousePointer2, key: "V" },
  { id: "eraser", name: "Eraser", icon: Eraser, key: "E" },
] as const;

const panels = [
  { id: "practice", label: "Practice", icon: BookOpen },
  { id: "matches", label: "Matches", icon: ScanLine },
  { id: "symbols", label: "Symbols", icon: Library },
  { id: "inspect", label: "Inspect", icon: SlidersHorizontal },
] as const;

export default function DrawingIdentifier({ initialPractice }: { initialPractice?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef<DrawingSnapshot | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const pointerRef = useRef<number | null>(null);
  const panRef = useRef<Point | null>(null);
  const movedRef = useRef(false);
  const activeStrokeRef = useRef<Stroke[]>([]);
  const interactionRef = useRef<InteractionState | null>(null);
  const activeSymbolIdRef = useRef<string | null>(null);
  const selectedCircleIdRef = useRef<string | null>(null);
  const selectedSymbolIdsRef = useRef<Set<string>>(new Set());
  const selectedCircleIdsRef = useRef<Set<string>>(new Set());
  const pasteCountRef = useRef(1);
  const insertCountRef = useRef(0);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const glowTimeoutsRef = useRef<number[]>([]);
  const referencePreparation = useRef<Promise<PreparedReference[]> | null>(null);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(() => new Map());
  const [symbols, setSymbols] = useState<DrawnSymbol[]>([]);
  const [circles, setCircles] = useState<CircleComponent[]>([]);
  const [importedInkLayers, setImportedInkLayers] = useState<ImportedInkLayer[]>([]);
  const [activeSymbolId, setActiveSymbolId] = useState<string | null>(null);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [selectedSymbolIds, setSelectedSymbolIds] = useState<Set<string>>(new Set());
  const [selectedCircleIds, setSelectedCircleIds] = useState<Set<string>>(new Set());
  const [activeType, setActiveType] = useState<"all" | SymbolType>("all");
  const [toolMode, setToolMode] = useState<ToolMode>("pen");
  const [status, setStatus] = useState("");
  const [history, setHistory] = useState<DrawingSnapshot[]>([]);
  const [practice, setPractice] = useState(initialPractice);
  const [guideVisible, setGuideVisible] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const matchRun = useRef<symbol | null>(null);
  const [matchSet, setMatchSet] = useState<{
    marks: Mark[];
    type: typeof activeType;
    items: MatchResult[];
  } | null>(null);
  const [preparedSymbols, setPreparedSymbols] = useState<PreparedReference[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);
  const [glowingCircleIds, setGlowingCircleIds] = useState<Set<string>>(new Set());
  const [selectionBox, setSelectionBox] = useState<SelectionBox | null>(null);
  const [importState, setImportState] = useState<ImportState | null>(null);
  const [panel, setPanel] = useState<(typeof panels)[number]["id"]>("practice");
  const [dataOpen, setDataOpen] = useState(false);
  const [browseGuides, setBrowseGuides] = useState(false);
  const [guideQuery, setGuideQuery] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [query, setQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [draftState, setDraftState] = useState<"checking" | "pending" | "active" | "unavailable">("checking");
  const [draftWarning, setDraftWarning] = useState("");
  const lastSaved = useRef<string | null>(null);
  // The route key stays fixed even after snapping a trace ends practice.
  const draftKey = initialPractice && references.some((item) => practiceKey(item) === initialPractice)
    ? workshopDraftKey + ":" + initialPractice : workshopDraftKey;
  const pendingDraft = draftState === "pending";
  const busy = Boolean(importState) || isDrawing || pendingDraft;

  useEffect(() => {
    activeSymbolIdRef.current = activeSymbolId;
  }, [activeSymbolId]);

  useEffect(() => {
    selectedCircleIdRef.current = selectedCircleId;
  }, [selectedCircleId]);

  useEffect(() => {
    selectedSymbolIdsRef.current = selectedSymbolIds;
  }, [selectedSymbolIds]);

  useEffect(() => {
    selectedCircleIdsRef.current = selectedCircleIds;
  }, [selectedCircleIds]);

  const activeSymbol = useMemo(
    () => activeDrawableSymbol(symbols, activeSymbolId),
    [activeSymbolId, symbols],
  );
  const selectedSymbol = useMemo(
    () => symbols.find((symbol) => symbol.id === activeSymbolId),
    [activeSymbolId, symbols],
  );
  const selectedCircle = useMemo(
    () => circles.find((circle) => circle.id === selectedCircleId),
    [circles, selectedCircleId],
  );

  const filteredMatches = !isDrawing && activeSymbol && matchSet?.marks === activeSymbol.marks && matchSet.type === activeType
    ? matchSet.items
    : [];
  const shelfSymbols = preparedSymbols.filter(
    (reference) => (activeType === "all" || reference.type === activeType) &&
      `${reference.name} ${categoryLabel(reference.category)}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  // A deep-linked guide can be drawn while the recognition index is still loading.
  const guide = (isReady ? preparedSymbols : references).find(
    (reference) => reference.assetPath && practiceKey(reference) === practice,
  );
  const hasInk = Boolean(symbols.length || circles.length || importedInkLayers.length);
  const selectedCount = selectedSymbolIds.size + selectedCircleIds.size;
  const hasSelection = selectedCount > 0;
  const recovery = useMemo(() => !guide && !isDrawing && toolMode === "pen" && activeSymbol
    ? ringRecovery(activeSymbol.marks, CIRCLE_LINE_WIDTH, MIN_SPELL_RADIUS) : null,
  [activeSymbol, guide, isDrawing, toolMode]);

  const checkDraft = useEffectEvent(() => {
    try {
      lastSaved.current = window.localStorage.getItem(draftKey);
      setDraftState(lastSaved.current === null ? "active" : "pending");
    } catch {
      setDraftState("unavailable");
      setDraftWarning("Local saving is off. Export your sketch to keep a copy.");
    }
  });

  useEffect(() => {
    const timer = window.setTimeout(() => checkDraft(), 0);
    return () => window.clearTimeout(timer);
  }, [draftKey]);

  const saveDraft = useEffectEvent((draft: WorkshopDraft | null) => {
    try {
      const raw = draft ? encodeWorkshopDraft(draft) : null;
      if (raw !== lastSaved.current) {
        // Another tab may have edited this page while it was open.
        if (window.localStorage.getItem(draftKey) !== lastSaved.current) {
          setDraftState("unavailable");
          setDraftWarning("Draft changed in another tab. Export this sketch before reloading.");
          return;
        }
        if (raw === null) window.localStorage.removeItem(draftKey);
        else window.localStorage.setItem(draftKey, raw);
        lastSaved.current = raw;
      }
      setDraftWarning("");
    } catch {
      setDraftWarning("Draft not saved. Export your sketch to keep a copy.");
    }
  });

  useEffect(() => {
    if (draftState !== "active" || isDrawing || importState) return;
    // Coalesce changes within a commit without delaying a save until after navigation.
    let current = true;
    queueMicrotask(() => {
      if (current) saveDraft(hasInk ? { symbols, circles, importedInkLayers, activeSymbolId, practice, guideVisible } : null);
    });
    return () => { current = false; };
  }, [activeSymbolId, circles, draftState, guideVisible, hasInk, importState, importedInkLayers,
    isDrawing, practice, symbols]);

  function restoreDrawing(snapshot: DrawingSnapshot) {
    setPractice(snapshot.practice);
    setGuideVisible(snapshot.guideVisible);
    activeSymbolIdRef.current = snapshot.activeSymbolId;
    selectedCircleIdRef.current = snapshot.selectedCircleId;
    selectedSymbolIdsRef.current = snapshot.selectedSymbolIds;
    selectedCircleIdsRef.current = snapshot.selectedCircleIds;
    setSymbols(snapshot.symbols);
    setCircles(snapshot.circles);
    setImportedInkLayers(snapshot.importedInkLayers);
    setActiveSymbolId(snapshot.activeSymbolId);
    setSelectedCircleId(snapshot.selectedCircleId);
    setSelectedSymbolIds(snapshot.selectedSymbolIds);
    setSelectedCircleIds(snapshot.selectedCircleIds);
    setMatchSet(null);
    setReplacing(false);
  }

  function resumeDraft() {
    if (lastSaved.current === null) return;
    try {
      const draft = decodeWorkshopDraft(lastSaved.current, preparedSymbols);
      const active = draft.symbols.find((item) => item.id === draft.activeSymbolId);
      restoreDrawing({
        ...draft,
        activeSymbolId: active?.id ?? null,
        selectedSymbolIds: new Set(active ? [active.id] : []),
        selectedCircleIds: new Set(),
        selectedCircleId: null,
      });
      setDraftState("active");
      setPanel(active?.marks.length ? "matches" : "inspect");
      setStatus("Draft restored. Pick up where you left off.");
    } catch {
      setDraftWarning("Could not restore this draft. Reload to retry or discard it to start over.");
    }
  }

  const updateMatches = useCallback(
    async (mode: "live" | "manual") => {
      if (!activeSymbol || drawingRef.current || !preparedSymbols.length) return;
      const run = Symbol();
      matchRun.current = run;
      const cancelled = () => Boolean(drawingRef.current) || run !== matchRun.current;
      const ranked = await rankMatches(
        activeSymbol.marks,
        preparedSymbols.filter((reference) => activeType === "all" || reference.type === activeType),
        Boolean(activeSymbol.imported),
        cancelled,
      );
      if (cancelled()) return;
      setMatchSet({ marks: activeSymbol.marks, type: activeType, items: ranked.slice(0, 6) });
      if (!ranked.length) setStatus("Draw a little more ink in the active symbol to see suggestions.");
      else if (mode === "manual") setStatus("Matches refreshed.");
    },
    [activeSymbol, activeType, preparedSymbols],
  );

  useEffect(() => {
    let cancelled = false;
    const preparation = prepareReferences(() => cancelled);
    referencePreparation.current = preparation;
    void preparation.then((prepared) => {
      if (!cancelled) {
        setPreparedSymbols(prepared);
        setIsReady(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const missingImages = useMemo(() => {
    const sources = new Set(importedInkLayers.map((layer) => layer.dataUrl));
    for (const symbol of symbols) {
      const src = symbol.replacement?.reference.assetPath;
      if (src) sources.add(src);
    }
    return [...sources].filter((src) => !images.has(src));
  }, [images, importedInkLayers, symbols]);

  useEffect(() => {
    if (!missingImages.length) return;
    let cancelled = false;
    void Promise.all(missingImages.map(async (src) => [src, await decodeImage(src)] as const))
      .then((loaded) => {
        if (!cancelled) setImages((current) => new Map([...current, ...loaded]));
      })
      .catch(() => {
        if (!cancelled) setStatus("An image could not be drawn. Undo to restore the canvas.");
      });
    return () => { cancelled = true; };
  }, [missingImages]);

  useEffect(() => {
    if (!canvasRef.current) return;
    drawWorkshopArt({
      symbols,
      circles,
      importedInkLayers,
      selectedSymbolId: toolMode === "select" ? activeSymbolId : null,
      selectedCircleId: toolMode === "select" ? selectedCircleId : null,
      selectedSymbolIds: toolMode === "select" ? selectedSymbolIds : new Set(),
      selectedCircleIds: toolMode === "select" ? selectedCircleIds : new Set(),
      selectionBox,
      glowingCircleIds,
      canvas: canvasRef.current,
      images,
    });
  }, [
    activeSymbolId,
    circles,
    glowingCircleIds,
    images,
    importedInkLayers,
    selectedCircleId,
    selectedCircleIds,
    selectedSymbolIds,
    selectionBox,
    symbols,
    toolMode,
  ]);

  function capture() {
    const canvas = createCanvas(CANVAS_SIZE * 4);
    drawWorkshopArt({ canvas, symbols, circles, importedInkLayers, images });
    return canvas;
  }

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      for (const timeoutId of glowTimeoutsRef.current) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  useEffect(() => {
    if (!isReady || !activeSymbol || importState || isDrawing || panel !== "matches") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void updateMatches("live");
    }, LIVE_MATCH_DELAY);

    return () => {
      window.clearTimeout(timeoutId);
      matchRun.current = null;
    };
  }, [activeSymbol, isDrawing, isReady, importState, panel, updateMatches]);

  function drawingSnapshot(): DrawingSnapshot {
    return {
      symbols, circles, importedInkLayers, selectedSymbolIds, selectedCircleIds,
      activeSymbolId, selectedCircleId, practice, guideVisible,
    };
  }

  function rememberDrawing(snapshot = drawingSnapshot()) {
    setHistory((previous) => [...previous.slice(-39), snapshot]);
  }

  function chooseTool(next: ToolMode) {
    setToolMode(next);
    setReplacing(false);
    setPanel(next === "select" ? "inspect" : "matches");
    setStatus("");
  }

  function practiceMark(reference?: PreparedReference) {
    setPractice(reference && practiceKey(reference));
    setGuideVisible(true);
    if (reference) {
      setActiveType("all");
      startNewSymbol();
      setPanel("practice");
      setBrowseGuides(false);
      setGuideQuery("");
      setStatus("");
    } else {
      chooseTool("pen");
    }
    canvasViewportRef.current?.scrollIntoView?.({ block: "nearest" });
  }

  function startNewSymbol() {
    setSingleSelection(null);
    chooseTool("pen");
    setMatchSet(null);
    setStatus("Start drawing the next symbol.");
  }

  function setSingleSelection(hit: ReturnType<typeof hitTestComponents>) {
    const nextSymbolId = hit?.type === "symbol" ? hit.id : null;
    const nextCircleId = hit?.type === "circle" ? hit.id : null;

    activeSymbolIdRef.current = nextSymbolId;
    selectedCircleIdRef.current = nextCircleId;
    selectedSymbolIdsRef.current = nextSymbolId ? new Set([nextSymbolId]) : new Set();
    selectedCircleIdsRef.current = nextCircleId ? new Set([nextCircleId]) : new Set();
    setActiveSymbolId(nextSymbolId);
    setSelectedCircleId(nextCircleId);
    setSelectedSymbolIds(nextSymbolId ? new Set([nextSymbolId]) : new Set());
    setSelectedCircleIds(nextCircleId ? new Set([nextCircleId]) : new Set());
  }

  function toggleSelection(hit: ReturnType<typeof hitTestComponents>) {
    if (!hit) {
      return;
    }

    if (hit.type === "symbol") {
      const nextSymbols = new Set(selectedSymbolIdsRef.current);

      if (nextSymbols.has(hit.id)) {
        nextSymbols.delete(hit.id);
      } else {
        nextSymbols.add(hit.id);
      }

      selectedSymbolIdsRef.current = nextSymbols;
      setSelectedSymbolIds(nextSymbols);
      setActiveSymbolId(nextSymbols.has(hit.id) ? hit.id : nextSymbols.values().next().value ?? null);
      activeSymbolIdRef.current = nextSymbols.has(hit.id) ? hit.id : nextSymbols.values().next().value ?? null;
      return;
    }

    const nextCircles = new Set(selectedCircleIdsRef.current);

    if (nextCircles.has(hit.id)) {
      nextCircles.delete(hit.id);
    } else {
      nextCircles.add(hit.id);
    }

    selectedCircleIdsRef.current = nextCircles;
    setSelectedCircleIds(nextCircles);
    setSelectedCircleId(nextCircles.has(hit.id) ? hit.id : nextCircles.values().next().value ?? null);
    selectedCircleIdRef.current = nextCircles.has(hit.id) ? hit.id : nextCircles.values().next().value ?? null;
  }

  function selectComponentAt(point: Point) {
    const hit = hitTestComponents(point, symbols, circles);

    setSingleSelection(hit);
    chooseTool("select");
    setStatus(hit ? "Selected component." : "No component selected.");
  }

  function eraseAtPoint(point: Point) {
    setSymbols((current) =>
      current
        .map((symbol) => eraseSymbolInk(symbol, point, ERASER_LINE_WIDTH / 2))
        .filter((symbol): symbol is DrawnSymbol => Boolean(symbol)),
    );
    setCircles((current) =>
      reparentCircles(
        current
          .map((circle) => eraseCircleInk(circle, point, ERASER_LINE_WIDTH / 2))
          .filter((circle): circle is CircleComponent => Boolean(circle)),
      ),
    );
    activeSymbolIdRef.current = null;
    selectedCircleIdRef.current = null;
    selectedSymbolIdsRef.current = new Set();
    selectedCircleIdsRef.current = new Set();
    setActiveSymbolId(null);
    setSelectedCircleId(null);
    setSelectedSymbolIds(new Set());
    setSelectedCircleIds(new Set());
    setMatchSet(null);
    setStatus("Erased ink.");
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    if (pendingDraft || importState || drawingRef.current || event.isPrimary === false || event.button === 1) return;
    const point = canvasPoint(event, canvasRef.current);

    if (!point) {
      return;
    }

    if (event.button === 2) {
      event.preventDefault();
      selectComponentAt(point);
      return;
    }

    if (toolMode !== "select" && !isInsideCanvasCircle(point)) {
      setStatus("Draw inside the circular canvas.");
      return;
    }

    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    pointerRef.current = event.pointerId;
    movedRef.current = false;
    drawingRef.current = drawingSnapshot();
    setIsDrawing(true);

    if (toolMode === "pan") {
      panRef.current = { x: event.clientX, y: event.clientY };
      return;
    }
    setReplacing(false);
    if (toolMode === "select") {
      setPanel("inspect");
      const hit = hitTestComponents(point, symbols, circles);
      const isAdditive = event.ctrlKey || event.metaKey || event.shiftKey;

      if (isAdditive && hit) {
        toggleSelection(hit);
        setToolMode("select");
        setMatchSet(null);
        setStatus("Selection updated.");
        return;
      }

      if (
        hit &&
        selectedCount > 1 &&
        ((hit.type === "symbol" && selectedSymbolIds.has(hit.id)) ||
          (hit.type === "circle" && selectedCircleIds.has(hit.id)))
      ) {
        const moveIds = expandedMoveSelectionIds();

        interactionRef.current = {
          mode: "move-selection",
          lastPoint: point,
          ...moveIds,
        };
        setStatus(`Moving ${selectedCount} selected component${selectedCount === 1 ? "" : "s"}.`);
        return;
      }

      const handle = selectedHandleAt(point, selectedSymbol, selectedCircle);

      if (handle) {
        if (handle.mode === "move-symbol") {
          interactionRef.current = { ...handle, lastPoint: point };
        } else if (handle.mode === "move-circle") {
          const groupIds = circleGroupIds(handle.id, circles);

          interactionRef.current = {
            ...handle,
            lastPoint: point,
            circleIds: [...groupIds],
            symbolIds: symbolIdsInCircleGroup(groupIds, symbols, circles),
          };
        } else if (handle.mode === "resize-symbol") {
          const symbol = symbols.find((item) => item.id === handle.id);

          interactionRef.current = {
            ...handle,
            startDistance: Math.max(1, distanceBetween(handle.center, point)),
            startScale: symbol?.scale ?? 1,
          };
        } else if (handle.mode === "resize-circle") {
          interactionRef.current = handle;
        } else if (handle.mode === "rotate-symbol") {
          const symbol = symbols.find((item) => item.id === handle.id);

          interactionRef.current = {
            ...handle,
            startAngle: angleBetween(handle.center, point),
            startRotation: symbol?.rotation ?? 0,
          };
        } else {
          const circle = circles.find((item) => item.id === handle.id);

          interactionRef.current = {
            ...handle,
            startAngle: angleBetween(handle.center, point),
            startRotation: circle?.rotation ?? 0,
          };
        }

        setStatus("Drag the selected component handle.");
        return;
      }

      if (hit) {
        setSingleSelection(hit);
        if (hit.type === "symbol") {
          interactionRef.current = { mode: "move-symbol", id: hit.id, lastPoint: point };
        } else {
          const group = circleGroupIds(hit.id, circles);
          interactionRef.current = {
            mode: "move-circle", id: hit.id, lastPoint: point,
            circleIds: [...group], symbolIds: symbolIdsInCircleGroup(group, symbols, circles),
          };
        }
        setStatus("Selected component.");
        return;
      }

      interactionRef.current = {
        mode: "box-select",
        startPoint: point,
        currentPoint: point,
        additive: isAdditive,
      };
      setSelectionBox({ start: point, current: point });
      if (!isAdditive) {
        setSingleSelection(null);
      }
      setMatchSet(null);
      setStatus("Drag to select components.");
      return;
    }

    setPanel("matches");
    if (toolMode === "eraser") {
      movedRef.current = true;
      eraseAtPoint(point);
      return;
    }

    activeStrokeRef.current = [[point]];
    setStatus("");
    queuePreview();
  }

  function selectFromCanvasClientPoint(clientX: number, clientY: number) {
    if (drawingRef.current || importState) return;
    const point = canvasPointFromClient(
      clientX,
      clientY,
      canvasRef.current,
    );

    if (!point) {
      return;
    }

    selectComponentAt(point);
  }

  function handleCanvasMouseDown(event: ReactMouseEvent<HTMLCanvasElement>) {
    if (event.button !== 2) {
      return;
    }

    event.preventDefault();
    selectFromCanvasClientPoint(event.clientX, event.clientY);
  }

  function handleCanvasContextMenu(event: ReactMouseEvent<HTMLCanvasElement>) {
    event.preventDefault();
    selectFromCanvasClientPoint(event.clientX, event.clientY);
  }

  function expandedMoveSelectionIds() {
    const circleIds = new Set(selectedCircleIdsRef.current);
    const symbolIds = new Set(selectedSymbolIdsRef.current);

    for (const circleIdValue of selectedCircleIdsRef.current) {
      const groupIds = circleGroupIds(circleIdValue, circles);

      for (const groupId of groupIds) {
        circleIds.add(groupId);
      }

      for (const symbolIdValue of symbolIdsInCircleGroup(groupIds, symbols, circles)) {
        symbolIds.add(symbolIdValue);
      }
    }

    return {
      circleIds: [...circleIds],
      symbolIds: [...symbolIds],
    };
  }

  function updateInteraction(point: Point) {
    const interaction = interactionRef.current;

    if (!interaction) {
      return;
    }

    if (interaction.mode === "box-select") {
      interactionRef.current = { ...interaction, currentPoint: point };
      setSelectionBox({ start: interaction.startPoint, current: point });
      return;
    }

    if (interaction.mode === "move-selection") {
      const dx = point.x - interaction.lastPoint.x;
      const dy = point.y - interaction.lastPoint.y;
      const circleIds = new Set(interaction.circleIds);
      const symbolIds = new Set(interaction.symbolIds);

      interactionRef.current = { ...interaction, lastPoint: point };
      setSymbols((current) =>
        current.map((symbol) =>
          symbolIds.has(symbol.id) ? moveSymbol(symbol, dx, dy) : symbol,
        ),
      );
      setCircles((current) =>
        reparentCircles(
          current.map((circle) =>
            circleIds.has(circle.id) ? moveCircle(circle, dx, dy) : circle,
          ),
        ),
      );
      return;
    }

    if (interaction.mode === "move-symbol") {
      const dx = point.x - interaction.lastPoint.x;
      const dy = point.y - interaction.lastPoint.y;

      interactionRef.current = { ...interaction, lastPoint: point };
      setSymbols((current) =>
        current.map((symbol) =>
          symbol.id === interaction.id ? moveSymbol(symbol, dx, dy) : symbol,
        ),
      );
      return;
    }

    if (interaction.mode === "move-circle") {
      const dx = point.x - interaction.lastPoint.x;
      const dy = point.y - interaction.lastPoint.y;
      const circleIds = new Set(interaction.circleIds);
      const symbolIds = new Set(interaction.symbolIds);

      interactionRef.current = { ...interaction, lastPoint: point };
      setSymbols((current) =>
        current.map((symbol) =>
          symbolIds.has(symbol.id) ? moveSymbol(symbol, dx, dy) : symbol,
        ),
      );
      setCircles((current) =>
        reparentCircles(
          current.map((circle) =>
            circleIds.has(circle.id) ? moveCircle(circle, dx, dy) : circle,
          ),
        ),
      );
      return;
    }

    if (interaction.mode === "resize-symbol") {
      const ratio =
        distanceBetween(interaction.center, point) / Math.max(1, interaction.startDistance);

      setSymbols((current) =>
        current.map((symbol) =>
          symbol.id === interaction.id
            ? scaleSymbol(symbol, interaction.center, ratio, interaction.startScale)
            : symbol,
        ),
      );
      return;
    }

    if (interaction.mode === "resize-circle") {
      setCircles((current) =>
        reparentCircles(
          current.map((circle) =>
            circle.id === interaction.id
              ? scaleCircle(
                  circle,
                  Math.max(
                    12,
                    Math.min(CANVAS_SIZE, distanceBetween(interaction.center, point)),
                  ),
                )
              : circle,
          ),
        ),
      );
      return;
    }

    if (interaction.mode === "rotate-symbol") {
      const delta = angleBetween(interaction.center, point) - interaction.startAngle;

      setSymbols((current) =>
        current.map((symbol) =>
          symbol.id === interaction.id
            ? rotateSymbol(symbol, interaction.center, interaction.startRotation + delta)
            : symbol,
        ),
      );
      return;
    }

    const delta = angleBetween(interaction.center, point) - interaction.startAngle;

    setCircles((current) =>
      reparentCircles(
        current.map((circle) =>
          circle.id === interaction.id
            ? rotateCircle(circle, interaction.startRotation + delta)
            : circle,
        ),
      ),
    );
  }

  function queuePreview() {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      const context = previewRef.current?.getContext("2d");
      if (!context || !activeStrokeRef.current.length) return;
      context.setTransform(DISPLAY_SCALE, 0, 0, DISPLAY_SCALE, 0, 0);
      context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      for (const segment of activeStrokeRef.current) {
        drawMark(context, { tool: "pen", points: smoothStroke(segment) },
          activeSymbol?.imported ? IMPORT_LINE_WIDTH : DRAW_LINE_WIDTH);
      }
    });
  }

  function collectPenSamples(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const segments = activeStrokeRef.current;
    function append(sample: { clientX: number; clientY: number }) {
      const point = pointInRect(sample.clientX, sample.clientY, rect);
      const stroke = segments[segments.length - 1];
      const last = stroke.at(-1);
      if (!isInsideCanvasCircle(point)) {
        if (last) segments.push([]);
      } else if (!last || last.x !== point.x || last.y !== point.y) {
        stroke.push(point);
      }
    }
    event.nativeEvent.getCoalescedEvents?.().forEach(append);
    append(event);
  }

  function continueDrawing(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || event.pointerId !== pointerRef.current) {
      return;
    }

    if (activeStrokeRef.current.length) {
      collectPenSamples(event);
      queuePreview();
      return;
    }

    const viewport = canvasViewportRef.current;
    if (panRef.current && viewport) {
      viewport.scrollLeft += panRef.current.x - event.clientX;
      viewport.scrollTop += panRef.current.y - event.clientY;
      panRef.current = { x: event.clientX, y: event.clientY };
      return;
    }

    const point = canvasPoint(event, canvasRef.current);

    if (!point) {
      return;
    }

    if (interactionRef.current) {
      movedRef.current = interactionRef.current.mode !== "box-select";
      updateInteraction(point);
      return;
    }

    if (toolMode === "eraser" && isInsideCanvasCircle(point)) {
      eraseAtPoint(point);
    }
  }

  function triggerCircleGlow(id: string) {
    setGlowingCircleIds((current) => new Set(current).add(id));
    const timeoutId = window.setTimeout(() => {
      setGlowingCircleIds((current) => {
        const next = new Set(current);

        next.delete(id);
        return next;
      });
    }, 900);

    glowTimeoutsRef.current = [...glowTimeoutsRef.current, timeoutId];
  }

  function storeClosedSpellBoundary(stroke: Stroke) {
    const estimate = fitCircleFromStroke(stroke);

    if (!estimate || !estimate.closed || estimate.radius < MIN_SPELL_RADIUS) {
      return false;
    }

    const nextCircle = {
      ...estimate,
      id: circleId(),
      sealed: true,
    };

    setCircles((current) => reparentCircles([...current, nextCircle]));
    triggerCircleGlow(nextCircle.id);
    setSingleSelection({ type: "circle", id: nextCircle.id });
    setMatchSet(null);
    setStatus(`Spell circle sealed · ${Math.round(nextCircle.perfection * 100)}% quality. Draw inside to add a mark.`);

    return true;
  }

  function endGesture() {
    const pointerId = pointerRef.current;
    drawingRef.current = null;
    pointerRef.current = null;
    panRef.current = null;
    interactionRef.current = null;
    activeStrokeRef.current = [];
    setIsDrawing(false);
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    previewRef.current?.getContext("2d")?.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const canvas = canvasRef.current;
    if (pointerId != null && canvas?.hasPointerCapture?.(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
  }

  function cancelGesture() {
    const before = drawingRef.current;
    if (!before) return;
    endGesture();
    setSelectionBox(null);
    restoreDrawing(before);
    setStatus("Edit cancelled.");
  }

  function stopDrawing(event: PointerEvent<HTMLCanvasElement>) {
    const before = drawingRef.current;
    if (!before || event.pointerId !== pointerRef.current) return;
    if (event.type !== "pointerup") {
      cancelGesture();
      return;
    }

    if (activeStrokeRef.current.length) {
      collectPenSamples(event);
      const marks = activeStrokeRef.current.filter((segment) => segment.length).map<Mark>(
        (segment) => ({ tool: "pen", points: smoothStroke(segment) }),
      );
      rememberDrawing(before);
      if (guide || marks.length !== 1 || !storeClosedSpellBoundary(marks[0].points)) {
        if (activeSymbol) {
          updateSelectedSymbol((symbol) => ({ ...symbol, marks: [...symbol.marks, ...marks] }));
        } else {
          const next = { ...defaultSymbol(symbolId(), marks[0]), marks };
          setSingleSelection({ type: "symbol", id: next.id });
          setSymbols((current) => [...current, next]);
        }
      }
    } else if (movedRef.current) {
      rememberDrawing(before);
    }

    if (interactionRef.current) {
      const interaction = interactionRef.current;

      if (interaction.mode === "box-select") {
        const box = selectionRectFromPoints(interaction.startPoint, interaction.currentPoint);
        const dragged =
          Math.abs(box.maxX - box.minX) > 6 || Math.abs(box.maxY - box.minY) > 6;

        if (dragged) {
          const ids = componentIdsInSelectionBox(box, symbols, circles);
          const nextSymbolIds = interaction.additive
            ? new Set([...selectedSymbolIdsRef.current, ...ids.symbolIds])
            : new Set(ids.symbolIds);
          const nextCircleIds = interaction.additive
            ? new Set([...selectedCircleIdsRef.current, ...ids.circleIds])
            : new Set(ids.circleIds);
          const nextActiveId = nextSymbolIds.values().next().value ?? null;
          const nextCircleId = nextActiveId
            ? null
            : nextCircleIds.values().next().value ?? null;

          selectedSymbolIdsRef.current = nextSymbolIds;
          selectedCircleIdsRef.current = nextCircleIds;
          activeSymbolIdRef.current = nextActiveId;
          selectedCircleIdRef.current = nextCircleId;
          setSelectedSymbolIds(nextSymbolIds);
          setSelectedCircleIds(nextCircleIds);
          setActiveSymbolId(nextActiveId);
          setSelectedCircleId(nextCircleId);
          setStatus(
            `Selected ${nextSymbolIds.size + nextCircleIds.size} component${
              nextSymbolIds.size + nextCircleIds.size === 1 ? "" : "s"
            }.`,
          );
        } else if (!interaction.additive) {
          setSingleSelection(null);
          setStatus("Selection cleared.");
        }

        setSelectionBox(null);
      }

    }
    endGesture();
  }

  function applyMatch(match: MatchResult) {
    if (!activeSymbol || drawingRef.current || !filteredMatches.includes(match)) {
      return;
    }

    const rect = replacementRect(activeSymbol.marks, activeSymbol.imported ? IMPORT_LINE_WIDTH : DRAW_LINE_WIDTH);

    if (!rect) {
      return;
    }

    rememberDrawing();
    setSymbols((current) =>
      current.map((symbol) =>
        symbol.id === activeSymbol.id
          ? {
              ...symbol,
              marks: [],
              scale: 1,
              rotation: match.detectedRotation,
              parentCircleId: findContainingCircle(
                {
                  x: rect.x + rect.size / 2,
                  y: rect.y + rect.size / 2,
                },
                circles,
              ),
              replacement: {
                reference: match,
                rect,
              },
            }
          : symbol,
      ),
    );
    selectedSymbolIdsRef.current = new Set([activeSymbol.id]);
    selectedCircleIdsRef.current = new Set();
    setSelectedSymbolIds(new Set([activeSymbol.id]));
    setSelectedCircleIds(new Set());
    setMatchSet(null);
    setPractice(undefined);
    setStatus(`Snapped to ${match.name}. Use Select to move it.`);
  }

  function insertPreparedSymbol(reference: PreparedReference) {
    rememberDrawing();
    const size = 74;
    const stagger = (insertCountRef.current % 7) * 14;
    const center = selectedCircle?.center ?? {
      x: CANVAS_CENTER.x + stagger,
      y: CANVAS_CENTER.y + stagger,
    };
    const rect = {
      x: Math.max(0, Math.min(CANVAS_SIZE - size, center.x - size / 2)),
      y: Math.max(0, Math.min(CANVAS_SIZE - size, center.y - size / 2)),
      size,
    };
    const nextSymbol: DrawnSymbol = {
      id: symbolId(),
      marks: [],
      rotation: 0,
      scale: 1,
      parentCircleId: findContainingCircle(
        {
          x: rect.x + rect.size / 2,
          y: rect.y + rect.size / 2,
        },
        circles,
      ),
      tweaks: {
        inverted: false,
        power: 1,
      },
      replacement: {
        reference,
        rect,
      },
    };

    insertCountRef.current += 1;
    setSymbols((current) => [...current, nextSymbol]);
    activeSymbolIdRef.current = nextSymbol.id;
    selectedCircleIdRef.current = null;
    selectedSymbolIdsRef.current = new Set([nextSymbol.id]);
    selectedCircleIdsRef.current = new Set();
    setActiveSymbolId(nextSymbol.id);
    setSelectedCircleId(null);
    setSelectedSymbolIds(new Set([nextSymbol.id]));
    setSelectedCircleIds(new Set());
    chooseTool("select");
    canvasViewportRef.current?.scrollIntoView?.({ block: "nearest" });
    setMatchSet(null);
    setStatus(`Placed ${reference.name} on the canvas.`);
  }

  async function importSpellImage(file: File) {
    const updateImportState = async (nextState: ImportState) => {
      setImportState(nextState);
      setStatus(`${nextState.phase}: ${nextState.detail}`);
      await waitForPaint();
    };

    await updateImportState({
      phase: "Importing spell",
      detail: "Loading image...",
      progress: 0.08,
    });

    const url = URL.createObjectURL(file);
    const image = new window.Image();

    try {
      image.src = url;
      await image.decode();
    } finally {
      URL.revokeObjectURL(url);
    }

    const importCanvas = createCanvas(CANVAS_SIZE);
    const context = importCanvas.getContext("2d", { willReadFrequently: true });

    if (!context) {
      throw new Error("Canvas not available");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    await updateImportState({
      phase: "Importing spell",
      detail: "Fitting image into the spell circle...",
      progress: 0.16,
    });

    const scale = Math.min(CANVAS_SIZE / image.naturalWidth, CANVAS_SIZE / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const x = (CANVAS_SIZE - width) / 2;
    const y = (CANVAS_SIZE - height) / 2;

    context.drawImage(image, x, y, width, height);

    const imageData = context.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    await updateImportState({
      phase: "Importing spell",
      detail: "Vectorizing black ink...",
      progress: 0.26,
    });
    const outerCircle = outerCircleFromImportedInk(imageData);
    const ignoredCircleStrokes = outerCircle ? [outerCircle] : [];
    const visited = new Uint8Array(CANVAS_SIZE * CANVAS_SIZE);
    const isInk = (px: number, py: number) => {
      if (px < 0 || py < 0 || px >= CANVAS_SIZE || py >= CANVAS_SIZE) {
        return false;
      }

      const index = (py * CANVAS_SIZE + px) * 4;
      const darkness =
        255 -
        (imageData.data[index] + imageData.data[index + 1] + imageData.data[index + 2]) /
          3;

      if (imageData.data[index + 3] <= 24 || darkness <= 70) {
        return false;
      }

      if (ignoredCircleStrokes.some((circle) =>
        pointIsOnImportedCircleStroke({ x: px, y: py }, circle),
      )) {
        imageData.data[index + 3] = 0;
        return false;
      }
      return true;
    };
    const components: Point[][] = [];

    for (let py = 0; py < CANVAS_SIZE; py += 1) {
      if (py % 32 === 0) {
        await updateImportState({
          phase: "Importing spell",
          detail: `Finding ink components (${Math.round((py / CANVAS_SIZE) * 100)}%)...`,
          progress: 0.28 + (py / CANVAS_SIZE) * 0.24,
        });
      }

      for (let px = 0; px < CANVAS_SIZE; px += 1) {
        const startIndex = py * CANVAS_SIZE + px;

        if (visited[startIndex] || !isInk(px, py)) {
          continue;
        }

        const queue = [{ x: px, y: py }];
        const points: Point[] = [];
        visited[startIndex] = 1;

        while (queue.length > 0) {
          const point = queue.pop();

          if (!point) {
            continue;
          }

          points.push(point);

          for (const next of [
            { x: point.x + 1, y: point.y },
            { x: point.x - 1, y: point.y },
            { x: point.x, y: point.y + 1 },
            { x: point.x, y: point.y - 1 },
          ]) {
            const nextIndex = next.y * CANVAS_SIZE + next.x;

            if (
              next.x < 0 ||
              next.y < 0 ||
              next.x >= CANVAS_SIZE ||
              next.y >= CANVAS_SIZE ||
              visited[nextIndex] ||
              !isInk(next.x, next.y)
            ) {
              continue;
            }

            visited[nextIndex] = 1;
            queue.push(next);
          }
        }

        if (points.length >= MIN_IMPORT_PIXELS) {
          components.push(points);
        }
      }
    }

    await updateImportState({
      phase: "Importing spell",
      detail: `Found ${components.length} ink component${components.length === 1 ? "" : "s"}.`,
      progress: 0.54,
    });

    const importedCircles: CircleComponent[] = outerCircle ? [outerCircle] : [];
    const importedSymbols: DrawnSymbol[] = [];
    // An import can start before the library loads. Classify every component against the same index.
    const referencesToMatch = (await referencePreparation.current) ?? preparedSymbols;
    let attemptedMatches = 0;
    let skippedStructuralComponents = 0;

    for (const [componentIndex, points] of components.entries()) {
      if (componentIndex % 4 === 0) {
        await updateImportState({
          phase: "Importing spell",
          detail: `Classifying component ${componentIndex + 1} of ${components.length}...`,
          progress: 0.56 + (componentIndex / Math.max(1, components.length)) * 0.32,
        });
      }

      // A dense image can have more pixels than a spread call can handle.
      const bounds = marksBounds([{ tool: "pen", points }]);
      if (!bounds) continue;
      const rect = rectFromBounds(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY);
      const circle = circleFromImportedComponent(points, rect);

      if (!circle && !shouldCreateImportedComponent(points, rect)) {
        skippedStructuralComponents += 1;
        continue;
      }
      // Keep only non-editable ink on the backing layer. Otherwise moving or
      // deleting a traced component reveals a duplicate in its old position.
      for (const point of points) {
        imageData.data[(point.y * CANVAS_SIZE + point.x) * 4 + 3] = 0;
      }
      if (circle) {
        if (!importedCircles.some((importedCircle) => circlesAreSimilar(importedCircle, circle))) {
          importedCircles.push(circle);
        }
        continue;
      }

      const marks = marksFromImportedPixels(points);
      const canMatch =
        shouldAttemptImportMatch(points, rect) &&
        attemptedMatches < IMPORT_SYMBOL_MATCH_LIMIT;
      const match = canMatch ? await bestReferenceMatch(marks, referencesToMatch) : null;
      const center = {
        x: rect.x + rect.size / 2,
        y: rect.y + rect.size / 2,
      };

      if (canMatch) {
        attemptedMatches += 1;
      }

      const confidentShape = isConfidentImportMatch(match);
      const confidentMatch = confidentShape && !match?.ambiguous;

      importedSymbols.push({
        id: symbolId(),
        marks: confidentMatch ? [] : marks,
        rotation:
          confidentMatch && match
            ? match.detectedRotation
            : estimateComponentRotation(points),
        scale: 1,
        tweaks: {
          inverted: false,
          power: 1,
        },
        annotation: defaultAnnotation(),
        imported: {
          source: "image",
          confidence: Number((match?.score ?? 0).toFixed(3)),
          matchId: confidentMatch ? match?.id : undefined,
          matchName: confidentMatch ? match?.name : confidentShape ? "Ambiguous; choose a symbol" : undefined,
          bounds: rect,
        },
        replacement:
          confidentMatch && match
            ? {
                reference: match,
                rect,
              }
            : undefined,
        parentCircleId: findContainingCircle(center, importedCircles),
      });
    }

    const nextCircles = reparentCircles([...circles, ...importedCircles]);
    const nextSymbols = importedSymbols.map((symbol) => ({
      ...symbol,
      parentCircleId: findContainingCircle(symbolCenter(symbol), nextCircles),
    }));

    await updateImportState({
      phase: "Importing spell",
      detail: "Placing spell on the canvas...",
      progress: 0.94,
    });

    const importedLayerDataUrl = thresholdLayerDataUrl(imageData);
    if (!importedLayerDataUrl && !nextSymbols.length && !importedCircles.length) {
      setStatus("No dark ink found. Try a higher contrast image.");
      setImportState(null);
      return;
    }
    rememberDrawing();
    setCircles(nextCircles);
    if (importedLayerDataUrl) {
      setImportedInkLayers((current) => [
        ...current,
        {
          id: `import-layer-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          dataUrl: importedLayerDataUrl,
        },
      ]);
    }
    setSymbols((current) => [...current, ...nextSymbols]);
    setActiveSymbolId(nextSymbols[0]?.id ?? null);
    activeSymbolIdRef.current = nextSymbols[0]?.id ?? null;
    setSelectedCircleId(nextSymbols.length === 0 ? nextCircles[0]?.id ?? null : null);
    selectedCircleIdRef.current = nextSymbols.length === 0 ? nextCircles[0]?.id ?? null : null;
    setSelectedSymbolIds(nextSymbols[0] ? new Set([nextSymbols[0].id]) : new Set());
    selectedSymbolIdsRef.current = nextSymbols[0] ? new Set([nextSymbols[0].id]) : new Set();
    setSelectedCircleIds(
      nextSymbols.length === 0 && nextCircles[0] ? new Set([nextCircles[0].id]) : new Set(),
    );
    selectedCircleIdsRef.current =
      nextSymbols.length === 0 && nextCircles[0] ? new Set([nextCircles[0].id]) : new Set();
    chooseTool("select");
    setPractice(undefined);
    setMatchSet(null);
    changeZoom(1);
    setImportState(null);
    setStatus(`Imported: ${importedCircles.length} circles, ${nextSymbols.length} symbols, ${skippedStructuralComponents} ink shapes.`);
  }

  function handleImportImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (file.type && !file.type.startsWith("image/")) {
      setStatus("Choose an image file to import.");
      event.target.value = "";
      return;
    }
    importSpellImage(file).catch(() => {
      setImportState(null);
      setStatus("Could not import that image.");
    });
    event.target.value = "";
  }

  function copySelection() {
    if (selectedCount > 1) {
      const selectedSymbols = symbols
        .filter((symbol) => selectedSymbolIds.has(symbol.id))
        .map((symbol) => cloneSymbolWithOffset(symbol, { x: 0, y: 0 }, symbol.id, symbol.parentCircleId));
      const selectedCircles = circles
        .filter((circle) => selectedCircleIds.has(circle.id))
        .map((circle) =>
          cloneCircleWithOffset(circle, { x: 0, y: 0 }, circle.id, circle.parentCircleId),
        );

      setClipboard({
        type: "selection",
        circles: selectedCircles,
        symbols: selectedSymbols,
      });
      pasteCountRef.current = 1;
      setStatus(`Copied ${selectedSymbols.length + selectedCircles.length} selected components.`);
      return;
    }

    if (selectedSymbol) {
      setClipboard({
        type: "symbol",
        symbol: cloneSymbolWithOffset(selectedSymbol, { x: 0, y: 0 }, selectedSymbol.id),
      });
      pasteCountRef.current = 1;
      setStatus("Copied selected symbol.");
      return;
    }

    if (selectedCircle) {
      const groupIds = circleGroupIds(selectedCircle.id, circles);
      const copiedCircles = circles
        .filter((circle) => groupIds.has(circle.id))
        .map((circle) => cloneCircleWithOffset(
          circle,
          { x: 0, y: 0 },
          circle.id,
          circle.parentCircleId,
        ));
      const copiedSymbols = symbols
        .filter((symbol) => {
          const parentId = symbolParentId(symbol, circles);

          return Boolean(parentId && groupIds.has(parentId));
        })
        .map((symbol) =>
          cloneSymbolWithOffset(
            symbol,
            { x: 0, y: 0 },
            symbol.id,
            symbolParentId(symbol, circles),
          ),
        );

      setClipboard({
        type: "spell",
        rootCircleId: selectedCircle.id,
        circles: copiedCircles,
        symbols: copiedSymbols,
      });
      pasteCountRef.current = 1;
      setStatus(
        `Copied spell boundary with ${copiedSymbols.length + copiedCircles.length - 1} nested component${
          copiedSymbols.length + copiedCircles.length - 1 === 1 ? "" : "s"
        }.`,
      );
    }
  }

  function pasteClipboard() {
    if (!clipboard) {
      return;
    }

    rememberDrawing();
    const offset = pasteOffsetFor(clipboard, pasteCountRef.current);
    pasteCountRef.current += 1;

    if (clipboard.type === "symbol") {
      const pastedSymbol = cloneSymbolWithOffset(clipboard.symbol, offset);
      const nextParentId = findContainingCircle(symbolCenter(pastedSymbol), circles);
      const nextSymbol = {
        ...pastedSymbol,
        parentCircleId: nextParentId,
      };

      setSymbols((current) => [...current, nextSymbol]);
      activeSymbolIdRef.current = nextSymbol.id;
      selectedCircleIdRef.current = null;
      selectedSymbolIdsRef.current = new Set([nextSymbol.id]);
      selectedCircleIdsRef.current = new Set();
      setActiveSymbolId(nextSymbol.id);
      setSelectedCircleId(null);
      setSelectedSymbolIds(new Set([nextSymbol.id]));
      setSelectedCircleIds(new Set());
      chooseTool("select");
      setMatchSet(null);
      setStatus("Pasted symbol copy.");
      return;
    }

    if (clipboard.type === "selection") {
      const circleIdMap = new Map(
        clipboard.circles.map((circle) => [circle.id, circleId()] as const),
      );
      const pastedCircles = clipboard.circles.map((circle) =>
        cloneCircleWithOffset(
          circle,
          offset,
          circleIdMap.get(circle.id) ?? circleId(),
          circle.parentCircleId ? circleIdMap.get(circle.parentCircleId) : undefined,
        ),
      );
      const nextCircles = reparentCircles([...circles, ...pastedCircles]);
      const pastedSymbols = clipboard.symbols.map((symbol) => {
        const pastedSymbol = cloneSymbolWithOffset(
          symbol,
          offset,
          symbolId(),
          symbol.parentCircleId ? circleIdMap.get(symbol.parentCircleId) : undefined,
        );

        return {
          ...pastedSymbol,
          parentCircleId:
            pastedSymbol.parentCircleId ??
            findContainingCircle(symbolCenter(pastedSymbol), nextCircles),
        };
      });
      const nextSymbolIds = new Set(pastedSymbols.map((symbol) => symbol.id));
      const nextCircleIds = new Set(pastedCircles.map((circle) => circle.id));
      const nextActiveId = nextSymbolIds.values().next().value ?? null;
      const nextCircleId = nextActiveId ? null : nextCircleIds.values().next().value ?? null;

      setCircles(nextCircles);
      setSymbols((current) => [...current, ...pastedSymbols]);
      activeSymbolIdRef.current = nextActiveId;
      selectedCircleIdRef.current = nextCircleId;
      selectedSymbolIdsRef.current = nextSymbolIds;
      selectedCircleIdsRef.current = nextCircleIds;
      setActiveSymbolId(nextActiveId);
      setSelectedCircleId(nextCircleId);
      setSelectedSymbolIds(nextSymbolIds);
      setSelectedCircleIds(nextCircleIds);
      chooseTool("select");
      setMatchSet(null);
      setStatus(`Pasted ${pastedSymbols.length + pastedCircles.length} selected components.`);
      return;
    }

    const idMap = new Map(
      clipboard.circles.map((circle) => [circle.id, circleId()] as const),
    );
    const pastedCircles = clipboard.circles.map((circle) =>
      cloneCircleWithOffset(
        circle,
        offset,
        idMap.get(circle.id) ?? circleId(),
        circle.parentCircleId ? idMap.get(circle.parentCircleId) : undefined,
      ),
    );
    const nextCircles = reparentCircles([...circles, ...pastedCircles]);
    const pastedSymbols = clipboard.symbols.map((symbol) => {
      const pastedSymbol = cloneSymbolWithOffset(
        symbol,
        offset,
        symbolId(),
        symbol.parentCircleId ? idMap.get(symbol.parentCircleId) : undefined,
      );

      return {
        ...pastedSymbol,
        parentCircleId:
          pastedSymbol.parentCircleId ??
          findContainingCircle(symbolCenter(pastedSymbol), nextCircles),
      };
    });
    const nextRootId = idMap.get(clipboard.rootCircleId) ?? null;

    setCircles(nextCircles);
    setSymbols((current) => [...current, ...pastedSymbols]);
    activeSymbolIdRef.current = null;
    selectedCircleIdRef.current = nextRootId;
    selectedSymbolIdsRef.current = new Set();
    selectedCircleIdsRef.current = nextRootId ? new Set([nextRootId]) : new Set();
    setActiveSymbolId(null);
    setSelectedCircleId(nextRootId);
    setSelectedSymbolIds(new Set());
    setSelectedCircleIds(nextRootId ? new Set([nextRootId]) : new Set());
    chooseTool("select");
    setMatchSet(null);
    setStatus(
      `Pasted spell boundary with ${pastedSymbols.length + pastedCircles.length - 1} nested component${
        pastedSymbols.length + pastedCircles.length - 1 === 1 ? "" : "s"
      }.`,
    );
  }

  function deleteSelection() {
    if (!hasSelection) return;
    rememberDrawing();
    if (selectedCount > 1) {
      const selectedCircleGroupIds = new Set<string>();

      for (const id of selectedCircleIds) {
        for (const groupId of circleGroupIds(id, circles)) {
          selectedCircleGroupIds.add(groupId);
        }
      }

      setCircles((current) =>
        reparentCircles(current.filter((circle) => !selectedCircleGroupIds.has(circle.id))),
      );
      setSymbols((current) =>
        current.filter((symbol) => {
          if (selectedSymbolIds.has(symbol.id)) {
            return false;
          }

          const parentId = symbolParentId(symbol, circles);

          return !parentId || !selectedCircleGroupIds.has(parentId);
        }),
      );
      activeSymbolIdRef.current = null;
      selectedCircleIdRef.current = null;
      selectedSymbolIdsRef.current = new Set();
      selectedCircleIdsRef.current = new Set();
      setActiveSymbolId(null);
      setSelectedCircleId(null);
      setSelectedSymbolIds(new Set());
      setSelectedCircleIds(new Set());
      setMatchSet(null);
      setStatus(`Deleted ${selectedCount} selected components.`);
      return;
    }

    if (selectedSymbol) {
      const deletedId = selectedSymbol.id;

      setSymbols((current) => current.filter((symbol) => symbol.id !== deletedId));
      activeSymbolIdRef.current = null;
      selectedSymbolIdsRef.current = new Set();
      setActiveSymbolId(null);
      setSelectedSymbolIds(new Set());
      setMatchSet(null);
      setStatus("Deleted selected symbol.");
      return;
    }

    if (selectedCircle) {
      const groupIds = circleGroupIds(selectedCircle.id, circles);

      setCircles((current) =>
        reparentCircles(current.filter((circle) => !groupIds.has(circle.id))),
      );
      setSymbols((current) =>
        current.filter((symbol) => {
          const parentId = symbolParentId(symbol, circles);

          return !parentId || !groupIds.has(parentId);
        }),
      );
      selectedCircleIdRef.current = null;
      selectedCircleIdsRef.current = new Set();
      setSelectedCircleId(null);
      setSelectedCircleIds(new Set());
      setMatchSet(null);
      setStatus("Deleted selected spell boundary.");
    }
  }

  function undoStroke() {
    if (drawingRef.current) return cancelGesture();
    const snapshot = history.at(-1);
    if (!snapshot) return;
    setHistory((previous) => previous.slice(0, -1));
    restoreDrawing(snapshot);
    setStatus("Last edit undone.");
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable);

      if (isEditable || event.defaultPrevented || importState || pendingDraft ||
        document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) {
        return;
      }

      const key = event.key.toLowerCase();
      const hasModifier = event.ctrlKey || event.metaKey;

      if (drawingRef.current) {
        if (key === "escape" || (hasModifier && key === "z")) {
          event.preventDefault();
          cancelGesture();
        }
        return;
      }

      if (hasModifier && key === "c" && hasSelection && !window.getSelection()?.toString()) {
        event.preventDefault();
        copySelection();
      }

      if (hasModifier && key === "v" && clipboard) {
        event.preventDefault();
        pasteClipboard();
      }

      if (hasModifier && key === "z") {
        event.preventDefault();
        undoStroke();
      }

      if (!hasModifier && (key === "delete" || key === "backspace")) {
        event.preventDefault();
        deleteSelection();
      }

      if (!hasModifier && key === "escape") {
        event.preventDefault();
        activeSymbolIdRef.current = null;
        selectedCircleIdRef.current = null;
        selectedSymbolIdsRef.current = new Set();
        selectedCircleIdsRef.current = new Set();
        setActiveSymbolId(null);
        setSelectedCircleId(null);
        setSelectedSymbolIds(new Set());
        setSelectedCircleIds(new Set());
        setMatchSet(null);
        setStatus("Selection cleared.");
      }

      if (!hasModifier && key === "v") {
        event.preventDefault();
        chooseTool("select");
      }

      if (!hasModifier && key === "p") {
        event.preventDefault();
        chooseTool("pen");
      }

      if (!hasModifier && key === "e") {
        event.preventDefault();
        chooseTool("eraser");
      }

      if (!hasModifier && key === "n") {
        event.preventDefault();
        startNewSymbol();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  function clearDrawing() {
    rememberDrawing();
    setSymbols([]);
    setCircles([]);
    setImportedInkLayers([]);
    setActiveSymbolId(null);
    setSelectedCircleId(null);
    setSelectedSymbolIds(new Set());
    setSelectedCircleIds(new Set());
    activeSymbolIdRef.current = null;
    selectedCircleIdRef.current = null;
    selectedSymbolIdsRef.current = new Set();
    selectedCircleIdsRef.current = new Set();
    setMatchSet(null);
    insertCountRef.current = 0;
    chooseTool("pen");
    changeZoom(1);
  }

  function updateSelectedSymbol(
    updater: (symbol: DrawnSymbol) => DrawnSymbol,
  ) {
    if (!activeSymbolId) {
      return;
    }

    setSymbols((current) =>
      current.map((symbol) => (symbol.id === activeSymbolId ? updater(symbol) : symbol)),
    );
  }

  function changeSelectedSymbolReference(referenceValue: string) {
    const reference = preparedSymbols.find((item) => referenceKey(item) === referenceValue);

    if (!activeSymbolId || !reference) {
      return;
    }

    rememberDrawing();
    setSymbols((current) =>
      current.map((symbol) => {
        if (symbol.id !== activeSymbolId) {
          return symbol;
        }

        const box = symbolVisualBox(symbol);
        const rect =
          symbol.replacement?.rect ??
          replacementRect(symbol.marks, symbol.imported ? IMPORT_LINE_WIDTH : DRAW_LINE_WIDTH) ??
          (box
            ? {
                x: box.center.x - box.size / 2,
                y: box.center.y - box.size / 2,
                size: Math.max(36, box.size),
              }
            : {
                x: CANVAS_CENTER.x - 37,
                y: CANVAS_CENTER.y - 37,
                size: 74,
              });

        return {
          ...symbol,
          marks: [],
          scale: symbol.replacement ? symbol.scale : 1,
          parentCircleId: findContainingCircle(
            {
              x: rect.x + rect.size / 2,
              y: rect.y + rect.size / 2,
            },
            circles,
          ),
          replacement: {
            reference,
            rect,
          },
          imported: symbol.imported
            ? {
                ...symbol.imported,
                confidence: 1,
                matchId: reference.id,
                matchName: reference.name,
              }
            : symbol.imported,
        };
      }),
    );
    setMatchSet(null);
    chooseTool("select");
    setStatus(`Changed selected symbol to ${reference.name}.`);
  }

  function updateSelectedCircle(
    updater: (circle: CircleComponent) => CircleComponent,
  ) {
    if (!selectedCircleId) {
      return;
    }

    setCircles((current) =>
      reparentCircles(
        current.map((circle) =>
          circle.id === selectedCircleId ? updater(circle) : circle,
        ),
      ),
    );
  }

  function changeZoom(nextZoom: number) {
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(nextZoom * 10) / 10)));
    if (nextZoom <= 1) setToolMode((tool) => tool === "pan" ? "pen" : tool);
    centerCanvasViewport();
  }

  function centerCanvasViewport() {
    window.requestAnimationFrame(() => {
      const viewport = canvasViewportRef.current;

      if (!viewport) {
        return;
      }

      viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
      viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
    });
  }

  const selectedSymbolCenter = selectedSymbol ? symbolCenter(selectedSymbol) : null;
  const selectedSymbolParentId = selectedSymbol
    ? symbolParentId(selectedSymbol, circles)
    : undefined;
  const selectedSymbolParent = circles.find(
    (circle) => circle.id === selectedSymbolParentId,
  );
  const selectedSymbolRelative = relativeToCircle(
    selectedSymbolCenter,
    selectedSymbolParent,
  );
  const selectedCircleParentId = selectedCircle
    ? findParentCircleIdForCircle(selectedCircle, circles)
    : undefined;
  const selectedCircleParent = circles.find(
    (circle) => circle.id === selectedCircleParentId,
  );
  const selectedCircleRelative = relativeToCircle(
    selectedCircle?.center ?? null,
    selectedCircleParent,
  );

  const help = {
    pen: guide ? "Trace the guide. Circles stay part of the mark." : "Seal a circle in one stroke. Finish where you began.",
    select: "Drag to move, or use the handles to resize and rotate.",
    eraser: "Drag over ink to erase it. Tap a circle to remove its boundary.",
    pan: "Drag to pan. Choose Pen to resume drawing.",
  };
  const ringHint = recovery === "patched"
    ? "A patch can't seal the ring. " + (history.length >= 2 ? "Undo twice" : "Erase it") + " and redraw in one stroke."
    : recovery === "open"
      ? "Almost a ring! " + (history.length ? "Undo" : "Erase it") + " and loop back to the start in one stroke."
      : "";
  const swapping = replacing && selectedSymbol;
  const starters = ["sigil-fire", "sigil-water", "sigil-wind", "sign-column"]
    .map((key) => preparedSymbols.find((reference) => practiceKey(reference) === key))
    .filter((item): item is PreparedReference => Boolean(item));
  const guides = browseGuides ? preparedSymbols.filter(reference =>
    `${reference.name} ${reference.type}`.toLowerCase().includes(guideQuery.trim().toLowerCase()),
  ) : starters;
  const filters = (
    <div className={styles.filters} role="group" aria-label="Symbol type">
      {(["all", "sign", "sigil"] as const).map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={activeType === type}
          onClick={() => {
            if (type === activeType) return;
            setActiveType(type);
            setMatchSet(null);
          }}
        >
          {type === "all" ? "All symbols" : type === "sign" ? "Signs" : "Sigils"}
        </button>
      ))}
    </div>
  );

  return (
    <main className={`page-atmosphere ${styles.workshop}`}>
      <h1 className="sr-only">Draw &amp; Identify</h1>
      <div className={styles.bench} aria-busy={Boolean(importState)}>
        <section className={styles.board} aria-label="Drawing tools and canvas">
          <fieldset className={styles.toolbar} disabled={busy}>
            <legend className="sr-only">Drawing tools</legend>
            <div className={styles.tools}>
              {tools.map(({ id, icon: Icon, name, key }) => (
                <button
                  type="button"
                  key={id}
                  title={`${name} (${key})`}
                  aria-keyshortcuts={key}
                  aria-pressed={toolMode === id}
                  onClick={() => chooseTool(id)}
                >
                  <Icon />{name}
                </button>
              ))}
            </div>
            <button type="button" className={styles.newMark} onClick={startNewSymbol}
              aria-label="New symbol" title="New symbol (N)" aria-keyshortcuts="N">
              <Plus /> <span>New<span className={styles.long}> symbol</span></span>
            </button>
            <div className={styles.actions}>
              <button type="button" disabled={!history.length} onClick={undoStroke}
                title="Undo (Ctrl / Cmd + Z)" aria-label="Undo"><Undo2 /></button>
              <button type="button" disabled={!hasSelection} onClick={copySelection}
                title="Copy selection" aria-label="Copy"><Copy /></button>
              <button type="button" disabled={!clipboard} onClick={pasteClipboard}
                title="Paste" aria-label="Paste"><ClipboardPaste /></button>
              <button type="button" disabled={!hasSelection} onClick={deleteSelection}
                title="Delete selection" aria-label="Delete selection"><Trash2 /></button>
              <button type="button" disabled={!hasInk} onClick={clearDrawing}
                title="Clear canvas" aria-label="Clear canvas"><RotateCcw /><span className={styles.long}>Clear</span></button>
              <input hidden ref={importInputRef} type="file" accept="image/*"
                aria-label="Import image" onChange={handleImportImageChange} />
              <button type="button" className={styles.upload} aria-label="Import spell"
                onClick={() => importInputRef.current?.click()} title="Import spell from an image">
                <Upload /><span>Import<span className={styles.long}> spell</span></span>
              </button>
              <SpellExport disabled={busy || !hasInk || missingImages.length > 0} capture={capture} />
              <button type="button" className={styles.jsonButton} title="View spell data and grammar"
                aria-label="Spell data (JSON)" aria-haspopup="dialog" onClick={() => setDataOpen(true)}>
                <Braces /> JSON
              </button>
            </div>
          </fieldset>

          <div className={`paper-grain ${styles.paper}`}>
            <div ref={canvasViewportRef} className={styles.viewport} inert={pendingDraft}>
              <div className={styles.plane} style={{ "--zoom": zoom } as React.CSSProperties}>
                <div className={styles.disc}>
                  <Compass />
                  {guide?.assetPath && guideVisible ? (
                    <Image className={styles.trace} alt={`Trace ${guide.name}`}
                      src={guide.assetPath} width={512} height={512} unoptimized loading="eager" />
                  ) : !hasInk && !(isDrawing && toolMode === "pen") && (
                    <div className={styles.prompt} aria-hidden="true">
                      {toolMode === "pen" ? <Feather /> : <PenTool />}
                      <strong>{toolMode === "pen" ? "Draw here" : "Choose Pen to draw"}</strong>
                      {toolMode === "pen" && <span>Use a mouse, stylus or finger</span>}
                    </div>
                  )}
                  <canvas
                    ref={canvasRef}
                    width={CANVAS_SIZE * DISPLAY_SCALE}
                    height={CANVAS_SIZE * DISPLAY_SCALE}
                    onPointerDown={startDrawing}
                    onPointerMove={continueDrawing}
                    onPointerUp={stopDrawing}
                    onPointerCancel={stopDrawing}
                    onLostPointerCapture={stopDrawing}
                    onMouseDown={handleCanvasMouseDown}
                    onContextMenu={handleCanvasContextMenu}
                    style={{ cursor: toolMode === "pen" ? PEN_CURSOR : toolMode === "eraser"
                      ? ERASER_CURSOR : toolMode === "pan" ? "grab" : "default" }}
                    aria-label="Drawing canvas"
                    aria-describedby="workshop-hint"
                  />
                  <canvas ref={previewRef} width={CANVAS_SIZE * DISPLAY_SCALE} height={CANVAS_SIZE * DISPLAY_SCALE}
                    aria-hidden="true" style={{ pointerEvents: "none" }} />
                </div>
              </div>
            </div>
            {pendingDraft && (
              <div className={styles.progress} role="group" aria-label="Saved workshop draft">
                <h2>Return to your sketch?</h2>
                <p role="status">{draftWarning || (!isReady ? "Loading symbols…" :
                  initialPractice ? "A practice draft is saved here for this guide." : "A draft is saved on this device.")}</p>
                <div className={styles.draftActions}>
                  <button type="button" className={styles.primary} disabled={!isReady}
                    onClick={resumeDraft}>Restore draft</button>
                  <button type="button" onClick={() => setDraftState("active")}>Discard draft</button>
                </div>
              </div>
            )}
            {importState && (
              <div className={styles.progress} role="status">
                <strong>{importState.phase}</strong>
                {importState.detail}
                <progress value={importState.progress} max={1} aria-label="Import progress" />
              </div>
            )}
          </div>

          <div className={styles.footer} inert={pendingDraft}>
            {guide && (
              <div className={styles.practice}>
                <strong>{guide.name} {guide.type}</strong>
                <button type="button" aria-label={guideVisible ? "Hide guide" : "Show guide"}
                  onClick={() => setGuideVisible(!guideVisible)}>
                  {guideVisible ? <EyeOff /> : <Eye />} {guideVisible ? "Hide" : "Show"}
                </button>
                <button type="button" title="End practice" aria-label="End practice"
                  onClick={() => practiceMark()}><X /> End practice</button>
              </div>
            )}
            <p role="status" id="workshop-hint" className={guide ? "sr-only" : styles.hint}>
              {practice && isReady && !guide
                ? "Guide unavailable. Draw freely or choose another symbol."
                : ringHint || status || help[toolMode]}
            </p>
            {!pendingDraft && draftWarning && <p role="alert" className={styles.warning}>{draftWarning}</p>}
            <fieldset className={styles.zoom} disabled={busy}>
              <legend className="sr-only">Canvas view</legend>
              {zoom > 1 && (
                <button type="button" title="Pan canvas" aria-label="Pan canvas" aria-pressed={toolMode === "pan"}
                  onClick={() => chooseTool(toolMode === "pan" ? "pen" : "pan")}><Hand /></button>
              )}
              <button type="button" disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom(zoom - ZOOM_STEP)}
                aria-label="Zoom out" title="Zoom out"><ZoomOut /></button>
              <input aria-label="Canvas zoom" type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={ZOOM_STEP}
                value={zoom} onChange={(event) => changeZoom(Number(event.target.value))} />
              <button type="button" disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom(zoom + ZOOM_STEP)}
                aria-label="Zoom in" title="Zoom in"><ZoomIn /></button>
              <button type="button" aria-label="Reset zoom" title="Reset zoom" onClick={() => changeZoom(1)}>
                {Math.round(zoom * 100)}%
              </button>
            </fieldset>
          </div>
        </section>

        <aside className={styles.sidebar} aria-label="Workshop reference" inert={busy}>
          <div role="group" aria-label="Workshop panels" className={styles.tabs}>
            {panels.map(({ id, icon: Icon, label }) => (
              <button key={id} type="button" aria-pressed={panel === id}
                onClick={(event) => {
                  setReplacing(false);
                  setPanel(id);
                  if (window.matchMedia?.("(max-width: 900px)").matches) {
                    event.currentTarget.parentElement?.scrollIntoView({ block: "start" });
                  }
                }}><Icon />{label}</button>
            ))}
          </div>

          <div className={styles.content} key={panel}>
            {isReady && preparedSymbols.length === 0 && panel !== "inspect" && (
              <p role="alert">Symbols couldn’t load. Freehand drawing is still available.</p>
            )}
            {panel === "practice" && (
              <>
                <h2>{browseGuides ? "All tracing guides" : "Trace a symbol"}</h2>
                <p>{guide
                  ? `Practicing ${guide.name} ${guide.type}. Draw to see matches. End practice to seal circles.`
                  : "Pick an outline to trace, or draw freehand. Matches open as you draw."}</p>
                {browseGuides && (
                  <label className={styles.search}>
                    <Search />
                    <input aria-label="Search guides" placeholder="Search by name, sign or sigil" type="search"
                      value={guideQuery} onChange={(event) => setGuideQuery(event.target.value)} />
                  </label>
                )}
                {preparedSymbols.length > 0 && (
                  <button type="button" className={styles.browse} onClick={() => {
                    setGuideQuery("");
                    setBrowseGuides(!browseGuides);
                  }}>
                    <Library /> {browseGuides ? "Back to starters" : `Browse all ${preparedSymbols.length} guides`}
                  </button>
                )}
                <div className={styles.starters}>
                  {guides.map((reference) => (
                    <button key={referenceKey(reference)} type="button"
                      aria-label={`Practice ${reference.name} ${reference.type}`}
                      aria-pressed={guide === reference} onClick={() => practiceMark(reference)}>
                      {reference.assetPath && <Image src={reference.assetPath} alt="" width={76} height={76} />}
                      {reference.name}
                      <small>{reference.type}</small>
                    </button>
                  ))}
                </div>
                {!isReady && <p>Loading guides…</p>}
                {browseGuides && !guides.length && <p>No guides found. Try another name.</p>}
                {!browseGuides && (
                  <>
                    <div className={styles.rule} />
                    <h3>Ready for a full spell?</h3>
                    <p>Workshop sketches stay here. To prepare a spell for the Arena,{" "}
                      <Link className="font-semibold text-ink underline" href="/study">
                        {!hasInk && !guide ? "try guided seal practice" : "bind a seal in Lessons"}
                      </Link>.
                    </p>
                  </>
                )}
              </>
            )}
            {panel === "matches" && (
              <>
                <div className={styles.heading}>
                  <h2>Live matches</h2>
                  <button type="button" onClick={() => updateMatches("manual")}
                    disabled={isDrawing || !preparedSymbols.length || !activeSymbol}
                    aria-label="Refresh matches" title="Refresh matches"><RefreshCw /></button>
                </div>
                {filters}
                {filteredMatches.length ? (
                  <>
                    <p>{recovery ? "These are symbol matches, not a sealed ring." : matchHint(filteredMatches)}</p>
                    <div className={styles.rows}>
                      {filteredMatches.map((match) => (
                        <button key={referenceKey(match)} type="button"
                          onClick={() => applyMatch(match)} className={styles.row}>
                          {match.assetPath && <Image src={match.assetPath} alt="" width={52} height={52} />}
                          <span><strong>{match.name}</strong>
                            <small>{match.type} · {categoryLabel(match.category)} · {match.detectedRotation}&deg;</small>
                          </span>
                          <b title="Shape similarity"><span className="sr-only">Shape similarity </span>{Math.round(match.score * 100)}%</b>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <p>{isDrawing ? "Finish your stroke to see matches." :
                      activeSymbol && !isReady ? "Loading symbols to compare your ink..." :
                      activeSymbol && matchSet?.marks === activeSymbol.marks && matchSet.type === activeType ?
                        "Add a bend or another stroke to see matches." :
                      activeSymbol && preparedSymbols.length ? "Comparing your ink…" :
                      guide ? `Trace the ${guide.name} ${guide.type} to compare your ink. End practice to draw spell circles.` :
                      "Draw one mark at a time. Choose a match to turn your sketch into a symbol."}</p>
                    {!activeSymbol && !isDrawing && (
                      <button className={styles.browse} type="button" onClick={() => setPanel("practice")}>
                        <BookOpen /> Choose a tracing guide
                      </button>
                    )}
                  </>
                )}
              </>
            )}

            {panel === "symbols" && (
              <>
                <h2>{swapping ? "Change symbol" : "Signs and sigils"}</h2>
                <label className={styles.search}>
                  <Search />
                  <input aria-label="Search symbols" placeholder="Search symbols" type="search"
                    value={query} onChange={(event) => setQuery(event.target.value)} />
                </label>
                {filters}
                <p>{swapping ? "Choose a replacement for the selected mark." :
                  "Choose a symbol to place it, or trace its outline."}</p>
                <div className={styles.rows}>
                  {shelfSymbols.map((reference) => (
                    <div key={referenceKey(reference)} className={styles.row}>
                      <button type="button"
                        aria-label={`${swapping ? "Replace with" : "Insert"} ${reference.name} ${reference.type}`}
                        onClick={() => swapping ? changeSelectedSymbolReference(referenceKey(reference)) : insertPreparedSymbol(reference)}>
                        {reference.assetPath && <Image src={reference.assetPath} alt="" width={52} height={52} />}
                        <span><strong>{reference.name}</strong>
                          <small>{reference.type} · {categoryLabel(reference.category)}</small>
                        </span>
                        <Plus />
                      </button>
                      {!swapping && (
                        <button type="button" aria-label={`Practice ${reference.name} ${reference.type}`}
                          onClick={() => practiceMark(reference)}>Trace</button>
                      )}
                    </div>
                  ))}
                  {!shelfSymbols.length && <p>{isReady ? "No matching symbols." : "Loading symbols…"}</p>}
                </div>
              </>
            )}

            {panel === "inspect" && (
              <div className={styles.inspector}
                onFocus={(event) => {
                  if (event.target instanceof HTMLTextAreaElement) rememberDrawing();
                }}
                onPointerDown={(event) => {
                  if (event.target instanceof HTMLInputElement) rememberDrawing();
                }}
                onKeyDown={(event) => {
                  if (event.target instanceof HTMLInputElement && !event.repeat &&
                    (event.key.startsWith("Arrow") || event.key === " ")) rememberDrawing();
                }}>
                <div className={styles.heading}>
                  <h2>Inspect</h2>
                  <button className={styles.jsonButton} type="button" aria-haspopup="dialog"
                    onClick={() => setDataOpen(true)}><Braces /> Spell JSON</button>
                </div>
                {selectedCount > 1 ? (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-ink">
                      {selectedCount} components selected
                    </p>
                    <div className="rounded bg-parchment p-3 text-sm text-ink">
                      <p>{selectedSymbolIds.size} symbol(s)</p>
                      <p>{selectedCircleIds.size} spell circle(s)</p>
                    </div>
                    <p className="text-sm font-medium text-ink">
                      Drag any selected component to move the whole selection. Use Shift-click to add or remove individual components.
                    </p>
                  </div>
                ) : selectedSymbol ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {selectedSymbol.replacement?.reference.name ?? "Freehand symbol"}
                      </p>
                      <p className="text-xs font-medium uppercase text-ink-soft">
                        {selectedSymbol.replacement?.reference.type ?? "unidentified"} component
                      </p>
                    </div>

                    <button type="button" className={styles.primary} onClick={() => {
                      setReplacing(true);
                      setQuery("");
                      setActiveType("all");
                      setPanel("symbols");
                    }}>
                      <RefreshCw /> Change symbol
                    </button>

                    <label className="block text-sm font-semibold text-ink">
                      Rotation {Math.round(normalizeDegrees(selectedSymbol.rotation))} deg
                      <input
                        type="range"
                        min="0"
                        max="360"
                        step="1"
                        value={Math.round(normalizeDegrees(selectedSymbol.rotation))}
                        onChange={(event) =>
                          updateSelectedSymbol((symbol) =>
                            rotateSymbol(symbol, selectedSymbolCenter ?? CANVAS_CENTER, Number(event.target.value)),
                          )
                        }
                        className="mt-2 w-full accent-arcane"
                      />
                    </label>

                    <label className="block text-sm font-semibold text-ink">
                      Scale {selectedSymbol.scale.toFixed(2)}x
                      <input
                        type="range"
                        min="0.25"
                        max="3"
                        step="0.05"
                        value={selectedSymbol.scale}
                        onChange={(event) =>
                          updateSelectedSymbol((symbol) =>
                            scaleSymbol(symbol, selectedSymbolCenter ?? CANVAS_CENTER, Number(event.target.value), 1),
                          )
                        }
                        className="mt-2 w-full accent-arcane"
                      />
                    </label>

                    <label className="block text-sm font-semibold text-ink">
                      Power tweak {selectedSymbol.tweaks.power.toFixed(2)}
                      <input
                        type="range"
                        min="0"
                        max="2"
                        step="0.05"
                        value={selectedSymbol.tweaks.power}
                        onChange={(event) =>
                          updateSelectedSymbol((symbol) => ({
                            ...symbol,
                            tweaks: {
                              ...symbol.tweaks,
                              power: Number(event.target.value),
                            },
                          }))
                        }
                        className="mt-2 w-full accent-arcane"
                      />
                    </label>

                    <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <input
                        type="checkbox"
                        checked={selectedSymbol.tweaks.inverted}
                        onChange={(event) =>
                          updateSelectedSymbol((symbol) => ({
                            ...symbol,
                            tweaks: {
                              ...symbol.tweaks,
                              inverted: event.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-arcane"
                      />
                      Inverted / reversed (annotation only)
                    </label>

                    <label className="block text-sm font-semibold text-ink">
                      Annotation note
                      <textarea
                        value={selectedSymbol.annotation?.note ?? ""}
                        onChange={(event) =>
                          updateSelectedSymbol((symbol) => ({
                            ...symbol,
                            annotation: {
                              ...(symbol.annotation ?? defaultAnnotation()),
                              note: event.target.value,
                            },
                          }))
                        }
                        rows={2}
                        className="mt-2 w-full rounded border border-line bg-surface p-2 text-sm font-medium text-ink outline-none focus:border-arcane"
                        placeholder="Add a note"
                      />
                    </label>

                    <label className="block text-sm font-semibold text-ink">
                      Possible effect
                      <textarea
                        value={selectedSymbol.annotation?.possibleEffect ?? ""}
                        onChange={(event) =>
                          updateSelectedSymbol((symbol) => ({
                            ...symbol,
                            annotation: {
                              ...(symbol.annotation ?? defaultAnnotation()),
                              possibleEffect: event.target.value,
                            },
                          }))
                        }
                        rows={2}
                        className="mt-2 w-full rounded border border-line bg-surface p-2 text-sm font-medium text-ink outline-none focus:border-arcane"
                        placeholder="Describe the effect"
                      />
                    </label>

                    {selectedSymbol.imported ? (
                      <div className="rounded bg-parchment p-3 text-sm text-ink">
                        <p>
                          Import confidence:{" "}
                          <span className="font-semibold text-ink">
                            {Math.round(selectedSymbol.imported.confidence * 100)}%
                          </span>
                        </p>
                        <p>
                          Imported match:{" "}
                          <span className="font-semibold text-ink">
                            {selectedSymbol.imported.matchName ?? "unknown"}
                          </span>
                        </p>
                      </div>
                    ) : null}

                    <div className="rounded bg-parchment p-3 text-sm text-ink">
                      <p>
                        Parent spell:{" "}
                        <span className="font-semibold text-ink">
                          {selectedSymbolParentId ?? "none"}
                        </span>
                      </p>
                      {selectedSymbolRelative ? (
                        <p>
                          Spell position: r{" "}
                          {selectedSymbolRelative.radialDistanceRatio}, angle{" "}
                          {selectedSymbolRelative.angleDegrees} deg
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : selectedCircle ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        Spell boundary
                      </p>
                      <p className="text-xs font-medium uppercase text-ink-soft">
                        Boundary quality {Math.round(selectedCircle.perfection * 100)}%
                      </p>
                    </div>

                    <label className="block text-sm font-semibold text-ink">
                      Radius {Math.round(selectedCircle.radius)}
                      <input
                        type="range"
                        min="12"
                        max={CANVAS_SIZE}
                        step="1"
                        value={selectedCircle.radius}
                        onChange={(event) =>
                          updateSelectedCircle((circle) =>
                            scaleCircle(circle, Number(event.target.value)),
                          )
                        }
                        className="mt-2 w-full accent-arcane"
                      />
                    </label>

                    <label className="block text-sm font-semibold text-ink">
                      Rotation {Math.round(normalizeDegrees(selectedCircle.rotation))} deg
                      <input
                        type="range"
                        min="0"
                        max="360"
                        step="1"
                        value={Math.round(normalizeDegrees(selectedCircle.rotation))}
                        onChange={(event) =>
                          updateSelectedCircle((circle) =>
                            rotateCircle(circle, Number(event.target.value)),
                          )
                        }
                        className="mt-2 w-full accent-arcane"
                      />
                    </label>

                    <div className="rounded bg-parchment p-3 text-sm text-ink">
                      <p>
                        Parent spell:{" "}
                        <span className="font-semibold text-ink">
                          {selectedCircleParentId ?? "none"}
                        </span>
                      </p>
                      {selectedCircleRelative ? (
                        <p>
                          Nested position: r{" "}
                          {selectedCircleRelative.radialDistanceRatio}, angle{" "}
                          {selectedCircleRelative.angleDegrees} deg
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border border-dashed border-line p-6 text-center text-sm font-medium text-ink">
                    Use Select to edit a symbol or spell circle. Drag across several to move them together.
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
      {dataOpen && (
        <SpellDetails symbols={symbols} circles={circles} importedInkLayers={importedInkLayers}
          close={() => setDataOpen(false)} />
      )}
    </main>
  );
}

function SpellDetails({
  symbols,
  circles,
  importedInkLayers,
  close,
}: Pick<DrawingSnapshot, "symbols" | "circles" | "importedInkLayers"> & {
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [grammarOpen, setGrammarOpen] = useState(false);
  const [includeLore, setIncludeLore] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  const snapshot = useMemo(
    () => buildSpellSnapshot(symbols, circles, importedInkLayers, includeLore),
    [symbols, circles, importedInkLayers, includeLore],
  );
  const text = useMemo(
    () => grammarOpen ? readableSpellGrammar(snapshot) : JSON.stringify(snapshot, null, 2),
    [snapshot, grammarOpen],
  );
  const format = grammarOpen ? "grammar" : "JSON";
  const empty = !symbols.length && !circles.length && !importedInkLayers.length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`Copied ${format}.`);
    } catch {
      setNotice("Clipboard unavailable. Select the text or download the file.");
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: grammarOpen ? "text/plain" : "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = grammarOpen ? "spell-grammar.txt" : "spell-data.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <dialog ref={dialog} className={styles.dataDialog} aria-labelledby="spell-data-title"
      onCancel={close} onKeyDown={event => event.stopPropagation()}
      onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className={styles.dataSheet}>
        <div className={styles.heading}>
          <h2 id="spell-data-title">Spell data</h2>
          <button type="button" aria-label="Close spell data" onClick={close}><X /></button>
        </div>
        <p>{empty ? "Draw a symbol or circle to see it here." :
          `${circles.length} ${circles.length === 1 ? "circle" : "circles"} · ${symbols.length} ${symbols.length === 1 ? "symbol" : "symbols"}`}
        </p>
        <div className={styles.dataTools}>
          <div className={styles.filters} role="group" aria-label="Data format">
            <button type="button" aria-pressed={!grammarOpen}
              onClick={() => { setGrammarOpen(false); setNotice(""); }}>JSON</button>
            <button type="button" aria-pressed={grammarOpen}
              onClick={() => { setGrammarOpen(true); setNotice(""); }}>Grammar</button>
          </div>
          <button type="button" disabled={grammarOpen && !circles.length} onClick={copy}>
            <Copy /> Copy {format}
          </button>
          <button type="button" className={styles.primary} disabled={grammarOpen && !circles.length}
            onClick={download}><Download /> Download {grammarOpen ? "TXT" : "JSON"}</button>
        </div>
        {!grammarOpen && symbols.some(symbol => symbol.replacement) && (
          <label className={styles.lore}>
            <input type="checkbox" checked={includeLore}
              onChange={event => { setIncludeLore(event.target.checked); setNotice(""); }} />
            Include wiki descriptions and examples (manga spoilers)
          </label>
        )}
        <pre key={format} tabIndex={0} aria-label={`Spell ${format}`}>{text}</pre>
        <p role="status">{notice || (grammarOpen
          ? "Grammar describes the symbols inside each closed circle."
          : "JSON describes the layout and includes your notes. Use Export to save the artwork.")}</p>
      </div>
    </dialog>
  );
}

function Compass() {
  return (
    <svg className={styles.compass} viewBox="0 0 560 560" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="280" cy="280" r="256" strokeWidth="1.5" />
      <circle cx="280" cy="280" r="260" strokeWidth="0.7" />
      <circle cx="280" cy="280" r="269" strokeWidth="0.8" />
      <circle cx="280" cy="280" r="213" strokeDasharray="2 7" opacity=".45" />
      <path d="M24 280H536 M280 24V536" strokeDasharray="5 7" opacity=".26" />
      {Array.from({ length: 120 }, (_, index) => (
        <path key={index} transform={`rotate(${index * 3} 280 280)`}
          d={index % 5 === 0 ? "M280 11v9" : "M280 11v3"} opacity=".75" />
      ))}
      {Array.from({ length: 8 }, (_, index) => (
        <g key={index} transform={`rotate(${index * 45} 280 280)`}>
          <path d="M267 14 Q276 13 280 1 Q284 13 293 14 Q283 15 280 26 Q277 15 267 14Z"
            fill="#faf6ec" />
          <path d="M277 14 280 8 283 14 280 20Z" fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}


function drawWorkshopArt({
  symbols,
  circles,
  importedInkLayers,
  selectedSymbolId,
  selectedCircleId,
  selectedSymbolIds,
  selectedCircleIds,
  selectionBox,
  glowingCircleIds,
  canvas,
  images,
}: {
  symbols: DrawnSymbol[];
  circles: CircleComponent[];
  importedInkLayers: ImportedInkLayer[];
  selectedSymbolId?: string | null;
  selectedCircleId?: string | null;
  selectedSymbolIds?: Set<string>;
  selectedCircleIds?: Set<string>;
  selectionBox?: SelectionBox | null;
  glowingCircleIds?: Set<string>;
  canvas: HTMLCanvasElement;
  images: Map<string, HTMLImageElement>;
}) {
  const context = canvas.getContext("2d", { alpha: true });

  if (!context) {
    return;
  }

  const scale = canvas.width / CANVAS_SIZE;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  for (const layer of importedInkLayers) {
    const image = images.get(layer.dataUrl);
    if (image) context.drawImage(image, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }

  for (const circle of circles) {
    drawCircleComponent(
      context,
      circle,
      circle.id === selectedCircleId || Boolean(selectedCircleIds?.has(circle.id)),
      Boolean(glowingCircleIds?.has(circle.id)),
    );
  }

  for (const symbol of symbols) {
    const selected = symbol.id === selectedSymbolId || Boolean(selectedSymbolIds?.has(symbol.id));
    if (symbol.replacement?.reference.assetPath) {
      const image = images.get(symbol.replacement.reference.assetPath);
      if (image) drawReplacementSymbol(context, image, symbol, selected);
      continue;
    }

    drawSymbolMarks(context, symbol.marks, symbol.imported ? IMPORT_LINE_WIDTH : DRAW_LINE_WIDTH);
    drawSymbolSelection(context, symbol, selected);
  }

  if (selectionBox) {
    drawSelectionBox(context, selectionBox);
  }
}

function drawCircleComponent(
  context: CanvasRenderingContext2D,
  circle: CircleComponent,
  selected: boolean,
  glowing: boolean,
) {
  context.save();

  if (circle.sourceStroke.length > 1) {
    context.beginPath();
    context.strokeStyle = "#181826";
    context.lineWidth = circle.imported ? IMPORT_LINE_WIDTH : CIRCLE_LINE_WIDTH;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.shadowColor = glowing ? "#d5af6c" : "transparent";
    context.shadowBlur = glowing ? 24 : 0;
    context.moveTo(circle.sourceStroke[0].x, circle.sourceStroke[0].y);

    for (const point of circle.sourceStroke.slice(1)) {
      context.lineTo(point.x, point.y);
    }

    context.stroke();
  }

  if (selected) {
    context.setLineDash([]);
    drawHandle(context, {
      x: circle.center.x + circle.radius + 18,
      y: circle.center.y,
    });
    drawHandle(context, {
      x: circle.center.x + circle.radius / Math.SQRT2 + 18,
      y: circle.center.y + circle.radius / Math.SQRT2 + 18,
    }, true);
  }

  context.restore();
}

function drawReplacementSymbol(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  symbol: DrawnSymbol,
  selected: boolean,
) {
  if (!symbol.replacement) {
    return;
  }

  const rect = symbol.replacement.rect;
  const size = rect.size * symbol.scale;
  const centerX = rect.x + rect.size / 2;
  const centerY = rect.y + rect.size / 2;

  context.save();
  context.translate(centerX, centerY);
  context.rotate((symbol.rotation * Math.PI) / 180);
  // Fit the visible ink, not the SVG's (often very padded) viewBox.
  const bounds = symbol.replacement.reference.inkBounds;
  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const scale = size / Math.max(width, height);
  const unitX = (image.naturalWidth || CANVAS_SIZE) / CANVAS_SIZE;
  const unitY = (image.naturalHeight || CANVAS_SIZE) / CANVAS_SIZE;
  context.drawImage(image, bounds.minX * unitX, bounds.minY * unitY, width * unitX, height * unitY,
    -width * scale / 2, -height * scale / 2, width * scale, height * scale);
  context.restore();
  drawSymbolSelection(context, symbol, selected);
}

function drawSymbolSelection(
  context: CanvasRenderingContext2D,
  symbol: DrawnSymbol,
  selected: boolean,
) {
  if (!selected) {
    return;
  }

  const bounds = symbolVisualBox(symbol);

  if (!bounds) {
    return;
  }

  context.save();
  context.strokeStyle = "#111827";
  context.lineWidth = 2;
  context.setLineDash([8, 6]);
  context.strokeRect(
    bounds.minX - 10,
    bounds.minY - 10,
    bounds.maxX - bounds.minX + 20,
    bounds.maxY - bounds.minY + 20,
  );
  context.setLineDash([]);
  drawHandle(context, { x: bounds.maxX + 16, y: bounds.center.y });
  drawHandle(context, { x: bounds.maxX + 18, y: bounds.maxY + 18 }, true);
  context.restore();
}

function drawSelectionBox(context: CanvasRenderingContext2D, selectionBox: SelectionBox) {
  const box = selectionRectFromPoints(selectionBox.start, selectionBox.current);

  context.save();
  context.fillStyle = "rgba(17, 24, 39, 0.08)";
  context.strokeStyle = "#111827";
  context.lineWidth = 2;
  context.setLineDash([6, 5]);
  context.fillRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
  context.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
  context.restore();
}

function drawHandle(context: CanvasRenderingContext2D, point: Point, rotate = false) {
  context.save();
  context.fillStyle = rotate ? "#553b72" : "#faf6ec";
  context.strokeStyle = "#553b72";
  context.lineWidth = 2;
  context.beginPath();
  context.rect(
    point.x - HANDLE_SIZE / 2,
    point.y - HANDLE_SIZE / 2,
    HANDLE_SIZE,
    HANDLE_SIZE,
  );
  context.fill();
  context.stroke();

  if (rotate) {
    context.strokeStyle = "#faf6ec";
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(point.x, point.y, 4, 0, Math.PI * 1.5);
    context.stroke();
  }

  context.restore();
}

function drawSymbolMarks(
  context: CanvasRenderingContext2D,
  marks: Mark[],
  lineWidth = DRAW_LINE_WIDTH,
) {
  for (const mark of marks) {
    drawMark(context, mark, lineWidth);
  }
}

function drawMark(context: CanvasRenderingContext2D, mark: Mark, lineWidth = DRAW_LINE_WIDTH) {
  const stroke = mark.points;

  if (stroke.length === 0 || mark.tool === "eraser") {
    return;
  }

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = "#181826";
  context.lineWidth = lineWidth;
  context.beginPath();
  context.moveTo(stroke[0].x, stroke[0].y);

  if (stroke.length === 1) {
    context.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
  }

  for (let index = 1; index < stroke.length; index += 1) {
    context.lineTo(stroke[index].x, stroke[index].y);
  }

  context.stroke();
  context.restore();
}

function rectFromBounds(minX: number, minY: number, maxX: number, maxY: number): Rect {
  const padding = 8;
  const width = maxX - minX + 1 + padding * 2;
  const height = maxY - minY + 1 + padding * 2;
  const size = Math.max(16, Math.max(width, height));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    x: Math.max(0, Math.min(CANVAS_SIZE - size, centerX - size / 2)),
    y: Math.max(0, Math.min(CANVAS_SIZE - size, centerY - size / 2)),
    size,
  };
}

function shouldAttemptImportMatch(points: Point[], rect: Rect) {
  return (
    points.length >= MIN_IMPORT_PIXELS &&
    points.length <= IMPORT_MATCH_MAX_PIXELS &&
    rect.size <= IMPORT_MATCH_MAX_SIZE
  );
}

function shouldCreateImportedComponent(points: Point[], rect: Rect) {
  return (
    points.length >= MIN_IMPORT_PIXELS &&
    points.length <= IMPORT_COMPONENT_MAX_PIXELS &&
    rect.size <= IMPORT_COMPONENT_MAX_SIZE
  );
}

function marksFromImportedPixels(points: Point[]) {
  const rows = new Map<number, number[]>();

  for (const point of points) {
    const y = Math.round(point.y);
    rows.set(y, [...(rows.get(y) ?? []), Math.round(point.x)]);
  }

  const marks: Mark[] = [];

  for (const [y, xs] of rows) {
    const sorted = [...new Set(xs)].sort((left, right) => left - right);
    let start = sorted[0];
    let previous = sorted[0];

    for (const x of sorted.slice(1)) {
      if (x > previous + 1) {
        if (previous - start >= 1) {
          marks.push({ tool: "pen", points: [{ x: start, y }, { x: previous, y }] });
        }

        start = x;
      }

      previous = x;
    }

    if (previous - start >= 1) {
      marks.push({ tool: "pen", points: [{ x: start, y }, { x: previous, y }] });
    }
  }

  return marks;
}

function estimateComponentRotation(points: Point[]) {
  if (points.length < 2) {
    return 0;
  }

  const center = {
    x: average(points.map((point) => point.x)),
    y: average(points.map((point) => point.y)),
  };
  let xx = 0;
  let yy = 0;
  let xy = 0;

  for (const point of points) {
    const dx = point.x - center.x;
    const dy = point.y - center.y;

    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }

  return Number(normalizeDegrees((Math.atan2(2 * xy, xx - yy) * 90) / Math.PI).toFixed(1));
}

function circleFromImportedComponent(points: Point[], rect: Rect) {
  if (points.length < 80 || rect.size < 58) {
    return null;
  }

  const center = {
    x: average(points.map((point) => point.x)),
    y: average(points.map((point) => point.y)),
  };
  const distances = points.map((point) => distanceBetween(point, center));
  const radius = average(distances);
  const radialDeviation = standardDeviation(distances) / Math.max(1, radius);
  const fillRatio = points.length / Math.max(1, rect.size * rect.size);

  if (radialDeviation > 0.18 || fillRatio > 0.42) {
    return null;
  }

  const sourceStroke = points
    .filter((_, index) => index % Math.max(1, Math.floor(points.length / 240)) === 0)
    .sort(
      (left, right) =>
        angleFromNorthClockwise(left.x - center.x, left.y - center.y) -
        angleFromNorthClockwise(right.x - center.x, right.y - center.y),
    );

  return {
    id: circleId(),
    center,
    radius,
    rotation: 0,
    perfection: Number(Math.max(0, 1 - radialDeviation * 4).toFixed(3)),
    sourceStroke,
    closed: true,
    sealed: true,
    imported: {
      source: "image" as const,
      bounds: rect,
    },
  };
}

function outerCircleFromImportedInk(imageData: ImageData) {
  const points: Point[] = [];
  let minX = CANVAS_SIZE;
  let minY = CANVAS_SIZE;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < CANVAS_SIZE; y += 1) {
    for (let x = 0; x < CANVAS_SIZE; x += 1) {
      const index = (y * CANVAS_SIZE + x) * 4;
      const darkness =
        255 -
        (imageData.data[index] + imageData.data[index + 1] + imageData.data[index + 2]) /
          3;

      if (imageData.data[index + 3] > 24 && darkness > 70) {
        points.push({ x, y });
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (points.length < 120 || maxX <= minX || maxY <= minY) {
    return null;
  }

  const center = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
  const maxRadius = Math.min(CANVAS_RADIUS, Math.max(maxX - minX, maxY - minY) / 2 + 12);
  const bins = new Array(Math.ceil(maxRadius) + 1).fill(0);

  for (const point of points) {
    const distance = Math.round(distanceBetween(point, center));

    if (distance >= MIN_SPELL_RADIUS && distance < bins.length) {
      bins[distance] += 1;
    }
  }

  let bestRadius = 0;
  let bestScore = 0;

  for (let radius = MIN_SPELL_RADIUS; radius < bins.length; radius += 1) {
    const localCount =
      (bins[radius - 2] ?? 0) +
      (bins[radius - 1] ?? 0) +
      bins[radius] +
      (bins[radius + 1] ?? 0) +
      (bins[radius + 2] ?? 0);
    const largeCircleBias = 1 + radius / CANVAS_RADIUS;
    const score = localCount * largeCircleBias;

    if (score > bestScore) {
      bestScore = score;
      bestRadius = radius;
    }
  }

  if (bestRadius < MIN_SPELL_RADIUS) {
    return null;
  }

  const tolerance = Math.max(IMPORT_CIRCLE_RING_TOLERANCE, bestRadius * 0.045);
  const ringPoints = points.filter(
    (point) => Math.abs(distanceBetween(point, center) - bestRadius) <= tolerance,
  );
  const angleBins = new Set(
    ringPoints.map((point) =>
      Math.floor(
        angleFromNorthClockwise(point.x - center.x, point.y - center.y) / 5,
      ),
    ),
  );
  const angularCoverage = angleBins.size / 72;
  const radialDeviation =
    standardDeviation(ringPoints.map((point) => distanceBetween(point, center))) /
    Math.max(1, bestRadius);

  if (ringPoints.length < 90 || angularCoverage < 0.46 || radialDeviation > 0.12) {
    return null;
  }

  const sourceStroke = ringPoints
    .filter((_, index) => index % Math.max(1, Math.floor(ringPoints.length / 260)) === 0)
    .sort(
      (left, right) =>
        angleFromNorthClockwise(left.x - center.x, left.y - center.y) -
        angleFromNorthClockwise(right.x - center.x, right.y - center.y),
    );
  const size = bestRadius * 2;

  return {
    id: circleId(),
    center,
    radius: bestRadius,
    rotation: 0,
    perfection: Number(
      Math.max(0, Math.min(1, angularCoverage * 0.55 + (1 - radialDeviation * 5) * 0.45)).toFixed(3),
    ),
    sourceStroke,
    closed: true,
    sealed: true,
    imported: {
      source: "image" as const,
      bounds: {
        x: Math.max(0, center.x - size / 2),
        y: Math.max(0, center.y - size / 2),
        size,
      },
    },
  };
}

function circlesAreSimilar(left: CircleComponent, right: CircleComponent) {
  return (
    distanceBetween(left.center, right.center) < Math.max(14, Math.min(left.radius, right.radius) * 0.12) &&
    Math.abs(left.radius - right.radius) < Math.max(16, Math.min(left.radius, right.radius) * 0.12)
  );
}

function pointIsOnImportedCircleStroke(point: Point, circle: CircleComponent) {
  const tolerance = Math.max(IMPORT_CIRCLE_RING_TOLERANCE + 4, circle.radius * 0.055);

  return Math.abs(distanceBetween(point, circle.center) - circle.radius) <= tolerance;
}


function thresholdLayerDataUrl(imageData: ImageData) {
  const layerCanvas = createCanvas(CANVAS_SIZE);
  const layerContext = layerCanvas.getContext("2d", { willReadFrequently: true });

  if (!layerContext) {
    return null;
  }

  const output = layerContext.createImageData(CANVAS_SIZE, CANVAS_SIZE);
  let hasInk = false;

  for (let index = 0; index < imageData.data.length; index += 4) {
    const darkness =
      255 -
      (imageData.data[index] + imageData.data[index + 1] + imageData.data[index + 2]) /
        3;

    if (imageData.data[index + 3] > 24 && darkness > 70) {
      output.data[index] = 0;
      output.data[index + 1] = 0;
      output.data[index + 2] = 0;
      output.data[index + 3] = 255;
      hasInk = true;
    }
  }

  if (!hasInk) return null;
  layerContext.putImageData(output, 0, 0);
  return layerCanvas.toDataURL("image/png");
}

async function bestReferenceMatch(marks: Mark[], referencesToMatch: PreparedReference[]) {
  const ranked = await rankMatches(marks, referencesToMatch, true);
  const best = ranked[0];
  if (!best) return null;

  // Identical outlines (notably both Repetitions) compete as one shape,
  // but cannot establish a sign/sigil identity on their own.
  const runnerUp = ranked.findIndex((candidate) => !sameOutline(best, candidate));
  return {
    ...best,
    ambiguous: (runnerUp < 0 ? ranked.length : runnerUp) > 1,
    scoreMargin: Number((best.score - (ranked[runnerUp]?.score ?? 0)).toFixed(3)),
  };
}

function isConfidentImportMatch(match: MatchResult | null) {
  return Boolean(
    match &&
      match.score >= IMPORT_MATCH_THRESHOLD &&
      (match.scoreMargin ?? 0) >= IMPORT_MATCH_MARGIN,
  );
}

function symbolReference(symbol: DrawnSymbol) {
  return symbol.replacement?.reference ?? null;
}

function symbolCompilerId(symbol: DrawnSymbol) {
  const reference = symbolReference(symbol);

  return reference ? referenceKey(reference) : "freehand";
}

function symbolReadableName(symbol: DrawnSymbol) {
  return symbolReference(symbol)?.name ?? "Freehand symbol";
}

function radialBandLabel(ratio: number) {
  if (ratio < 0.34) {
    return "center";
  }

  if (ratio < 0.72) {
    return "middle";
  }

  return "outer";
}

function groupStrengthLabel(count: number) {
  if (count >= 8) {
    return "strong";
  }

  if (count >= 4) {
    return "moderate";
  }

  return "present";
}

function rotationTendencyLabel({
  fixedPlacementScore,
  inwardFacingScore,
  outwardFacingScore,
  clockwiseFlowScore,
  counterClockwiseFlowScore,
}: {
  fixedPlacementScore: number;
  inwardFacingScore: number;
  outwardFacingScore: number;
  clockwiseFlowScore: number;
  counterClockwiseFlowScore: number;
}) {
  const candidates = [
    { label: "fixed placement", score: fixedPlacementScore },
    { label: "inward bias", score: inwardFacingScore },
    { label: "outward bias", score: outwardFacingScore },
    { label: "clockwise bias", score: clockwiseFlowScore },
    { label: "counterclockwise bias", score: counterClockwiseFlowScore },
  ].sort((left, right) => right.score - left.score);

  return candidates[0]?.score >= 0.52 ? candidates[0].label : "mixed/custom";
}

function circularSpacingStats(angles: number[]) {
  if (angles.length < 2) {
    return {
      averageSpacingDegrees: 0,
      spacingUniformityScore: 1,
    };
  }

  const sortedAngles = [...angles].sort((left, right) => left - right);
  const gaps = sortedAngles.map((angle, index) => {
    const nextAngle = sortedAngles[(index + 1) % sortedAngles.length];
    return normalizeDegrees(nextAngle - angle);
  });
  const expectedSpacing = 360 / sortedAngles.length;
  const gapError = standardDeviation(gaps.map((gap) => gap - expectedSpacing));

  return {
    averageSpacingDegrees: Number(average(gaps).toFixed(1)),
    spacingUniformityScore: roundedRatio(Math.max(0, 1 - gapError / expectedSpacing)),
  };
}

function likelyPatternLabel({
  count,
  spacingUniformityScore,
  radialUniformityScore,
  inwardFacingScore,
  outwardFacingScore,
  clockwiseFlowScore,
  counterClockwiseFlowScore,
  tangentialFlowScore,
}: {
  count: number;
  spacingUniformityScore: number;
  radialUniformityScore: number;
  inwardFacingScore: number;
  outwardFacingScore: number;
  clockwiseFlowScore: number;
  counterClockwiseFlowScore: number;
  tangentialFlowScore: number;
}) {
  if (count < 2) {
    return "single symbol";
  }

  if (
    clockwiseFlowScore >= 0.82 &&
    tangentialFlowScore >= 0.82 &&
    spacingUniformityScore >= 0.65
  ) {
    return "clockwise vortex";
  }

  if (
    counterClockwiseFlowScore >= 0.82 &&
    tangentialFlowScore >= 0.82 &&
    spacingUniformityScore >= 0.65
  ) {
    return "counterclockwise vortex";
  }

  if (
    inwardFacingScore >= 0.82 &&
    spacingUniformityScore >= 0.65 &&
    radialUniformityScore >= 0.65
  ) {
    return "repeated inward-facing ring";
  }

  if (
    outwardFacingScore >= 0.82 &&
    spacingUniformityScore >= 0.65 &&
    radialUniformityScore >= 0.65
  ) {
    return "repeated outward-facing ring";
  }

  if (spacingUniformityScore >= 0.75 && radialUniformityScore >= 0.75) {
    return "stable ring pattern";
  }

  return "repeated symbol group";
}

function analyzeSymbolGroups(symbols: DrawnSymbol[], parent: CircleComponent) {
  const groups = new Map<string, DrawnSymbol[]>();

  for (const symbol of symbols) {
    const key = symbolCompilerId(symbol);
    groups.set(key, [...(groups.get(key) ?? []), symbol]);
  }

  return [...groups.entries()]
    .map(([symbolId, groupSymbols]) => {
      const geometries = groupSymbols
        .map((symbol) => ({
          symbol,
          position: symbolPositionGeometry(symbol, parent),
          orientation: symbolOrientationGeometry(symbol, parent),
        }))
        .filter(
          (item): item is {
            symbol: DrawnSymbol;
            position: NonNullable<ReturnType<typeof symbolPositionGeometry>>;
            orientation: ReturnType<typeof symbolOrientationGeometry>;
          } => Boolean(item.position),
        );

      const angles = geometries.map((item) => item.position.angleDegrees);
      const radialRatios = geometries.map((item) => item.position.radialDistanceRatio);
      const spacing = circularSpacingStats(angles);
      const radialMean = average(radialRatios);
      const radialSpread = standardDeviation(radialRatios);
      const radialUniformityScore = roundedRatio(
        Math.max(0, 1 - radialSpread / Math.max(0.001, radialMean)),
      );
      const inwardFacingScore = roundedRatio(
        average(geometries.map((item) => item.orientation.orientationScores.faceCenter)),
      );
      const outwardFacingScore = roundedRatio(
        average(geometries.map((item) => item.orientation.orientationScores.faceOutward)),
      );
      const clockwiseFlowScore = roundedRatio(
        average(geometries.map((item) => item.orientation.orientationScores.tangentialClockwise)),
      );
      const counterClockwiseFlowScore = roundedRatio(
        average(
          geometries.map(
            (item) => item.orientation.orientationScores.tangentialCounterclockwise,
          ),
        ),
      );
      const fixedPlacementScore = roundedRatio(
        average(geometries.map((item) => item.orientation.orientationScores.fixed)),
      );
      const tangentialFlowScore = roundedRatio(
        Math.max(clockwiseFlowScore, counterClockwiseFlowScore),
      );
      const orientationScores = [
        { mode: "face_center", score: inwardFacingScore },
        { mode: "face_outward", score: outwardFacingScore },
        { mode: "tangential_clockwise", score: clockwiseFlowScore },
        { mode: "tangential_counterclockwise", score: counterClockwiseFlowScore },
      ];
      const orientationModeDetected =
        orientationScores.sort((left, right) => right.score - left.score)[0]?.mode ??
        "custom";

      return {
        symbolId,
        compilerKey: symbolId,
        symbolName:
          groupSymbols[0] ? symbolReadableName(groupSymbols[0]) : symbolId,
        symbolType: groupSymbols[0]?.replacement?.reference.type ?? "freehand",
        category: groupSymbols[0]?.replacement?.reference.category ?? "unknown",
        compilerRole:
          groupSymbols[0]?.replacement?.reference.type === "sigil"
            ? "noun/domain"
            : groupSymbols[0]?.replacement?.reference.type === "sign"
              ? "modifier/adverb"
              : "unknown",
        count: groupSymbols.length,
        groupStrength: groupStrengthLabel(groupSymbols.length),
        averageRadialDistanceRatio: roundedRatio(radialMean),
        averageRadialBand: radialBandLabel(radialMean),
        averageSpacingDegrees: spacing.averageSpacingDegrees,
        spacingUniformityScore: spacing.spacingUniformityScore,
        orientationUniformityScore: roundedRatio(
          Math.max(
            inwardFacingScore,
            outwardFacingScore,
            clockwiseFlowScore,
            counterClockwiseFlowScore,
          ),
        ),
        radialUniformityScore,
        clockwiseFlowScore,
        counterClockwiseFlowScore,
        fixedPlacementScore,
        inwardFacingScore,
        outwardFacingScore,
        tangentialFlowScore,
        generalRotationTendency: rotationTendencyLabel({
          fixedPlacementScore,
          inwardFacingScore,
          outwardFacingScore,
          clockwiseFlowScore,
          counterClockwiseFlowScore,
        }),
        fixedPlacement: fixedPlacementScore >= 0.58,
        inwardBias: inwardFacingScore >= 0.52,
        outwardBias: outwardFacingScore >= 0.52,
        clockwiseBias: clockwiseFlowScore >= 0.52,
        counterClockwiseBias: counterClockwiseFlowScore >= 0.52,
        twistOrCirculationPossible:
          tangentialFlowScore >= 0.52 ||
          Math.max(clockwiseFlowScore, counterClockwiseFlowScore) >= 0.52,
        reinforcementOrAmplificationPossible: groupSymbols.length >= 2,
        orientationModeDetected,
        possiblePattern: likelyPatternLabel({
          count: groupSymbols.length,
          spacingUniformityScore: spacing.spacingUniformityScore,
          radialUniformityScore,
          inwardFacingScore,
          outwardFacingScore,
          clockwiseFlowScore,
          counterClockwiseFlowScore,
          tangentialFlowScore,
        }),
      };
    })
    .filter((group) => group.count > 1);
}

function grammarSymbolSummary(symbol: DrawnSymbol, parent: CircleComponent) {
  const reference = symbolReference(symbol);
  const position = symbolPositionGeometry(symbol, parent);
  const orientation = symbolOrientationGeometry(symbol, parent);

  return {
    symbolId: reference ? referenceKey(reference) : symbol.id,
    name: reference?.name ?? "Freehand symbol",
    type: reference?.type ?? "freehand",
    category: reference?.category ?? "unknown",
    role:
      reference?.type === "sigil"
        ? "noun/domain"
        : reference?.type === "sign"
          ? "modifier/adverb"
          : "unknown",
    radialBand: position ? radialBandLabel(position.radialDistanceRatio) : "unknown",
    angleDegrees: position?.angleDegrees ?? null,
    rotationDegrees: orientation.rotationDegrees,
  };
}

function groupGrammarLine(group: ReturnType<typeof analyzeSymbolGroups>[number]) {
  const base =
    group.symbolType === "sigil"
      ? `contains a ${group.symbolName} sigil group with count ${group.count}. This creates a ${group.category} domain group.`
      : group.symbolType === "sign"
        ? `contains a ${group.symbolName} sign group with count ${group.count}. This creates a repeated ${group.category} modifier.`
        : `contains an unidentified symbol group with count ${group.count}. This preserves an unknown repeated visual structure.`;
  const behavior =
    group.twistOrCirculationPossible
      ? ` ${group.symbolName} group shows ${group.generalRotationTendency}, suggesting possible circulation or twist behavior.`
      : group.reinforcementOrAmplificationPossible
        ? ` Repetition suggests possible reinforcement or amplification structure.`
        : "";

  return `${base}${behavior}`;
}

function spellGrammarForCircle({
  circle,
  parent,
  childSymbols,
  repeatedSymbolGroups,
}: {
  circle: CircleComponent;
  parent?: CircleComponent;
  childSymbols: DrawnSymbol[];
  repeatedSymbolGroups: ReturnType<typeof analyzeSymbolGroups>;
}) {
  const groupedKeys = new Set(repeatedSymbolGroups.map((group) => group.compilerKey));
  const sigilGroups = repeatedSymbolGroups.filter((group) => group.symbolType === "sigil");
  const signGroups = repeatedSymbolGroups.filter((group) => group.symbolType === "sign");
  const singleSigils = childSymbols
    .filter((symbol) => symbolReference(symbol)?.type === "sigil")
    .filter((symbol) => !groupedKeys.has(symbolCompilerId(symbol)))
    .map((symbol) => grammarSymbolSummary(symbol, circle));
  const singleSigns = childSymbols
    .filter((symbol) => symbolReference(symbol)?.type === "sign")
    .filter((symbol) => !groupedKeys.has(symbolCompilerId(symbol)))
    .map((symbol) => grammarSymbolSummary(symbol, circle));
  const unknownSymbols = childSymbols
    .filter((symbol) => !symbolReference(symbol))
    .map((symbol) => grammarSymbolSummary(symbol, circle));
  const groupBehaviors = repeatedSymbolGroups.map((group) => ({
    symbolId: group.symbolId,
    symbolName: group.symbolName,
    symbolType: group.symbolType,
    count: group.count,
    averageRadialBand: group.averageRadialBand,
    generalRotationTendency: group.generalRotationTendency,
    fixedPlacement: group.fixedPlacement,
    inwardBias: group.inwardBias,
    outwardBias: group.outwardBias,
    clockwiseBias: group.clockwiseBias,
    counterClockwiseBias: group.counterClockwiseBias,
    twistOrCirculationPossible: group.twistOrCirculationPossible,
    reinforcementOrAmplificationPossible: group.reinforcementOrAmplificationPossible,
    confidence: group.groupStrength,
    grammarLine: groupGrammarLine(group),
  }));
  const domainNames = [
    ...sigilGroups.map((group) => `${group.symbolName} group`),
    ...singleSigils.map((symbol) => symbol.name),
  ];
  const modifierNames = [
    ...signGroups.map((group) => `${group.symbolName} group`),
    ...singleSigns.map((symbol) => symbol.name),
  ];
  const twistGroups = groupBehaviors.filter(
    (group) => group.twistOrCirculationPossible,
  );

  return {
    boundary: {
      circleQuality: Number(circle.perfection.toFixed(3)),
      closed: circle.closed,
      parentCircleId: parent?.id ?? null,
      grammarLine: `${parent ? "Sub spell" : "Spell"} boundary is ${
        circle.closed ? "closed" : "open"
      } with quality ${Math.round(circle.perfection * 100)}%.`,
    },
    nounsDomains: {
      sigilGroups,
      singleSigils,
    },
    modifiersAdverbs: {
      signGroups,
      singleSigns,
    },
    unknowns: unknownSymbols,
    groupBehaviors,
    cautiousSummary: `This spell grammar suggests ${
      domainNames.length > 0 ? domainNames.join(" + ") : "no identified domain"
    } modified by ${
      modifierNames.length > 0 ? modifierNames.join(" + ") : "no identified modifier"
    }${
      twistGroups.length > 0
        ? ", with possible rotational/twist behavior"
        : ""
    }. This is geometry-to-grammar only, not exact magic meaning.`,
  };
}

function buildSpellSnapshot(
  symbols: DrawnSymbol[],
  circles: CircleComponent[],
  importedInkLayers: ImportedInkLayer[],
  includeLore: boolean,
) {
  const symbolSnapshot = (symbol: DrawnSymbol, parent?: CircleComponent) => {
    const center = symbolCenter(symbol);
    const positionInParent = relativeToCircle(center, parent);
    const sizeInParent = symbolSizeInParent(symbol, parent);
    const orientationInParent = symbolOrientationGeometry(symbol, parent);

    return {
      id: symbol.id,
      kind: "spell-symbol",
      role: symbol.replacement?.reference.type ?? "freehand",
      reference: symbol.replacement
        ? {
            id: symbol.replacement.reference.id,
            name: symbol.replacement.reference.name,
            type: symbol.replacement.reference.type,
            category: symbol.replacement.reference.category,
            ...(includeLore && {
              description: symbol.replacement.reference.description,
              spellsUsing: symbol.replacement.reference.spellsUsing,
            }),
          }
        : null,
      effect: symbol.replacement
        ? compilerEffect(symbol.replacement.reference, includeLore)
        : {
            id: null,
            name: "Freehand symbol",
            kind: "freehand",
            category: "unknown",
            description: "Unidentified hand-drawn symbol. Identify or snap it to a known sign/sigil before compiling.",
            spellsUsing: [],
            compilerHint: {
              role: "unknown",
              operation: "unknown",
              readableSummary: "Unidentified hand-drawn symbol.",
            },
          },
      center: center
        ? {
            x: Number(center.x.toFixed(2)),
            y: Number(center.y.toFixed(2)),
          }
        : null,
      parentSpellId: parent?.id ?? null,
      positionInParent,
      sizeInParent,
      orientationInParent,
      localTransform: parent
        ? {
            position: positionInParent,
            size: sizeInParent,
            orientation: orientationInParent,
          }
        : null,
      rotationDegrees: orientationInParent.rotationDegrees,
      scale: symbol.scale,
      tweaks: symbol.tweaks,
      annotation: symbol.annotation ?? null,
      imported: symbol.imported ?? null,
      freehandMarkCount: symbol.marks.length,
    };
  };

  const spellSnapshot = (
    circle: CircleComponent,
    parent?: CircleComponent,
  ): Record<string, unknown> => {
    const childSpells = circles.filter(
      (item) => findParentCircleIdForCircle(item, circles) === circle.id,
    );
    const childSymbols = symbols.filter(
      (symbol) => symbolParentId(symbol, circles) === circle.id,
    );
    const repeatedSymbolGroups = analyzeSymbolGroups(childSymbols, circle);
    const grammar = spellGrammarForCircle({
      circle,
      parent,
      childSymbols,
      repeatedSymbolGroups,
    });

    return {
      id: circle.id,
      kind: "spell",
      boundary: {
        center: {
          x: Number(circle.center.x.toFixed(2)),
          y: Number(circle.center.y.toFixed(2)),
        },
        radius: Number(circle.radius.toFixed(2)),
        sizeInParent: circleSizeInParent(circle, parent),
        rotation: circle.rotation,
        boundaryQuality: Number(circle.perfection.toFixed(3)),
        closed: circle.closed,
        sourcePointCount: circle.sourceStroke.length,
      },
      imported: circle.imported ?? null,
      parentSpellId: parent?.id ?? null,
      positionInParent: relativeToCircle(circle.center, parent),
      localTransform: parent
        ? {
            position: relativeToCircle(circle.center, parent),
            size: circleSizeInParent(circle, parent),
            rotation: circle.rotation,
          }
        : null,
      groupAnalysis: {
        repeatedSymbolGroups,
        hasRepeatedSymbols: repeatedSymbolGroups.length > 0,
        groupingRule:
          "Same symbol id, same parent spell circle, count >= 2. Spacing and ring perfection are not required.",
        strongestPattern:
          repeatedSymbolGroups
            .slice()
            .sort(
              (left, right) =>
                right.orientationUniformityScore +
                right.spacingUniformityScore +
                right.radialUniformityScore -
                (left.orientationUniformityScore +
                  left.spacingUniformityScore +
                  left.radialUniformityScore),
            )[0] ?? null,
      },
      compilerGrammar: grammar,
      contents: {
        spells: childSpells.map((child) => spellSnapshot(child, circle)),
        symbols: childSymbols.map((symbol) => symbolSnapshot(symbol, circle)),
      },
    };
  };

  const rootSpells = circles.filter(
    (circle) => !findParentCircleIdForCircle(circle, circles),
  );
  const looseSymbols = symbols.filter(
    (symbol) => !symbolParentId(symbol, circles),
  );

  return {
    version: 1,
    canvas: {
      shape: "circle",
      width: CANVAS_SIZE,
      height: CANVAS_SIZE,
      radius: CANVAS_RADIUS,
    },
    importedInkLayers: importedInkLayers.length,
    spells: rootSpells.map((circle) => spellSnapshot(circle)),
    looseSymbols: looseSymbols.map((symbol) => symbolSnapshot(symbol)),
  };
}

function readableSpellGrammar(snapshot: ReturnType<typeof buildSpellSnapshot>) {
  const spells = Array.isArray(snapshot.spells) ? snapshot.spells : [];

  if (spells.length === 0) {
    return "No enclosed spell circles yet.\nDraw or import a closed circle to create a spell scope.";
  }

  return spells
    .map((spell, index) => readableSpellGrammarBlock(spell, `Spell ${index + 1}`, 0))
    .join("\n\n");
}

function readableSpellGrammarBlock(
  spell: Record<string, unknown>,
  label: string,
  depth: number,
) {
  const grammar = spell.compilerGrammar as
    | {
        boundary?: { grammarLine?: string };
        nounsDomains?: {
          sigilGroups?: Array<Record<string, unknown>>;
          singleSigils?: Array<Record<string, unknown>>;
        };
        modifiersAdverbs?: {
          signGroups?: Array<Record<string, unknown>>;
          singleSigns?: Array<Record<string, unknown>>;
        };
        groupBehaviors?: Array<Record<string, unknown>>;
        cautiousSummary?: string;
      }
    | undefined;
  const contents = spell.contents as { spells?: Array<Record<string, unknown>> } | undefined;
  const indent = "  ".repeat(depth);
  const nestedIndent = "  ".repeat(depth + 1);
  const lines = [
    `${indent}${label}`,
    `${nestedIndent}Boundary: ${grammar?.boundary?.grammarLine ?? "No boundary grammar available."}`,
    `${nestedIndent}Nouns/domains: ${readableGrammarItems(
      grammar?.nounsDomains?.sigilGroups,
      grammar?.nounsDomains?.singleSigils,
      "none identified",
    )}`,
    `${nestedIndent}Modifiers/adverbs: ${readableGrammarItems(
      grammar?.modifiersAdverbs?.signGroups,
      grammar?.modifiersAdverbs?.singleSigns,
      "none identified",
    )}`,
  ];
  const behaviors = grammar?.groupBehaviors ?? [];

  if (behaviors.length > 0) {
    lines.push(`${nestedIndent}Group behaviors:`);
    lines.push(
      ...behaviors.map(
        (behavior) =>
          `${nestedIndent}- ${String(
            behavior.grammarLine ?? `${behavior.symbolName ?? "Symbol"} group`,
          )}`,
      ),
    );
  } else {
    lines.push(`${nestedIndent}Group behaviors: none detected`);
  }

  lines.push(
    `${nestedIndent}Cautious summary: ${
      grammar?.cautiousSummary ?? "No grammar summary available."
    }`,
  );

  const childSpells = contents?.spells ?? [];

  if (childSpells.length > 0) {
    lines.push(`${nestedIndent}Nested spells:`);
    lines.push(
      ...childSpells.map((child, index) =>
        readableSpellGrammarBlock(child, `Sub spell ${index + 1}`, depth + 2),
      ),
    );
  }

  return lines.join("\n");
}

function readableGrammarItems(
  groups: Array<Record<string, unknown>> | undefined,
  singles: Array<Record<string, unknown>> | undefined,
  fallback: string,
) {
  const groupItems = (groups ?? []).map(
    (group) => `${String(group.symbolName ?? "Unknown")} group x${String(group.count ?? "?")}`,
  );
  const singleItems = (singles ?? []).map((symbol) => String(symbol.name ?? "Unknown"));
  const items = [...groupItems, ...singleItems];

  return items.length > 0 ? items.join(", ") : fallback;
}

async function decodeImage(src: string) {
  const image = new window.Image();
  image.decoding = "async";
  image.src = src;
  await image.decode();
  return image;
}
