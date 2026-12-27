import { demoSpellById, type DemoSpell } from "@/data/demoSpells";
import { getBattleIntro, resolveJumpInput } from "@/lib/combatControls";
import { findUsablePageIndex } from "@/lib/grimoireNavigation";
import type { PreparedSpell } from "@/lib/grimoireStorage";
import { getScaledSpellStats } from "@/lib/spellEffects";

export const COUNTDOWN = 3000;
export const FLICK_DELAY = 430;
type Point = { x: number; y: number };
type Windup = {
  kind: "strike" | "shot";
  endsAt: number;
  target: Point;
  facing: 1 | -1;
};

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;
export const GROUND_Y = 410;
const GRAVITY = 1320;

type GameStatus = "playing" | "victory" | "defeat";
export type ControlKey = "left" | "right" | "jump";

export type Actor = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockbackVx: number;
  hitUntil: number;
  lastDamage: number;
  width: number;
  height: number;
  health: number;
  maxHealth: number;
  onGround: boolean;
  facing: 1 | -1;
};

type ProjectileKind = "flame" | "water" | "pyreball" | "ink" | "spark";

export type Projectile = {
  id: number;
  owner: "player" | "enemy";
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  push: number;
  explosionRadius: number;
  ttl: number;
  color: string;
};

export type WaterPlatform = {
  id: number;
  x: number;
  y: number;
  targetY: number;
  width: number;
  height: number;
  ttl: number;
};

export type WindWall = {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  push: number;
  ttl: number;
};

export type SandTrap = {
  id: number;
  x: number;
  y: number;
  radius: number;
  slow: number;
  bindUntil: number;
  damage: number;
  ttl: number;
};

export type Beam = {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  ttl: number;
};

export type Particle = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  ttl: number;
  maxTtl: number;
  color: string;
};

export type Runtime = {
  player: Actor;
  enemy: Actor;
  projectiles: Projectile[];
  platforms: WaterPlatform[];
  walls: WindWall[];
  traps: SandTrap[];
  beams: Beam[];
  particles: Particle[];
  aim: Point | null;
  pages: PreparedSpell[];
  selectedIndex: number;
  paused: boolean;
  queued: { basic: boolean; aim?: Point } | null;
  now: number;
  windup: Windup | null;
  playerBasicReadyAt: number;
  moveBoost: number;
  jumpBoost: number;
  castingUntil: number;
  status: GameStatus;
  lastTime: number | null;
  battleStartsAt: number;
  battleStarted: boolean;
  nextId: number;
  enemyAttackReadyAt: number;
  enemyShotReadyAt: number;
  enemyJumpAt: number;
  jumpConsumed: boolean;
  speedBuffUntil: number;
  message: string;
  messageUntil: number;
  shakeUntil: number;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function createRuntime(pages: PreparedSpell[] = [], countdown = 0): Runtime {
  return {
    player: {
      x: 140,
      y: GROUND_Y - 78,
      vx: 0,
      knockbackVx: 0,
      hitUntil: 0,
      lastDamage: 0,
      vy: 0,
      width: 44,
      height: 78,
      health: 100,
      maxHealth: 100,
      onGround: true,
      facing: 1,
    },
    enemy: {
      x: 760,
      y: GROUND_Y - 82,
      vx: 0,
      knockbackVx: 0,
      hitUntil: 0,
      lastDamage: 0,
      vy: 0,
      width: 46,
      height: 82,
      health: 120,
      maxHealth: 120,
      onGround: true,
      facing: -1,
    },
    projectiles: [],
    platforms: [],
    walls: [],
    traps: [],
    beams: [],
    particles: [],
    aim: null,
    pages,
    selectedIndex: Math.max(0, findUsablePageIndex(pages, 0, 1, true)),
    paused: false,
    queued: null,
    now: 0,
    windup: null,
    playerBasicReadyAt: 0,
    moveBoost: 0,
    jumpBoost: 0,
    castingUntil: 0,
    status: "playing",
    lastTime: null,
    battleStartsAt: countdown,
    battleStarted: false,
    nextId: 1,
    enemyAttackReadyAt: 0,
    enemyShotReadyAt: 1700,
    enemyJumpAt: 1200,
    jumpConsumed: false,
    speedBuffUntil: 0,
    message: "",
    messageUntil: 1600,
    shakeUntil: 0,
  };
}

export function actorCenter(actor: Actor) {
  return {
    x: actor.x + actor.width / 2,
    y: actor.y + actor.height / 2,
  };
}

function rectanglesOverlap(
  left: { x: number; y: number; width: number; height: number },
  right: { x: number; y: number; width: number; height: number },
) {
  return (
    left.x < right.x + right.width &&
    left.x + left.width > right.x &&
    left.y < right.y + right.height &&
    left.y + left.height > right.y
  );
}

function circleHitsActor(projectile: Projectile, actor: Actor) {
  const closestX = clamp(
    projectile.x,
    actor.x,
    actor.x + actor.width,
  );
  const closestY = clamp(
    projectile.y,
    actor.y,
    actor.y + actor.height,
  );
  return (
    Math.hypot(projectile.x - closestX, projectile.y - closestY) <=
    projectile.radius
  );
}

function pointToSegmentDistance(
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
) {
  const segmentX = end.x - start.x;
  const segmentY = end.y - start.y;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY;

  if (lengthSquared === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }

  const projection = clamp(
    ((point.x - start.x) * segmentX +
      (point.y - start.y) * segmentY) /
      lengthSquared,
    0,
    1,
  );
  const nearestX = start.x + segmentX * projection;
  const nearestY = start.y + segmentY * projection;
  return Math.hypot(point.x - nearestX, point.y - nearestY);
}

function emitParticles(
  runtime: Runtime,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 150,
) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.35 + Math.random() * 0.65);
    const ttl = 0.35 + Math.random() * 0.5;
    runtime.particles.push({
      id: runtime.nextId++,
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      size: 2 + Math.random() * 5,
      ttl,
      maxTtl: ttl,
      color,
    });
  }
}

