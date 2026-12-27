export function spellFilename(name: string, inkOnly: boolean) {
  const slug = name.trim().normalize("NFC").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return "spell-forge-" + (slug || "untitled") + (inkOnly ? "-ink" : "") + ".png";
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size * 0.8, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size * 0.8, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fill();
}

export function drawSpellCard(canvas: HTMLCanvasElement, art: HTMLCanvasElement, name: string, inkOnly: boolean) {
  canvas.width = inkOnly ? art.width : 1200;
  canvas.height = inkOnly ? art.height : 1440;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  if (inkOnly) {
    ctx.drawImage(art, 0, 0);
    return;
  }

  const paper = ctx.createRadialGradient(600, 628, 60, 600, 680, 890);
  paper.addColorStop(0, "#fffcf5");
  paper.addColorStop(0.75, "#fcf4e1");
  paper.addColorStop(1, "#ead7b3");
  ctx.fillStyle = "#252036";
  ctx.fillRect(0, 0, 1200, 1440);
  ctx.fillStyle = paper;
  ctx.fillRect(36, 36, 1128, 1368);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#edce97";
  ctx.strokeRect(20, 20, 1160, 1400);
  ctx.strokeStyle = "#987037";
  ctx.strokeRect(55, 55, 1090, 1330);
  ctx.strokeRect(62, 62, 1076, 1316);
  ctx.fillStyle = "#987037";
  for (const x of [59, 1141]) {
    for (const y of [59, 1381]) star(ctx, x, y, 26);
  }
  ctx.textAlign = "center";
  const styles = getComputedStyle(document.documentElement);
  const title = styles.getPropertyValue("--font-cinzel") || "Georgia";
  const serif = styles.getPropertyValue("--font-garamond") || "Georgia";
  ctx.font = "600 36px " + title + ", serif";
  ctx.letterSpacing = "6px";
  ctx.fillText("SPELL FORGE", 600, 149);
  for (const x of [340, 860]) star(ctx, x, 135, 18);
  ctx.letterSpacing = "0px";

  // Frame the user's entire canvas, without stamping a second ring over their design.
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art, 120, 176, 960, 960);
  ctx.beginPath();
  ctx.moveTo(170, 1162);
  ctx.lineTo(560, 1162);
  ctx.moveTo(640, 1162);
  ctx.lineTo(1030, 1162);
  ctx.stroke();
  star(ctx, 600, 1162, 25);
  ctx.fillStyle = "#282037";
  ctx.font = "550 82px " + serif + ", serif";
  const label = name.trim() || "Untitled spell";
  const size = Math.min(82, Math.floor(82 * 960 / ctx.measureText(label).width));
  ctx.font = "550 " + size + "px " + serif + ", serif";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 600, 1246, 964);
  ctx.fillStyle = "#71532b";
  ctx.font = "28px " + serif + ", serif";
  ctx.letterSpacing = "2px";
  ctx.fillText("witch-hat-tool.vercel.app", 600, 1331);
}
