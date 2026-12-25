// First find the nearest ink in each row, then compare only rows close enough
// to improve that distance. This avoids scanning every mark for every pixel.
export function inkDistance(pixels: Uint8Array, size: number, limit: number) {
  const horizontal = new Uint8Array(pixels.length);
  const result = new Uint8Array(pixels.length);
  for (let offset = 0; offset < pixels.length; offset += size) {
    let distance = limit;
    for (let x = 0; x < size; x++) {
      distance = pixels[offset + x] ? 0 : Math.min(limit, distance + 1);
      horizontal[offset + x] = distance;
    }
    distance = limit;
    for (let x = size - 1; x >= 0; x--) {
      distance = Math.min(horizontal[offset + x], distance + 1);
      horizontal[offset + x] = distance;
    }
  }

  for (let i = 0; i < pixels.length; i++) {
    let best = horizontal[i] ** 2;
    for (let dy = 1; dy * dy < best; dy++) {
      const row = dy * size;
      if (i >= row) best = Math.min(best, dy * dy + horizontal[i - row] ** 2);
      if (i + row < pixels.length) best = Math.min(best, dy * dy + horizontal[i + row] ** 2);
    }
    result[i] = Math.round(Math.sqrt(best));
  }
  return result;
}