function damageEnemy(
  runtime: Runtime,
  damage: number,
  push: number,
  direction: number,
  color: string,
  now: number,
) {
  runtime.enemy.health = clamp(
    runtime.enemy.health - damage,
    0,
    runtime.enemy.maxHealth,
  );
  runtime.enemy.knockbackVx += direction * push;
  runtime.enemy.hitUntil = now + 620;
  runtime.enemy.lastDamage = Math.round(damage);
  const center = actorCenter(runtime.enemy);
  emitParticles(runtime, center.x, center.y, color, 10);
  runtime.shakeUntil = now + 120;
}

function damagePlayer(
  runtime: Runtime,
  damage: number,
  push: number,
  direction: number,
  now: number,
) {
  if (now < runtime.player.hitUntil) return;
  runtime.player.hitUntil = now + 720;
  runtime.player.lastDamage = Math.round(damage);
  runtime.player.health = clamp(
    runtime.player.health - damage,
    0,
    runtime.player.maxHealth,
  );
  runtime.player.knockbackVx += direction * push;
  const center = actorCenter(runtime.player);
  emitParticles(runtime, center.x, center.y, "#d76a65", 8);
  runtime.shakeUntil = now + 100;
}

function resolveActorFloor(
  actor: Actor,
  previousY: number,
  platforms: readonly WaterPlatform[],
) {
  actor.onGround = false;

  if (actor.vy >= 0) {
    const previousBottom = previousY + actor.height;
    const nextBottom = actor.y + actor.height;

    for (const platform of platforms) {
      const horizontal =
        actor.x + actor.width > platform.x &&
        actor.x < platform.x + platform.width;
      const crossedTop =
        previousBottom <= platform.y + 8 && nextBottom >= platform.y;

      if (horizontal && crossedTop) {
        actor.y = platform.y - actor.height;
        actor.vy = 0;
        actor.onGround = true;
        return;
      }
    }
  }

  if (actor.y + actor.height >= GROUND_Y) {
    actor.y = GROUND_Y - actor.height;
    actor.vy = 0;
    actor.onGround = true;
  }
}

function explodePyreball(
  runtime: Runtime,
  projectile: Projectile,
  now: number,
) {
  const enemy = actorCenter(runtime.enemy);
  const distance = Math.hypot(enemy.x - projectile.x, enemy.y - projectile.y);

  if (distance <= projectile.explosionRadius + runtime.enemy.width / 2) {
    const direction = enemy.x >= projectile.x ? 1 : -1;
    const falloff = clamp(
      1 - distance / (projectile.explosionRadius * 1.4),
      0.45,
      1,
    );
    damageEnemy(
      runtime,
      projectile.damage * falloff,
      projectile.push * falloff,
      direction,
      "#f1913d",
      now,
    );
  }

  emitParticles(runtime, projectile.x, projectile.y, "#ff9a3d", 28, 260);
  emitParticles(runtime, projectile.x, projectile.y, "#ffdd72", 16, 170);
  runtime.shakeUntil = now + 220;
}

