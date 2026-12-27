import { scoreCircleQuality, type TracePoint as Point } from "./circleQuality";

type Stroke = readonly Point[];
type Mark = { tool: "pen" | "eraser"; points: Stroke };

// Reconstruct short ink runs from the normalized mask, excluding its padding.
export function replacementInk(
  signature: Uint8Array, center: Point, size: number, rotation: number,
) {
  const side = Math.sqrt(signature.length);
  const runs = [];
  let left = side, right = -1, top = side, bottom = -1;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (!signature[y * side + x]) continue;
      const start = x;
      while (x + 1 < side && signature[y * side + x + 1]) x++;
      runs.push({ start, end: x, y });
      left = Math.min(left, start);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (!runs.length) return { marks: [], penWidth: 0 };
  const pixel = size / Math.max(right - left + 1, bottom - top + 1);
  const cos = Math.cos(rotation * Math.PI / 180), sin = Math.sin(rotation * Math.PI / 180);
  function project(x: number, y: number) {
    const dx = (x - (left + right) / 2) * pixel;
    const dy = (y - (top + bottom) / 2) * pixel;
    return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
  }
  const marks = runs.map(({ start, end, y }) => ({
    tool: "pen" as const,
    points: [project(start, y), project(end, y)],
  }));
  return { marks, penWidth: pixel * Math.SQRT2 };
}

export function fitWorkshopRing(stroke: Stroke, lineWidth: number) {
  if (stroke.length < 3) return null;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const { x, y } of stroke) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const center = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const radius = (right - left + bottom - top) / 4;
  if (!Number.isFinite(radius) || radius <= 0) return null;

  const quality = scoreCircleQuality(stroke, { ...center, radius });
  const first = stroke[0], last = stroke[stroke.length - 1];
  // The Workshop keeps the original ink, so the round end caps must meet.
  const gap = Math.hypot(first.x - last.x, first.y - last.y);
  const closed = quality.acceptable && gap <= Math.min(lineWidth, radius * 0.32);
  const almostClosed = !closed && quality.coverage >= 0.8 && quality.roundness >= 0.4 &&
    gap > Math.min(lineWidth, radius * 0.32) && gap <= radius * 1.2;
  return { center, radius, perfection: quality.score, closed, sealed: closed, almostClosed };
}

// A second stroke across the gap looks closed, but the seal requires one pass.
export function ringRecovery(marks: readonly Mark[], lineWidth: number, minRadius: number) {
  const last = marks.at(-1);
  if (last?.tool !== "pen" || !last.points.length) return null;
  const fit = fitWorkshopRing(last.points, lineWidth);
  if (fit?.almostClosed && fit.radius >= minRadius) return "open";

  const previous = marks.at(-2);
  if (previous?.tool !== "pen") return null;
  const ring = fitWorkshopRing(previous.points, lineWidth);
  if (!ring?.almostClosed || ring.radius < minRadius) return null;
  const start = previous.points[0], end = previous.points.at(-1)!;
  const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= lineWidth * 1.5;
  const from = last.points[0], to = last.points.at(-1)!;
  return (near(from, start) && near(to, end)) || (near(from, end) && near(to, start))
    ? "patched" : null;
}

export function insideRing(point: Point, ring: Stroke) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if ((a.y > point.y) !== (b.y > point.y) &&
        point.x < a.x + (point.y - a.y) * (b.x - a.x) / (b.y - a.y)) {
      inside = !inside;
    }
  }
  return inside;
}

function nearSegment(p: Point, a: Point, b: Point, distance: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared,
  ));
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2 <= distance ** 2;
}

function side(a: Point, b: Point, p: Point) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function touches(left: Stroke, right: Stroke, distance: number) {
  // Include taps as zero-length segments. Never bridge separate pen strokes.
  for (let i = 0; i < left.length; i++) {
    const a = left[i - 1] ?? left[i], b = left[i];
    for (let j = 0; j < right.length; j++) {
      const c = right[j - 1] ?? right[j], d = right[j];
      if (Math.min(a.x, b.x) > Math.max(c.x, d.x) + distance ||
          Math.min(c.x, d.x) > Math.max(a.x, b.x) + distance ||
          Math.min(a.y, b.y) > Math.max(c.y, d.y) + distance ||
          Math.min(c.y, d.y) > Math.max(a.y, b.y) + distance) continue;
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
      if (nearSegment(a, c, d, distance) || nearSegment(b, c, d, distance) ||
          nearSegment(c, a, b, distance) || nearSegment(d, a, b, distance)) return true;
    }
  }
  return false;
}

export function inkBelongsToRing(
  marks: readonly Mark[], ring: Stroke, penWidth: number, ringWidth: number,
) {
  if (ring.length < 3) return false;
  const connected: Stroke[] = [];
  const outside = new Set<Stroke>();
  for (const { tool, points } of marks) {
    if (tool !== "pen" || !points.length) continue;
    // A continuous stroke starting inside must cross the boundary to exit.
    if (insideRing(points[0], ring) || touches(points, ring, (penWidth + ringWidth) / 2)) {
      connected.push(points);
    } else {
      outside.add(points);
    }
  }
  // Follow ink connections across pen lifts, independent of drawing order.
  for (const stroke of connected) {
    if (!outside.size) break;
    for (const other of outside) {
      if (touches(stroke, other, penWidth)) {
        outside.delete(other);
        connected.push(other);
      }
    }
  }
  return connected.length > 0 && !outside.size;
}
