import {
  actorCenter, GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH,
  type Actor, type Beam, type Particle, type Projectile, type Runtime,
  type SandTrap, type WaterPlatform, type WindWall,
} from "./arenaCombat";

type Pen = CanvasRenderingContext2D;
const ink = "#191528";
const gold = "#f1c578";
const ivory = "#fff3cf";
const teal = "#73fff0";
const rose = "#ff819b";
const paths = new Map<string, Path2D>();

// Static ink contours are shared across frames. Local coordinates start at the feet.
function shape(c: Pen, d: string, fill: string, outline = ink, weight = 1.8) {
  let path = paths.get(d);
  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  if (outline) {
    c.strokeStyle = outline;
    c.lineWidth = weight;
    c.stroke(path);
  }
}

function star(c: Pen, x: number, y: number, r: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  shape(c, "M0 -1.35 Q.12 -.1 .85 0 Q.12 .1 0 1.35 Q-.12 .1 -.85 0 Q-.12 -.1 0 -1.35Z", color, "");
  c.restore();
}

function halo(c: Pen, x: number, y: number, radius: number, color: string) {
  const glow = c.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, color + "00");
  c.fillStyle = glow;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function inkweaver(c: Pen, time: number, step: number, angle: number, casting: boolean) {
  // Boots, skirt, split mantle and a streaming turquoise sash.
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * (7 + step * 7), Math.min(0, step * side * 6));
    shape(c, "M-5 -24H5L4 -7Q14 -6 12 -1L-5 0Z", "#43263a");
    shape(c, "M-5 -12L5 -14", "", gold, 2);
    c.restore();
  }
  c.translate(0, Math.sin(time / 360) * 1.4 - Math.abs(step) * 2);
  c.save();
  c.translate(-6, -53);
  c.rotate(.12 * Math.sin(time / 200) + Math.abs(step) * .24);
  shape(c, "M0 0C-22 -6 -29 17 -54 5Q-43 20 -31 17L-41 23Q-20 27 0 6Z", "#19868b");
  shape(c, "M-49 9Q-33 18 -19 9", "", teal, 1.2);
  c.restore();
  shape(c, "M-7 -55Q-17 -47 -19 -33L-34 -13Q-9 -4 23 -14L10 -52Z", "#25334c");
  shape(c, "M-6 -48Q3 -42 10 -48L20 -14L-6 -11Z", "#196b70");
  shape(c, "M4 -42L5 -19M-23 -15Q-3 -11 19 -17", "", gold, 1.5);
  shape(c, "M-8 -58Q-19 -54 -21 -39Q-25 -28 -43 -19L-33 -18L-36 -13Q-9 -12 4 -42L9 -52Z", "#ead5ae");
  shape(c, "M-6 -55L4 -51Q-6 -28 -32 -21Q-19 -30 -18 -40Z", ivory, "");
  shape(c, "M-35 -18Q-9 -22 1 -47", "", "#986437", 1.4);
  star(c, -12, -37, 4, "#a76730");
  // Closed, brass-bound field book.
  shape(c, "M-17 -33L-4 -37L1 -20L-13 -17Z", "#743d35");
  shape(c, "M-15 -31L-5 -34M-12 -20L-2 -22", "", gold, 1.5);
  star(c, -8, -27, 3, ivory);
  // Profile, curls and high collar.
  shape(c, "M-13 -71Q-10 -82 10 -76L16 -68L15 -64L18 -61L15 -60Q15 -51 2 -53L-9 -59Z", "#ffd7a3");
  shape(c, "M-15 -76Q-21 -67 -18 -61L-25 -54Q-16 -51 -10 -56L-13 -49Q1 -53 1 -66L4 -63L7 -72L13 -68L15 -76Z", "#963e2f");
  shape(c, "M-15 -69Q-12 -64 -18 -57M-7 -69Q-4 -64 -8 -58", "", "#f09752", 2);
  shape(c, "M9 -65L13 -66L12 -61L10 -61Z", ink, "", 1);
  shape(c, "M-12 -57L7 -52L12 -55L10 -47L4 -43L-11 -51Z", "#217d7f");
  star(c, 6, -49, 4, gold);
  // Folded indigo hat with a stitched star chart and crescent pin.
  c.save();
  c.rotate(step * .035);
  shape(c, "M-36 -72Q-31 -80 -19 -80Q-17 -99 -36 -98Q-12 -115 2 -96L17 -79Q30 -78 34 -71Q15 -64 -36 -72Z", "#292944");
  shape(c, "M-32 -98Q-8 -107 1 -93L10 -82L-3 -86Q-10 -99 -32 -98Z", "#545576", "");
  shape(c, "M-20 -84Q-3 -79 11 -86L16 -79Q0 -74 -20 -78Z", "#2c8785");
  shape(c, "M-35 -73Q-17 -78 4 -75T33 -72", "", gold, 1.7);
  shape(c, "M4 -90Q-4 -80 9 -81Q3 -74 -2 -81Q-5 -87 4 -90Z", gold, ink, .9);
  star(c, -12, -92, 3, ivory);
  star(c, -31, -96, 3, gold);
  c.restore();

  // Rotate around the shoulder, not the world origin.
  c.translate(6, -43);
  c.rotate(angle - (casting ? .04 : .25));
  shape(c, "M-4 -5Q7 -9 15 -6L17 5L1 10Z", ivory);
  shape(c, "M10 -6L12 6", "", "#966439", 2);
  shape(c, "M15 -3L23 -4L24 2L17 4Z", "#ffe2bc");
  shape(c, "M19 0L42 0", "", ink, 4);
  shape(c, "M19 0L42 0", "", gold, 1.6);
  shape(c, "M34 0L41 -5L51 0L41 5Z", teal, ink, 1.5);
  halo(c, 47, 0, casting ? 25 : 11, "#56eede");
  star(c, 48, 0, casting ? 11 : 5, "#ffffff");
}