export function setPaused(game: Runtime, paused: boolean) {
  if (game.status !== "playing") return;
  game.paused = paused;
  game.aim = null;
  game.queued = null;
  game.jumpConsumed = false;
  game.lastTime = null;
}

export function selectPage(game: Runtime, index: number) {
  if (game.paused || game.status !== "playing" || !game.pages[index] || index === game.selectedIndex) return;
  game.selectedIndex = index;
  game.queued = null;
}

export function flipPage(game: Runtime, direction: number) {
  selectPage(game, findUsablePageIndex(game.pages, game.selectedIndex, direction));
}

// Use one pausable clock for physics, cooldowns, telegraphs and visual effects.
// Substeps keep projectiles and moving platforms reliable on slower displays.
export function advanceFrame(game: Runtime, timestamp: number, controls: ReadonlySet<ControlKey>) {
  if (game.paused || game.status !== "playing") return;
  let elapsed = Math.max(0, timestamp - (game.lastTime ?? timestamp));
  game.lastTime = timestamp;
  if (game.now < game.battleStartsAt) {
    const wait = Math.min(elapsed, game.battleStartsAt - game.now);
    game.now += wait;
    elapsed -= wait;
    if (game.now < game.battleStartsAt) return;
  }
  if (!game.battleStarted) {
    game.battleStarted = true;
    game.enemyAttackReadyAt = game.now + 650;
    game.enemyShotReadyAt = game.now + 1600;
    game.enemyJumpAt = game.now + 3200;
    game.message = getBattleIntro(game.now, game.battleStartsAt).message;
    game.messageUntil = game.now + 700;
    const shot = game.queued;
    game.queued = null;
    if (shot) cast(game, shot.basic, shot.aim);
  }
  elapsed = Math.min(elapsed, 100);
  while (elapsed > 0 && game.status === "playing") {
    const ms = Math.min(elapsed, 16);
    game.now += ms;
    elapsed -= ms;
    updateRuntime(game, ms / 1000, game.now, controls);
  }
}

function moveActor(actor: Actor, delta: number, platforms: WaterPlatform[]) {
  const previousY = actor.y;
  actor.vy += GRAVITY * delta;
  // AI and input rewrite vx every tick. Keep the shove separate.
  actor.x += (actor.vx + actor.knockbackVx) * delta;
  actor.knockbackVx *= Math.exp(-6 * delta);
  actor.x = clamp(actor.x, 22, STAGE_WIDTH - actor.width - 22);
  actor.y += actor.vy * delta;
  if (actor.y < 54) {
    actor.y = 54;
    actor.vy = Math.max(actor.vy, 0);
  }
  resolveActorFloor(actor, previousY, platforms);
}

function updateRuntime(
  runtime: Runtime,
  delta: number,
  now: number,
  controls: ReadonlySet<ControlKey>,
) {
  const buffActive = now < runtime.speedBuffUntil;
  const moveSpeed = 245 + (buffActive ? runtime.moveBoost : 0);
  const jumpSpeed = 490 + (buffActive ? runtime.jumpBoost : 0);
  const playerDirection =
    (controls.has("right") ? 1 : 0) - (controls.has("left") ? 1 : 0);

  runtime.player.vx = playerDirection * moveSpeed;
  if (playerDirection !== 0) {
    runtime.player.facing = playerDirection > 0 ? 1 : -1;
  }
  const jumpInput = resolveJumpInput(
    controls.has("jump"),
    runtime.jumpConsumed,
    runtime.player.onGround,
  );
  runtime.jumpConsumed = jumpInput.consumed;
  if (jumpInput.shouldJump) {
    runtime.player.vy = -jumpSpeed;
    runtime.player.onGround = false;
  }

  moveActor(runtime.player, delta, runtime.platforms);
  updateEnemy(runtime, delta, now);
  updateWorldEffects(runtime, delta, now);
  updateParticles(runtime, delta);

  if (runtime.enemy.health <= 0) {
    runtime.status = "victory";
    runtime.message = "The rival's ink breaks apart.";
    runtime.messageUntil = Number.POSITIVE_INFINITY;
  } else if (runtime.player.health <= 0) {
    runtime.status = "defeat";
    runtime.message = "Your grimoire falls silent.";
    runtime.messageUntil = Number.POSITIVE_INFINITY;
  }
}

