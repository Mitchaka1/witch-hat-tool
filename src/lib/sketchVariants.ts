import type { Mark, Point } from "./workshopDraft";

// Bound the worst case of splitting a noisy polyline. Extra-long strokes
// still participate in the normal, unsimplified match.
const MAX_SAMPLES = 1024;

function distanceSquared(a: Point, b: Point) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

// Iterative Douglas-Peucker. Split where the ink strays farthest from
// a segment, not its infinite line: a stroke can double back on itself.
function simplify(points: Point[], errorSquared: number) {
  const path = [points[0]];
  const ends = [points.length - 1];
  let start = 0;
  while (ends.length) {
    const end = ends[ends.length - 1];
    const a = points[start], b = points[end];
    const dx = b.x - a.x, dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    let split = -1, max = errorSquared;
    for (let i = start + 1; i < end; i++) {
      const x = points[i].x - a.x, y = points[i].y - a.y;
      const t = lengthSquared ? Math.max(0, Math.min(1, (x * dx + y * dy) / lengthSquared)) : 0;
      const distance = (x - t * dx) ** 2 + (y - t * dy) ** 2;
      if (distance > max) {
        max = distance;
        split = i;
      }
    }
    if (split !== -1) {
      ends.push(split);
    } else {
      path.push(b);
      start = end;
      ends.pop();
    }
  }
  return path;
}

function interpretations(mark: Mark) {
  const { points } = mark;
  if (mark.tool !== "pen" || points.length < 6 || points.length > MAX_SAMPLES) return [mark, mark];

  // Suppress single-sample spikes before choosing corners. Never move a
  // pen lift, join two strokes, or use the page size as a tolerance.
  const filtered = points.map((p, i) => {
    const a = points[i - 1], b = points[i + 1];
    if (!a || !b) return p;
    return { x: (a.x + p.x + b.x) / 3, y: (a.y + p.y + b.y) / 3 };
  });
  let spanSquared = 0;
  for (const p of filtered) spanSquared = Math.max(spanSquared, distanceSquared(p, filtered[0]));
  const nearClosed = distanceSquared(points[0], points[points.length - 1]) < 0.16 * spanSquared;
  return [0.17, 0.075].map(tolerance => {
    const path = simplify(filtered, spanSquared * tolerance ** 2);
    // Require substantial simplification and at least three sides on a loop.
    if (path.length * 2 > points.length || (nearClosed && path.length < 4)) return mark;
    return { ...mark, points: path };
  });
}

/** Recognition only. Both sketches start from the same untouched pen paths. */
export function sketchVariants(marks: Mark[]) {
  const pairs = marks.map(interpretations);
  const variants: Mark[][] = [];
  for (const index of [0, 1]) {
    const sketch = pairs.map(pair => pair[index]);
    if (sketch.every((mark, i) => mark === marks[i])) continue;
    // A looser tolerance only removes split points, so equal counts mean
    // the same vertices were kept in both passes.
    if (variants.length && sketch.every((mark, i) => mark.points.length === variants[0][i].points.length)) continue;
    variants.push(sketch);
  }
  return variants;
}

export function axisAngles(marks: Mark[]) {
  // Quadruple the angles so parallel and perpendicular edges vote for
  // the same axis. Weight by squared length so long edges beat jitter.
  let x = 0, y = 0;
  for (const { points, tool } of marks) {
    if (tool !== "pen") continue;
    for (let i = 1; i < points.length; i++) {
      const dx = points[i].x - points[i - 1].x, dy = points[i].y - points[i - 1].y;
      const weight = dx * dx + dy * dy;
      const theta = 4 * Math.atan2(dy, dx);
      x += weight * Math.cos(theta);
      y += weight * Math.sin(theta);
    }
  }
  const axis = Math.round(Math.atan2(y, x) * 180 / (4 * Math.PI * 5)) * 5;
  return [0, 90, 180, 270].map(delta => (axis + delta + 360) % 360);
}