function rival(c: Pen, time: number, charge: boolean) {
  c.translate(0, -5 + Math.sin(time / 290) * 3);
  // Floating, ragged velvet, two long pennants and an ivory half-mask.
  c.save();
  c.translate(-10, -56);
  c.rotate(Math.cos(time / 260) * .13);
  shape(c, "M0 1Q-12 -9 -17 -24Q-27 -10 -48 -15Q-40 0 -26 -4L-31 3Q-21 2 -17 -3L-12 8Z", "#892c50");
  shape(c, "M-43 -12Q-26 -8 -19 -17L-14 -8", "", "#ef976b", 1.3);
  c.restore();
  shape(c, "M-13 -60C-31 -48 -11 -31 -42 -10L-25 -14L-29 -4L-15 -12L-8 4L4 -9L13 1L18 -15L30 -7Q14 -37 13 -58Z", "#241b32");
  shape(c, "M-13 -53Q-20 -22 -34 -15L-18 -17L-17 -11Q-6 -24 -7 -43ZM4 -46L12 -12L16 -21L23 -15L11 -50Z", "#70304f", "");
  shape(c, "M-14 -57L2 -46L-9 -3L-16 -16L-25 -12Q-15 -20 -14 -57Z", "#9c3450");
  shape(c, "M-13 -46L-5 -37L-10 -16L-13 -22L-19 -18", "", gold, 1.2);
  shape(c, "M-20 -55Q-23 -79 -7 -92L11 -84L20 -63L8 -49L-7 -44Z", "#3b233e");
  shape(c, "M-13 -80Q-12 -89 8 -81L17 -73L3 -69Z", "#76354e", "");
  shape(c, "M-7 -72L7 -77L19 -71L18 -61L12 -52L1 -59Z", "#ffdfb4");
  shape(c, "M-3 -68L10 -65L18 -68L13 -61L4 -62Z", ink, "");
  shape(c, "M5 -66L12 -64", "", "#ff4868", 2.2);
  shape(c, "M-15 -73L-23 -98L-7 -84L-3 -106L6 -85L18 -99L14 -77L2 -72Z", "#aa633d");
  shape(c, "M-20 -93L-6 -79L-3 -99L3 -78L15 -93M-13 -76L2 -73L14 -79", "", gold, 2);
  shape(c, "M-3 -87L2 -81L0 -74L-5 -80Z", rose);
  shape(c, "M-24 -64L-6 -58L5 -49L17 -55L10 -39L-8 -44Z", "#b43d59");
  shape(c, "M-21 -61L4 -47L14 -51", "", gold, 1.6);
  star(c, 4, -46, 5, "#fff6b7");

  c.translate(8, -41);
  c.rotate(charge ? -.38 : .08 * Math.sin(time / 280));
  shape(c, "M-3 0L11 -7L20 -9L18 7L10 19L7 8Z", "#421d39");
  shape(c, "M14 -7L14 6L10 12", "", gold, 2);
  shape(c, "M19 -5L23 -10L24 -5L35 -9L29 -2L20 1Z", ivory);
  c.translate(30, -19);
  halo(c, 0, 0, charge ? 31 : 13, "#fb457e");
  c.rotate(time / 470);
  shape(c, "M0 -10L8 0L0 10L-8 0Z", "#a4255c", gold, 1.2);
  star(c, 0, 0, charge ? 10 : 5, "#ffede8");
}