function updateEnemy(runtime: Runtime, delta: number, now: number) {
  const playerCenter = actorCenter(runtime.player);
  const enemyCenter = actorCenter(runtime.enemy);
  const deltaX = playerCenter.x - enemyCenter.x;
  const distanceX = Math.abs(deltaX);
  const direction = deltaX >= 0 ? 1 : -1;
  let speedScale = 1;
  let trapped = false;

  for (const trap of runtime.traps) {
    const distance = Math.hypot(enemyCenter.x - trap.x, enemyCenter.y - trap.y);
    if (distance <= trap.radius) {
      trapped = true;
      speedScale = now < trap.bindUntil ? 0 : Math.min(speedScale, 1 - trap.slow);
      runtime.enemy.health = clamp(
        runtime.enemy.health - trap.damage * delta * 0.28,
        0,
        runtime.enemy.maxHealth,
      );
    }
  }

  runtime.enemy.facing = direction;
  const enemy = runtime.enemy;
  const approach = distanceX > 62 ? 145 : distanceX < 50 ? -110 : 0;
  enemy.vx = direction * approach * speedScale;

  // Commit to a direction before attacking. A dodge during the wind-up
  // must not cause the shot to re-aim or a strike to follow the player.
  const attack = runtime.windup;
  const level = Math.abs(playerCenter.y - enemyCenter.y) < 58;
  if (attack) {
    enemy.vx = 0;
    enemy.facing = attack.facing;
    if (now >= attack.endsAt) {
      runtime.windup = null;
      if (attack.kind === "strike") {
        if (distanceX < 82 && level && direction === attack.facing) {
          damagePlayer(runtime, 7, 205, direction, now);
        }
        emitParticles(runtime, enemyCenter.x + attack.facing * 44, enemyCenter.y, "#ea7891", 9);
        runtime.enemyAttackReadyAt = now + 1150;
      } else {
        const angle = Math.atan2(attack.target.y - enemyCenter.y, attack.target.x - enemyCenter.x);
        runtime.projectiles.push({
          id: runtime.nextId++, owner: "enemy", kind: "ink",
          x: enemyCenter.x, y: enemyCenter.y,
          vx: Math.cos(angle) * 310, vy: Math.sin(angle) * 310,
          radius: 10, damage: 7, push: 145, explosionRadius: 0,
          ttl: 3.2, color: "#e14d76",
        });
        runtime.enemyShotReadyAt = now + 2400;
        runtime.enemyAttackReadyAt = Math.max(runtime.enemyAttackReadyAt, now + 800);
      }
    }
  } else if (enemy.onGround && speedScale > 0) {
    if (distanceX <= 68 && level && now >= runtime.enemyAttackReadyAt) {
      runtime.windup = { kind: "strike", endsAt: now + 440, target: playerCenter, facing: direction };
    } else if ((distanceX > 230 || !level) && now >= runtime.enemyShotReadyAt) {
      runtime.windup = { kind: "shot", endsAt: now + 600, target: playerCenter, facing: direction };
    } else if (!trapped && now >= runtime.enemyJumpAt) {
      enemy.vy = -455;
      enemy.onGround = false;
      runtime.enemyJumpAt = now + 2500 + Math.random() * 1400;
    }
  }

  moveActor(enemy, delta, runtime.platforms);
  for (const wall of runtime.walls) {
    if (rectanglesOverlap(runtime.enemy, wall)) {
      const wallCenter = wall.x + wall.width / 2;
      const pushDirection = enemyCenter.x >= wallCenter ? 1 : -1;
      enemy.x = clamp(enemy.x + pushDirection * wall.push * delta, 22, STAGE_WIDTH - enemy.width - 22);
      enemy.knockbackVx = pushDirection * wall.push * 0.45;
    }
  }
}

