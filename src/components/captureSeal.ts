async function inlineMark(path: string) {
  const response = await fetch(path, { mode: "same-origin" });
  if (!response.ok) throw new Error("Mark unavailable");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// SVG images drawn to canvas can't load nested files. Embed just the traced
// marks, retaining their shared transforms and masks from the lesson preview.
export async function captureSeal(source: SVGSVGElement) {
  const seal = source.cloneNode(true) as SVGSVGElement;
  seal.setAttribute("width", "2048");
  seal.setAttribute("height", "2048");
  for (const circle of seal.querySelectorAll("circle[fill]")) {
    circle.setAttribute("fill", "none");
  }
  const marks = new Map<string, Promise<string>>();
  await Promise.all(Array.from(seal.querySelectorAll("image"), async (image) => {
    const path = image.getAttribute("href");
    if (!path?.startsWith("/vectors/")) throw new Error("Unknown mark");
    if (!marks.has(path)) marks.set(path, inlineMark(path));
    image.setAttribute("href", await marks.get(path)!);
  }));

  const svg = new Blob([new XMLSerializer().serializeToString(seal)], { type: "image/svg+xml" });
  const url = URL.createObjectURL(svg);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2048;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