function drawActor(c: Pen, game: Runtime, actor: Actor, time: number) {
  const player = actor === game.player;
  const center = actorCenter(actor);
  const bottom = actor.y + actor.height;
  const target = game.aim ?? actorCenter(game.enemy);
  const facing = player ? (target.x < center.x ? -1 : 1) : actor.facing;
  const walking = actor.onGround && Math.abs(actor.vx) > 0;
  const step = walking ? Math.sin(time / 66) : 0;
  const hurt = actor.hitUntil - game.now;
  const color = player ? teal : rose;

  c.save();
  c.translate(center.x, bottom);
  c.fillStyle = "#25132966";
  c.beginPath();
  c.ellipse(0, GROUND_Y - bottom, 35, 6, 0, 0, Math.PI * 2);
  c.fill();
  if (player && game.speedBuffUntil > game.now) {
    c.strokeStyle = teal;
    c.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(0, -5 - i * 8, 24 + i * 4, 6, 0, time / 100 + i, time / 100 + i + 4.5);
      c.stroke();
    }
  }
  c.save();
  c.scale(facing, 1);
  if (hurt > 500) c.rotate(-.13);
  if (player) {
    const angle = Math.atan2(target.y - center.y, Math.abs(target.x - center.x));
    inkweaver(c, time, step, angle, game.now < game.castingUntil);
  } else {
    rival(c, time, !!game.windup);
  }
  c.restore();
  if (hurt > 500) halo(c, 0, -48, 50, "#fff6d6");
  const warning = !player && game.windup;
  if (warning || hurt > 0) {
    const y = warning ? -120 : -119 - (1 - hurt / 720) * 27;
    const label = warning ? "!" : "-" + actor.lastDamage;
    c.textAlign = "center";
    c.font = "bold 28px Georgia, serif";
    c.strokeStyle = ink;
    c.lineWidth = 6;
    c.strokeText(label, 0, y);
    c.fillStyle = warning || player ? "#ffaca4" : ivory;
    c.fillText(label, 0, y);
  } else {
    shape(c, "M-6 -123L0 -116L6 -123L0 -121Z", color, ink, 1.5);
  }
  c.restore();
}

// Canvas blur is measured in bitmap pixels, independent of the drawing transform.
function setGlow(c: Pen, color: string, radius: number) {
  c.shadowColor = color;
  c.shadowBlur = radius * c.canvas.width / STAGE_WIDTH;
}