function updateWorldEffects(runtime: Runtime, delta: number, now: number) {
  runtime.platforms = runtime.platforms
    .map((platform) => ({
      ...platform,
      y: Math.max(platform.targetY, platform.y - 145 * delta),
      ttl: platform.ttl - delta,
    }))
    .filter((platform) => platform.ttl > 0);
  runtime.walls = runtime.walls
    .map((wall) => ({ ...wall, ttl: wall.ttl - delta }))
    .filter((wall) => wall.ttl > 0);
  runtime.traps = runtime.traps
    .map((trap) => ({ ...trap, ttl: trap.ttl - delta }))
    .filter((trap) => trap.ttl > 0);
  runtime.beams = runtime.beams
    .map((beam) => ({ ...beam, ttl: beam.ttl - delta }))
    .filter((beam) => beam.ttl > 0);

  const activeProjectiles: Projectile[] = [];
  for (const projectile of runtime.projectiles) {
    projectile.ttl -= delta;
    projectile.x += projectile.vx * delta;
    projectile.y += projectile.vy * delta;

    if (projectile.kind === "pyreball") {
      projectile.vy += 90 * delta;
    }

    let consumed = false;

    if (projectile.owner === "enemy") {
      for (const wall of runtime.walls) {
        if (
          projectile.x + projectile.radius > wall.x &&
          projectile.x - projectile.radius < wall.x + wall.width &&
          projectile.y + projectile.radius > wall.y &&
          projectile.y - projectile.radius < wall.y + wall.height
        ) {
          emitParticles(
            runtime,
            projectile.x,
            projectile.y,
            "#a5dfb5",
            10,
          );
          consumed = true;
          break;
        }
      }

      if (!consumed && circleHitsActor(projectile, runtime.player)) {
        const direction = projectile.vx >= 0 ? 1 : -1;
        damagePlayer(
          runtime,
          projectile.damage,
          projectile.push,
          direction,
          now,
        );
        consumed = true;
      }
    } else if (circleHitsActor(projectile, runtime.enemy)) {
      if (projectile.kind === "pyreball") {
        explodePyreball(runtime, projectile, now);
      } else {
        const direction = projectile.vx >= 0 ? 1 : -1;
        damageEnemy(
          runtime,
          projectile.damage,
          projectile.push,
          direction,
          projectile.color,
          now,
        );
      }
      consumed = true;
    }

    if (
      projectile.kind === "pyreball" &&
      !consumed &&
      projectile.y + projectile.radius >= GROUND_Y
    ) {
      explodePyreball(runtime, projectile, now);
      consumed = true;
    }

    const inBounds =
      projectile.x > -100 &&
      projectile.x < STAGE_WIDTH + 100 &&
      projectile.y > -100 &&
      projectile.y < STAGE_HEIGHT + 100;

    if (!consumed && projectile.ttl > 0 && inBounds) {
      activeProjectiles.push(projectile);
    }
  }
  runtime.projectiles = activeProjectiles;
}

function updateParticles(runtime: Runtime, delta: number) {
  runtime.particles = runtime.particles
    .map((particle) => ({
      ...particle,
      x: particle.x + particle.vx * delta,
      y: particle.y + particle.vy * delta,
      vy: particle.vy + 90 * delta,
      ttl: particle.ttl - delta,
    }))
    .filter((particle) => particle.ttl > 0);
}

export function cast(game: Runtime, basic = false, aim?: Point) {
  if (game.paused || game.status !== "playing") return;
  if (game.now < game.battleStartsAt) {
    game.queued = { basic, aim };
    return;
  }
  const page = game.pages[game.selectedIndex];
  const spell = page && demoSpellById.get(page.spellId);
  const flick = basic || !spell || page.remainingUses <= 0;
  if (flick && game.now < game.playerBasicReadyAt) return;

  const origin = actorCenter(game.player);
  const rival = actorCenter(game.enemy);
  const target = aim ?? (!flick && spell.id === "rising_platform"
    ? origin
    : !flick && spell.id === "wind_wall"
      ? { x: (rival.x + origin.x) / 2, y: origin.y }
      : rival);
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const length = Math.hypot(dx, dy);
  const directionX = length <= 1 ? game.player.facing : dx / length;
  const directionY = length <= 1 ? 0 : dy / length;
  game.castingUntil = game.now + 240;
  if (flick) {
    game.projectiles.push({
      id: game.nextId++, owner: "player", kind: "spark",
      x: origin.x + directionX * 20, y: origin.y + directionY * 20,
      vx: directionX * 545, vy: directionY * 545,
      radius: 8, damage: 4, push: 70, explosionRadius: 0,
      ttl: 2, color: "#c6b6f5",
    });
    emitParticles(game, origin.x, origin.y, "#c6b6f5", 5, 90);
    game.playerBasicReadyAt = game.now + FLICK_DELAY;
    return;
  }
  activateSpell(game, spell, getScaledSpellStats(spell, page.preparedQuality),
    origin, target, directionX, directionY, game.now);
  game.pages = game.pages.map((current, index) =>
    index === game.selectedIndex ? { ...current, remainingUses: current.remainingUses - 1 } : current,
  );
  game.message = spell.name;
  if (page.remainingUses === 1) {
    const next = findUsablePageIndex(game.pages, game.selectedIndex, 1);
    if (next >= 0) {
      game.selectedIndex = next;
      game.message += " · Next: " + game.pages[next].name;
    } else {
      game.message = "Pages spent · Cast now flicks ink";
    }
  }
  game.messageUntil = game.now + 1300;
  if (game.enemy.health <= 0) game.status = "victory";
}

