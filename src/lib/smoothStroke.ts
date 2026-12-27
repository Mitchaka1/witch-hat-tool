type Point = { x: number; y: number };

/** A canvas-independent polyline. Keep taps, endpoints and turns of 60 degrees or more. */
export function smoothStroke(points: readonly Point[]): Point[] {
  const stroke: Point[] = [];
  for (const { x, y } of points) {
    const last = stroke.at(-1);
    if (last?.x !== x || last.y !== y) stroke.push({ x, y });
  }

  // Use the original neighbors in both directions, even as we replace samples.
  let previous = stroke[0];
  for (let i = 1; i < stroke.length - 1; i++) {
    const point = stroke[i];
    const next = stroke[i + 1];
    const ax = point.x - previous.x;
    const ay = point.y - previous.y;
    const bx = next.x - point.x;
    const by = next.y - point.y;
    const a = Math.hypot(ax, ay);
    const b = Math.hypot(bx, by);
    if (ax * bx + ay * by > 0.5 * a * b) {
      // Equal distances along both legs avoid pulling a slow sample toward a fast one.
      const weight = Math.min(a, b) / 4;
      stroke[i] = {
        x: point.x + weight * (bx / b - ax / a),
        y: point.y + weight * (by / b - ay / a),
      };
    }
    previous = point;
  }
  return stroke;
}