function telegraph(c: Pen, game: Runtime) {
  if (!game.windup) return;
  const { kind, endsAt, target, facing } = game.windup;
  const center = actorCenter(game.enemy);
  c.save();
  c.translate(center.x, center.y);
  c.strokeStyle = "#ff6788";
  c.lineWidth = 3;
  setGlow(c, "#510423", 2);
  c.beginPath();
  if (kind === "shot") {
    c.setLineDash([6, 9]);
    c.moveTo(0, 0);
    c.lineTo(target.x - center.x, target.y - center.y);
  } else {
    c.scale(facing, 1);
    c.arc(0, 0, 82, -.85, .85);
    c.lineTo(0, 0);
    c.closePath();
    c.fillStyle = "#b91e4944";
    c.fill();
  }
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.arc(0, 0, 44, -Math.PI / 2, Math.PI * (1.5 - 2 * (endsAt - game.now) / (kind === "shot" ? 600 : 440)));
  c.stroke();
  c.restore();
}

export function drawRuntime(c: Pen, game: Runtime, reduced: boolean) {
  const time = reduced ? 0 : game.now;
  c.save();
  c.scale(c.canvas.width / STAGE_WIDTH, c.canvas.height / STAGE_HEIGHT);
  c.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  c.lineJoin = "round";
  c.lineCap = "round";
  if (!reduced && game.now < game.shakeUntil) {
    c.translate(2.2 * Math.sin(time / 9), 1.6 * Math.cos(time / 12));
  }

  for (let i = 0; i < 34; i++) {
    c.globalAlpha = .55 + .4 * Math.sin(time / 630 + i);
    star(c, (i * 137.9 + 18) % 960, 32 + (i * 97 + 360 - (time / 65) % 360) % 360, 1 + i % 3, ivory);
  }
  c.globalAlpha = 1;
  game.traps.forEach((trap) => drawSandTrap(c, trap));
  game.platforms.forEach((platform) => drawWaterPlatform(c, platform));
  game.walls.forEach((wall) => drawWindWall(c, wall, time));
  telegraph(c, game);
  drawActor(c, game, game.enemy, time);
  drawActor(c, game, game.player, time);
  game.beams.forEach((beam) => drawBeam(c, beam));
  game.projectiles.forEach((projectile) => drawProjectile(c, projectile));
  game.particles.forEach((particle) => drawParticle(c, particle));
  if (game.aim) {
    c.translate(game.aim.x, game.aim.y);
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 13, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = ivory;
    c.lineWidth = 2;
    c.stroke();
    shape(c, "M-21 0H-9M21 0H9M0 -21V-9M0 21V9", "", gold, 2.5);
  }
  c.restore();
}

function drawWaterPlatform(
  context: CanvasRenderingContext2D,
  platform: WaterPlatform,
) {
  const gradient = context.createLinearGradient(
    platform.x,
    platform.y,
    platform.x,
    platform.y + platform.height,
  );
  gradient.addColorStop(0, "rgba(121, 231, 239, 0.95)");
  gradient.addColorStop(1, "rgba(39, 117, 163, 0.78)");
  context.fillStyle = gradient;
  context.strokeStyle = "rgba(219, 252, 255, 0.95)";
  context.lineWidth = 3;
  context.beginPath();
  context.roundRect(
    platform.x,
    platform.y,
    platform.width,
    platform.height,
    10,
  );
  context.fill();
  context.stroke();
  context.fillStyle = "rgba(86, 190, 211, 0.26)";
  context.fillRect(
    platform.x + platform.width * 0.12,
    platform.y + platform.height,
    platform.width * 0.76,
    GROUND_Y - platform.y - platform.height,
  );
}