function activateSpell(
  runtime: Runtime,
  definition: DemoSpell,
  stats: ReturnType<typeof getScaledSpellStats>,
  origin: Point,
  target: Point,
  directionX: number,
  directionY: number,
  now: number,
) {
  emitParticles(runtime, origin.x, origin.y, definition.accent, 8, 100);

  switch (definition.id) {
    case "flame_shot":
    case "watershot":
    case "pyreball": {
      const kind: ProjectileKind =
        definition.id === "flame_shot"
          ? "flame"
          : definition.id === "watershot"
            ? "water"
            : "pyreball";
      runtime.projectiles.push({
        id: runtime.nextId++,
        owner: "player",
        kind,
        x: origin.x + directionX * 28,
        y: Math.min(origin.y + directionY * 28, GROUND_Y - stats.size - 3),
        vx: directionX * stats.speed,
        vy: directionY * stats.speed - (kind === "pyreball" ? 64 : 0),
        radius: stats.size,
        damage: stats.damage,
        push: stats.push,
        explosionRadius: stats.radius,
        ttl: kind === "pyreball" ? 4 : 2.5,
        color: definition.accent,
      });
      break;
    }
    case "rising_platform":
      runtime.platforms.push({
        id: runtime.nextId++,
        x: clamp(
          target.x - stats.size / 2,
          20,
          STAGE_WIDTH - stats.size - 20,
        ),
        y: GROUND_Y + 10,
        targetY: GROUND_Y - stats.height,
        width: stats.size,
        height: 18,
        ttl: stats.duration,
      });
      break;
    case "wind_wall":
      runtime.walls.push({
        id: runtime.nextId++,
        x: clamp(target.x - 12, 40, STAGE_WIDTH - 64),
        y: GROUND_Y - stats.size,
        width: 24,
        height: stats.size,
        push: stats.push,
        ttl: stats.duration,
      });
      break;
    case "sand_cage":
      runtime.traps.push({
        id: runtime.nextId++,
        x: clamp(target.x, 70, STAGE_WIDTH - 70),
        y: GROUND_Y,
        radius: stats.radius,
        slow: stats.slow,
        bindUntil: now + 750,
        damage: stats.damage,
        ttl: stats.duration,
      });
      break;
    case "sylph_shoes":
      runtime.moveBoost = stats.moveBoost;
      runtime.jumpBoost = stats.jumpBoost;
      runtime.speedBuffUntil = now + stats.duration * 1000;
      emitParticles(runtime, origin.x, origin.y, "#93e0c2", 22, 180);
      break;
    case "light_beam": {
      const end = {
        x: origin.x + directionX * stats.radius,
        y: origin.y + directionY * stats.radius,
      };
      runtime.beams.push({
        id: runtime.nextId++,
        x1: origin.x,
        y1: origin.y,
        x2: end.x,
        y2: end.y,
        width: stats.size,
        ttl: 0.16,
      });
      const enemyCenter = actorCenter(runtime.enemy);
      const distance = pointToSegmentDistance(enemyCenter, origin, end);
      if (distance <= runtime.enemy.width / 2 + stats.size) {
        damageEnemy(
          runtime,
          stats.damage,
          90,
          directionX >= 0 ? 1 : -1,
          "#f7df79",
          now,
        );
      }
      break;
    }
  }
}