function drawWindWall(
  context: CanvasRenderingContext2D,
  wall: WindWall,
  now: number,
) {
  context.save();
  context.strokeStyle = "rgba(177, 244, 205, 0.82)";
  setGlow(context, "#8ce2b0", 7);
  context.lineWidth = 5;

  for (let line = 0; line < 4; line += 1) {
    context.beginPath();
    for (let step = 0; step <= 16; step += 1) {
      const progress = step / 16;
      const y = wall.y + progress * wall.height;
      const x =
        wall.x +
        wall.width / 2 +
        Math.sin(progress * Math.PI * 5 + now / 180 + line) * (13 + line * 2);
      if (step === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }
  context.restore();
}

function drawSandTrap(context: CanvasRenderingContext2D, trap: SandTrap) {
  context.save();
  context.translate(trap.x, trap.y - 4);
  context.fillStyle = "rgba(197, 151, 79, 0.24)";
  context.strokeStyle = "rgba(235, 198, 120, 0.88)";
  context.lineWidth = 4;
  context.beginPath();
  context.ellipse(0, 0, trap.radius, trap.radius * 0.28, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  for (let index = -2; index <= 2; index += 1) {
    context.beginPath();
    context.moveTo(index * trap.radius * 0.18, -5);
    context.quadraticCurveTo(
      index * trap.radius * 0.26,
      -trap.radius * 0.65,
      index * trap.radius * 0.36,
      -trap.radius * 0.82,
    );
    context.stroke();
  }
  context.restore();
}

function drawBeam(context: CanvasRenderingContext2D, beam: Beam) {
  context.save();
  context.strokeStyle = "rgba(255, 249, 192, 0.94)";
  setGlow(context, "#f7df79", 11);
  context.lineWidth = beam.width;
  context.beginPath();
  context.moveTo(beam.x1, beam.y1);
  context.lineTo(beam.x2, beam.y2);
  context.stroke();
  context.strokeStyle = "white";
  context.lineWidth = Math.max(2, beam.width * 0.24);
  context.stroke();
  context.restore();
}

function drawProjectile(
  context: CanvasRenderingContext2D,
  projectile: Projectile,
) {
  context.save();
  const gradient = context.createRadialGradient(
    projectile.x - projectile.radius * 0.35,
    projectile.y - projectile.radius * 0.35,
    1,
    projectile.x,
    projectile.y,
    projectile.radius,
  );

  if (projectile.kind === "water") {
    gradient.addColorStop(0, "#e5fdff");
    gradient.addColorStop(0.4, "#65d9ee");
    gradient.addColorStop(1, "#2676ae");
  } else if (projectile.kind === "ink") {
    gradient.addColorStop(0, "#ffd9eb");
    gradient.addColorStop(0.45, "#d86c8f");
    gradient.addColorStop(1, "#5d214d");
  } else if (projectile.kind === "spark") {
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.5, "#cbbcff");
    gradient.addColorStop(1, "#553b90");
  } else {
    gradient.addColorStop(0, "#fff3a8");
    gradient.addColorStop(0.45, "#ff9c3f");
    gradient.addColorStop(1, "#b92f22");
  }

  context.fillStyle = gradient;
  context.strokeStyle = "#392340";
  context.lineWidth = 2;
  setGlow(context, projectile.color, projectile.kind === "pyreball" ? 12 : 6.5);
  context.beginPath();
  context.arc(
    projectile.x,
    projectile.y,
    projectile.radius,
    0,
    Math.PI * 2,
  );
  context.fill();
  context.stroke();

  context.globalAlpha = 0.55;
  context.strokeStyle = projectile.color;
  context.lineWidth = projectile.radius * 0.55;
  context.beginPath();
  context.moveTo(projectile.x, projectile.y);
  context.lineTo(
    projectile.x - projectile.vx * 0.08,
    projectile.y - projectile.vy * 0.08,
  );
  context.stroke();
  context.restore();
}

function drawParticle(context: CanvasRenderingContext2D, particle: Particle) {
  context.save();
  context.globalAlpha = Math.min(1, particle.ttl / particle.maxTtl);
  context.fillStyle = particle.color;
  context.beginPath();
  context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
  context.fill();
  context.restore();
}
